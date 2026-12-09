# Dockerfile Build tool — design

Date: 2026-12-09 · Status: approved direction (relay option A, multi-arch in v1)

## Intent

Developers can paste a Dockerfile (plus an optional build context), build a real
container image in the browser, and download it — no Docker install, no account.
It is the one GoodWebTools tool that uses the network from inside the Linux
engine: `FROM` pulls real base images and `RUN` steps can install packages. The
owner's reasoning: "as a dev I prefer this way" — real builds beat a toy. Users
acknowledge a warning before the first build so they know traffic leaves the
browser through our relay.

## Goals

- Build a Dockerfile with real `FROM` (Docker Hub, ghcr.io, quay.io, gcr.io,
  registry.k8s.io, public.ecr.aws, mcr.microsoft.com) and real package installs
  in `RUN` from the common distro mirrors and language registries.
- Target platforms in v1: `linux/amd64`, `linux/arm64`, `linux/386`, and
  `linux/arm/v7` if the spike-style check passes (see Builder's calls).
- Output: a `docker load`-able archive (docker-archive `.tar`) and an OCI
  archive; show image size, digest, architecture.
- Live build log, cancel at any time, clear errors (blocked host, out of
  memory, unsupported instruction).

## Non-goals (v1)

- Pushing to a registry, private registries / credentials, `RUN --mount=type=secret`.
- Running the built container (a later "run it" step could reuse the engine).
- Multi-platform manifest lists in one build (one platform per build).
- BuildKit-only Dockerfile features beyond what buildah supports.

## Anti-goals

- An open TCP relay on our domain. The relay connects only to an allowlist of
  hosts, ports 443/80, and only for requests from our own origin.
- Hiding that this tool is online. The acknowledgement is explicit, and the
  page says which hosts can be reached.
- Making other Linux tools heavier: none of this ships in `gwt-1` or changes the
  download of existing tools.

## What the spike proved (2026-12-09, unkernel 0.3.0-261208-e33fa0c)

In the real kernel (Node harness, network tunnelled through an HTTP CONNECT proxy):
- `apk add buildah netavark` (buildah 1.44.0) works; build with
  `BUILDAH_ISOLATION=chroot`, `--storage-driver vfs`, `--network host`.
- The build context and container storage must not be on the overlay root
  (overlay-on-overlay fails): tmpfs worked.
- `FROM alpine:3.20` + `RUN apk add curl` + `COPY` + `CMD` built in ~4 s on
  arm64; exported a 6.9 MB OCI archive; the image ran (`buildah run`).
- `--platform linux/amd64` with `qemu-x86_64` registered in binfmt_misc (flag F;
  the kernel already exposes binfmt_misc) built the same Dockerfile in ~45 s; the
  image's architecture is `amd64` and `curl` in it is x86_64.

## Constraints found

- Browser engine runs in a Web Worker, which accepts only a declarative
  `NetSpec`: `{ kind: 'net', backend: { kind: 'wisp', servers, routes? } }`.
  No custom JS backend, so allowlisting must be enforced server-side.
- Cloudflare Workers TCP sockets (`connect()`) cannot reach Cloudflare IP ranges,
  port 25, private IPs. Docker Hub blobs (production.cloudflare.docker.com) and
  registry.npmjs.org are on Cloudflare. HTTP(S) via `fetch()` has no such limit.
- Workers: 6 connections waiting on headers per invocation; a WebSocket stays one
  invocation while connected; runtime rollovers can end it after ~20 min.
- Docker Hub anonymous pull limits are per source IP; Worker egress IPs are
  shared, so uncached pulls may be throttled.
- Guest memory is RAM; `vfs` copies every layer per step, so big bases
  (e.g. `node:22`, ~1 GB) must not live in tmpfs.

## Approaches (relay)

- **A. Allowlisted relay (chosen by the owner).** Only known registries,
  distro mirrors and language registries; ports 443/80. Hard to abuse; `RUN`
  against other hosts fails with a message naming the host.
- B. Any host on 443/80 with private ranges blocked. More Dockerfiles work, but
  it is an open relay on our domain (abuse, IP reputation). Rejected.
- Also rejected: a third-party public Wisp server (not ours, no allowlist).

## Design

### 1. Two network paths, one allowlist

**Registry path (image pulls) — HTTP routes + Worker `fetch()`.**
The guest's `registries.conf` maps each supported registry to a plain-HTTP
mirror host, e.g. `docker.io` → `docker.io.reg.gwt` (insecure, HTTP). The
engine's `NetSpec.backend.routes` sends `http://<reg>.reg.gwt/*` to
`https://<origin>/oci/<reg>/*`, answered with the page's `fetch()`.
The Worker's `/oci/<registry>/v2/...` handler:
- accepts only GET/HEAD on `/v2/` manifest, blob and tag-list paths of a known
  registry;
- does the anonymous token dance itself (401 → `WWW-Authenticate` realm →
  token → retry), follows blob redirects, and streams the body;
- caches blobs (content-addressed, immutable) and manifests by digest in the
  Cache API; tag manifests briefly (5 min). Only responses with a
  `content-length` of at most 64 MB are cached; keys carry a version (`v1`), and
  a by-digest response is cached only when upstream's `docker-content-digest`
  (when sent) matches the requested digest;
- optionally authenticates Docker Hub pulls with a `DOCKERHUB_TOKEN` secret
  when set (raises the pull limit; falls back to an anonymous token once if
  Docker Hub rejects it); never exposes it to the client;
- when Docker Hub answers 429 (registry or token endpoint) for an official
  image (`library/<name>`), retries the same manifest or blob against ECR
  Public's mirror `public.ecr.aws/docker/library/<name>` (identical digests,
  ECR's own token dance and CDN hosts) and caches the result under the docker.io
  key; non-library repositories keep the rate error.

**Build-step path (`RUN` network) — Wisp relay on the Worker.**
`/api/wisp` upgrades to a WebSocket speaking Wisp v1. For each CONNECT stream
the relay checks the hostname against the allowlist, port ∈ {443, 80}, TCP only,
then `connect()`s. Verified in the SDK source: `wispBackend`'s default
`lookup` hands the guest fake IPs and its `connect` maps them back, so the
relay receives hostnames; no DNS is needed and IP literals can be refused.
The relay refuses: non-allowlisted hosts, IP literals, UDP, other ports. It
checks `Origin` is our site. Hosts served from Cloudflare IPs (notably
registry.npmjs.org) fail at `connect()`. For npm (the common case) v1 adds a
package route: `containers.conf` `[containers] env` sets
`npm_config_registry=http://registry.npmjs.org.pkg.gwt/` for RUN containers
only (not saved in the image config), and the routes send that host to the
Worker's `/pkg/npm/*`, answered with `fetch()` (tarball URLs in packuments are
rewritten to the same route). Other Cloudflare-hosted hosts get the relay's
"not reachable from the build relay" message, which the tool shows.

