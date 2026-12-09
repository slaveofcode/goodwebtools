# Dockerfile Build — run and explore the built image

Date: 2026-12-09. Extends the Dockerfile Build tool (`docs/superpowers/specs/2026-12-09-dockerfile-build-design.md`).

## Intent

After a build, the user wants to **do anything with the image they just built, without leaving the page**:
- check that it works;
- explore what is inside it;
- test it;
- if it is a web server, start it and send it requests ("ping it or do some request data").

Today the tool only offers the two download files; to run the image, the user has to go to a machine with Docker.

Success: from the result panel the user can, in the same sandboxed in-browser VM that built the image:
1. run the image's default command and see its output and exit code;
2. run their own commands in the container, including pass/fail tests;
3. open an interactive shell in the container;
4. start the image's server in the background, watch its logs, and send it HTTP requests with any method, path, headers and body, seeing status, headers, body and timing;
5. browse the container's filesystem and download files;
6. see the image's configuration.

## Goals

- **One live container per page.** It is started from the built image with an explicit **Start container** button (not automatically, to save memory and disk), and stays until the user stops it, rebuilds, or leaves the page. Files written by one action are visible to the next.
- **Five panels on the result** (Approach B, chosen by the owner): **Run**, **Terminal**, **Server**, **Files**, **Inspect**.
- **Works for every platform the tool builds**: amd64, arm64, 386 and arm/v7. Foreign architectures run under the same qemu-user emulation as their builds, and the UI says they are slower.
- **EN and ID copy.** Never use "alat" for "tool" in Indonesian.

## Non-goals

- Reaching the container's server from the user's browser tab or from the internet: no port forwarding and no preview iframe. Requests are made from inside the VM.
- Running arbitrary registry images without building. A one-line `FROM nginx` Dockerfile already covers it.
- Several containers at once, docker-compose, volumes, or a container network between containers.
- Pushing images to a registry.

## Anti-goals (a failure even if it works)

- Any new path that lets the container, or the page, reach hosts outside the build relay's allowlist. Container traffic goes through the same Wisp relay and allowlist as `RUN` steps; nothing in this feature widens it.
- Anything that exposes the VM or container as a service to other users or the internet.
- Leaving a running container or VM consuming memory after the user leaves the page. The existing engine lifecycle stops the VM on navigation and `pagehide`.

## Constraints and facts (from the code)

- **Engine API** (`src/services/unkernel/engine.ts`):
  - `run(cmd, args, io)` is a one-shot exec with `files`, `outputs`/`outputDir`, `onOutput`, `signal` and `maxOutput`.
  - `spawnShell({cols, rows})` is a long-lived pty session (`output` stream, `write`, `resize`, `close`). The Linux Terminal tool uses it with `@xterm/xterm` (`src/islands/dev/LinuxTerminal.tsx`).
  - The fake engine (`src/services/unkernel/fake.ts`) also has a `spawnShell`.
  - The docker profile VM is pooled: it lives while the user stays on the page, and its scratch data disk (`/data`) keeps state across runs in that session.
- **Build driver** (`scripts/unkernel/docker/build.sh`):
  - It deletes the built image from container storage after export and removes all working containers at the start of every build.
  - The page keeps `out/image.tar`, a docker-archive tagged with the user's tag, in memory.
- **buildah 1.44** with `BUILDAH_ISOLATION=chroot`, crun and netavark.
  - `buildah from` creates a working container.
  - `buildah run --network host <ctr> -- cmd…` runs a process in it; the rootfs persists across `run` calls but processes don't.
  - `buildah run -t` allocates a tty.
  - `buildah mount <ctr>` gives the rootfs path.
  - `buildah inspect` returns the image or container config as JSON.
- **Networking:** with `--network host`, a server in the container listens on the VM's loopback. A client in the VM (`curl localhost:PORT`) reaches it, and outbound traffic goes through the VM's net, which is the relay.
- **Not in the guest image:** `gwt-docker-1` has no `curl`.

## Approaches considered

- **A — one-shot runs.**
  - Each action creates a fresh container, runs one thing and discards it. That covers the default command, a custom command, and "start server, wait, one request, stop".
  - Simple and robust, but exploring is clumsy: no state persists and a server restarts per request.
  - Its actions are all a subset of B.
- **B — live container session (chosen).**
  - One persistent working container per page session, with the five panels.
  - It reuses the engine's existing pty sessions for the terminal and the server, and one-shot runs for commands, requests, files and inspect.
- **C — podman with real port publishing in the VM.**
  - Heavier image and more moving parts, and the server is still unreachable from the tab.
  - B achieves the same results with what exists. Dropped.

## Design (B)

### Guest side: a run driver in a new image `gwt-docker-2`

New script `/usr/share/gwt/run.sh`, shipped in a new guest image `gwt-docker-2`. It is `gwt-docker-1` plus `run.sh` plus `curl`, built with `IMAGE=gwt-docker-2 PACKAGES=packages-docker.txt` after `curl` is added to `packages-docker.txt`. It is uploaded to both R2 buckets, `image.ts` points at it, and `FIRST_USE_MB` is updated. The image name is bumped because `/models` is served immutable.

It uses the same conventions as `build.sh`:
- run as root;
- every user value arrives as its own argv element and is never spliced into a shell string;
- the same storage driver, scratch mounts and binfmt registration, factored into a shared `/usr/share/gwt/common.sh` that `build.sh` also sources, or duplicated if sharing is awkward (builder's call);
- `GWT-ERROR <code> <reason>` on failures;
- machine-readable result lines prefixed `GWT-`.

Subcommands:

| Subcommand | What it does |
|---|---|
| `load <archive> <tag>` | `buildah pull docker-archive:<archive>`, then `buildah rm` any existing working container named `gwt-run`, then `buildah from --name gwt-run <image>`. Prints `GWT-RUN {"container":"gwt-run","arch":…}`. Re-running replaces the container, which is the "reset" action. |
| `exec [--workdir D] [--env K=V]… -- cmd args…` | `buildah run --network host [--workingdir] [--env] gwt-run -- cmd…`. With no cmd, it runs the image's ENTRYPOINT plus CMD (resolved from `buildah inspect`). Streams output; exits with the process's exit code. |
| `shell [cmd]` | `buildah run -t --network host gwt-run -- <cmd or /bin/sh, falling back to /bin/bash or busybox sh>`. Used inside a pty session. |
| `serve` | Like `exec` with the default command, but meant for a pty or long-lived session. Output is the server's log. |
| `request <method> <url> [--header K:V]… [--data-file F] [--timeout S]` | Runs `curl` in the VM, not in the container, against `http://localhost:<port><path>`, with `-sS -D <headers-out> -o <body-out> -w <timing json>`. The url must be `http://localhost` or `http://127.0.0.1`, any port; the script refuses anything else. Bodies go through files. Prints `GWT-RESPONSE {status, timings, sizes}`. |
| `ls <path>` | Lists one directory of the container's rootfs (via `buildah mount`) as JSON lines: name, type, size, mode and symlink target. No recursion. Paths are confined to the rootfs, with no escaping via `..` or symlinks; symlinks are listed, not followed, when resolving. |
| `get <path> <out>` | Copies one regular file from the rootfs to an output file, with a size cap. |
| `inspect` | `buildah inspect --type image` JSON for the running image: Entrypoint, Cmd, Env, WorkingDir, ExposedPorts, User, Labels, layers and size. |
| `stop` | Kills processes in the container. `buildah run` children are killed via the session that owns them. Then `buildah rm gwt-run`. |

The build driver keeps deleting its own image after export. Run always starts from the archive the page holds. That keeps build and run independent and lets "load" work after the VM was restarted.

### Page side (`src/islands/dev/DockerfileBuild.tsx`, plus new subcomponents)

- **Controls on the result panel.** A "Run & explore" section appears under the downloads, with a **Start container** button. Start runs `run.sh load` on `out/image.tar`, passed back in as an input file.
- **The five tabs.** Once the container is up, the section shows the tabs plus **Reset** (reload a fresh container) and **Stop**. A new build stops and discards the current container.
- **Run tab:**
  - "Run default command" shows the resolved ENTRYPOINT/CMD.
  - "Run a command" takes a command line, split shell-style into argv on the page; no shell unless the user types `sh -c …`. It has optional env lines and a workdir.
  - Output streams to a log with the exit code. **Test mode** shows a pass/fail badge on exit code 0, with an optional "expect output contains" check.
  - Each run is cancellable.
- **Terminal tab:** an xterm session (reuse the LinuxTerminal terminal setup) on `spawnShell`, with `sh /usr/share/gwt/run.sh shell` typed into it, so the user lands in a shell inside the container. Closing the tab ends the session.
- **Server tab:**
  - "Start server" opens a second, hidden pty session running `run.sh serve`. Its output is the live server log, capped. "Stop server" closes that session.
  - **Request form:**
    - method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS);
    - port, prefilled from the image's ExposedPorts (first one) or 80/8080, and editable;
    - path;
    - headers (key/value rows);
    - body (text, JSON or a file upload).
  - **Response view:** status, headers, body (pretty-printed when JSON, text otherwise, with a download button for binary or large bodies) and timing.
  - **History:** the last N requests in memory, with re-send.