Allowlist (one shared module used by Worker and page copy):
registries above + their blob CDNs; `dl-cdn.alpinelinux.org`, `deb.debian.org`,
`security.debian.org`, `archive.ubuntu.com`, `security.ubuntu.com`,
`ports.ubuntu.com`, `pypi.org`, `files.pythonhosted.org`, `proxy.golang.org`,
`sum.golang.org`, `crates.io`, `static.crates.io`, `index.crates.io`,
`rubygems.org`, `repo.maven.apache.org`, `github.com`, `codeload.github.com`,
`objects.githubusercontent.com`, `raw.githubusercontent.com`.

Caps per Wisp session: 6 concurrent streams (the Workers limit on simultaneous
outbound connections per invocation), DATA payloads of at most 64 KiB (a larger
one closes the stream with 0x41), 2 GB total bytes, 30 min.
Abuse limits (my call): Workers Rate Limiting binding keyed by client IP (IPv6
by its /64) —
Wisp session opens 10 per 10 min, `/oci` + `/pkg` requests 600 per minute;
an env kill switch `BUILD_RELAY=off` (set as a Worker secret so deploys keep
it; DEPLOYMENT.md) turns both paths off (the page then says building is paused). `Origin` must be our site (stops browsers on other
sites; not a defence against scripts, which the rate limit covers). A Worker
runtime rollover (~20 min) drops the session: the build fails with "network
dropped, try again" — no resumable streams in v1.