- **Files tab:** a directory browser starting at `/` and at WORKDIR, with breadcrumb navigation, file sizes and types, and a download per file. Text files under a size limit get an inline preview.
- **Inspect tab:** the image config in a readable list, plus the raw JSON.
- **Messages:**
  - Network notes: "the container can reach only the build relay's allowed hosts", and "the server is reachable only from inside this sandbox".
  - Emulation note for non-native platforms.
  - Clear errors for each `GWT-ERROR`.

### Lifecycle and safety

- **One container per page:** `gwt-run`. Starting a build stops the server and terminal sessions and removes the container.
- **When the VM stops** (navigation or `pagehide`), everything goes with it. Nothing persists.
- **Requests only to localhost, enforced in two places:** the page builds the URL from port plus path, and `run.sh request` refuses any URL whose host is not `localhost` or `127.0.0.1`.
- **Caps** (exact values are the builder's call, stated in the plan):
  - request body upload;
  - response body kept in memory (larger bodies truncated, with a note);
  - file download size;
  - server log and run log lines (same 2000-line cap as the build log);
  - per-request timeout.

## Decided

- Approach B, as above.
- **Image source and new image:** the run starts from the page's `image.tar`, not from build storage, and ships in a new guest image `gwt-docker-2` that adds curl and `run.sh`.
- **Networking:** host network inside the VM; requests made by curl in the VM to localhost.

## Calls made after the builder check (owner may override)

- **Root in pty sessions:** `spawnShell` currently runs as the guest's default `user`; only `run()` is root on the docker profile. Add a `user` option to `spawnShell` (engine API; fake engine and LinuxTerminal unaffected because they omit it), and have the docker profile's sessions pass `user: 'root'`. No sudo/su in the image.
- **One run-queue action at a time:** `run()` calls are serialized by the runner. Keep that: Run-tab commands, requests, Files and Inspect go through the queue; the UI disables the other queue-backed buttons while one runs and always offers Cancel. Requests default to a 30 s timeout. The Terminal and Server use their own pty sessions, so they keep running alongside. No engine concurrency change.
- **Terminal survives tab switches:** the xterm and its session stay mounted (hidden) while the user is on another panel; at most two pty sessions exist (terminal + server). The session ends on Stop/Reset, a new build, or leaving the page.
- **Concurrent buildah use of one container** is a third spike (below).

## Left to the builder (to settle in the plan, with a spike where marked)

- **Spike:** whether a second `spawnShell` session can run alongside `run()` calls and the terminal session in the same VM. If not, the server falls back to a backgrounded `buildah run` under `setsid` with a log file, read by polling `run.sh logs`.
- **Spike:** whether `buildah run` processes are fully killed when their pty session closes. If not, `stop` needs a process-group kill or `buildah run --pid`/cgroup handling.
- **Spike:** whether `buildah run` on `gwt-run` works while another `buildah run` (the server in a pty) is live on the same container, and whether `buildah mount` for Files works meanwhile. Fallback: `load` keeps one `buildah mount` open for the session and Files read that path directly; if concurrent `run` is refused, the Terminal/Run tabs show "stop the server first" (one process at a time, enforced in the UI).
- Whether to share code between `build.sh` and `run.sh` via `common.sh`.
- **Test strategy:**
  - unit tests for argv building, URL and port validation, and response/inspect parsing;
  - e2e with the fake engine, extending it with scripted shell sessions if needed;
  - a real check through the Task-8-style harness against `wrangler dev`: an nginx or busybox httpd image, start, a GET and a POST, Files, Inspect, and the arm64 default command.
- Exact UI layout within the existing design system, and the caps.