### 2. Image and engine

- A second image, `gwt-docker-1.erofs`, built by the same script with a separate
  package list: base Alpine + `buildah netavark crun` + `qemu-x86_64 qemu-i386`
  (+ `qemu-arm` if arm/v7 passes) + a `/usr/share/gwt/build.sh` driver and
  `registries.conf`/`containers.conf`. Served from R2 at
  `/models/unkernel/gwt-docker-1.erofs`; only this tool downloads it.
- The engine module gains a profile: `getEngine({ profile: 'docker' })` boots
  that image with `mem` 2048 (1536 on phones), the Wisp + routes `NetSpec`,
  and a scratch disk for `/var/lib/containers` and the context (ext4 on a
  sparse in-memory or OPFS-backed disk — builder picks after measuring), so
  layers do not live in guest RAM. Profiles are separate engines; the existing
  default profile and its tools are untouched.
- The driver script does: mount scratch disk, register binfmt for the target
  arch, `buildah build --isolation chroot --network host --platform …
  --layers=false -f Dockerfile …`, then `buildah push` to `docker-archive:` and
  `oci-archive:` under the run's output dir, print size/digest/arch as a final
  JSON line. User values go in as argv/input files, never interpolated into a
  shell string (same rule as the GPG tool).

### 3. Page (`/tools/dockerfile-build`, beta, full Linux tool)

- `<UnkernelInfo>` plus a network acknowledgement panel shown before the first
  build: what goes through the relay, the allowlisted hosts, that the relay
  sees which hosts you reach (HTTPS from RUN steps stays encrypted; image
  pulls, npm packages and plain-HTTP traffic are handled by our Worker in the
  clear), and that registry pulls are cached on our side. Checkbox "I understand", remembered in
  localStorage; the Build button is disabled until checked.
- Inputs: Dockerfile editor (prefilled example), build context (files, a
  folder, or a .zip/.tar; cap 200 MB), platform select (amd64 default with a
  "slower: emulated" note; arm64 "fastest"), tag, build args (key=value list),
  target stage (optional).
- Build log panel streaming `onOutput`; progress line; Cancel.
- Results: image size, digest, architecture; download `image.tar`
  (docker load) and `image.oci.tar`; a copyable `docker load -i image.tar` hint.
- Errors: blocked host (names it, links the allowlist), unreachable
  Cloudflare-hosted host, out of memory/disk, unsupported instruction, network
  dropped (retry).
- EN and ID copy; registry entry, SEO entry, sitemap, E2E with the fake engine.

## Builder's calls

- Image upload: the build script only produces `gwt-docker-1.erofs` (+ json);
  it is uploaded to both R2 buckets with `CLOUDFLARE_API_TOKEN_ALL` like
  `gwt-1`. Size budget ≤ 150 MB.
- v1 is done with `linux/amd64` and `linux/arm64`; `linux/386` and
  `linux/arm/v7` ship only if a build with a `RUN` step passes for each.
- The fake engine for E2E mimics the driver: streamed log lines, a final JSON
  result line, `image.tar` and `image.oci.tar` in the run's output dir.

- Scratch disk backing (memory vs OPFS) and size, after measuring a
  `node:22-slim` amd64 build.
- Whether `linux/arm/v7` makes v1 (keep only if a build with `RUN` passes).
- Exact blob-CDN hostnames per registry (log them from real pulls).
- Whether vfs or overlay storage on the scratch ext4 is faster (overlay is
  preferred if it works on ext4 in the guest).
- Wisp implementation details (v1 framing, flow control) — verify against the
  unkernel Wisp client.

## Testing

- Unit: allowlist, Wisp frame parser/policy, OCI path parser, token-dance
  logic (mocked fetch), argv builder, result-line parser.
- Worker tests for `/oci/*` and `/api/wisp` policy (refusals included).
- Real-kernel Node test: build the spike Dockerfile for arm64 and amd64 with
  the network through a local relay stand-in.
- E2E with the fake engine: acknowledgement gate, build → downloads, blocked-host
  error, cancel. Live check after deploy: a real amd64 build on the site.
