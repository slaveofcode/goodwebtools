// End-to-end check of the Dockerfile Build network path: boots gwt-docker-1
// on the real unkernel kernel with the `docker` engine profile's own options
// (profileKernelOptions('docker') from src/services/unkernel/engine.lib.ts, so
// the guest network is dockerNetSpec(RELAY): the Wisp relay at /api/wisp and
// the registry and npm routes at /oci and /pkg/npm), runs the driver with the
// page's own argv (validateBuild + buildArgv), and reads the outcome the way
// the page does (parseResult, classifyFailure from src/tools/dev/dockerfile.lib.ts).
//
//   npx wrangler dev --var DEV_ORIGINS_LOCALHOST:1      (the relay, port 8787)
//   npx -y node@24 scripts/unkernel/check-docker-relay.mjs [IMAGE]
//
// IMAGE defaults to scripts/unkernel/out/gwt-docker-1.erofs. RELAY (default
// http://127.0.0.1:8787) and ORIGIN (default http://localhost:4321, sent as the
// WebSocket's Origin header, which a browser sets itself) point it at another
// relay. ONLY=name,name runs some cases; the `missing-image`, `rate` and `paused`
// cases run only when named (`paused` wants a relay started with
// --var BUILD_RELAY:off).
//
// Differences from the browser: the scratch disk is the same bundled ext4
// template in memory, built here as a CowDisk (the "data" disk spec is a
// browser-only device), and the image is read from a local file.
//
// The default example's `apk add` fetches over HTTPS from inside the guest; a
// TLS-intercepting proxy in front of this machine (CI sandboxes) makes that
// certificate check fail, which the case reports rather than hides. With
// GUEST_CA=<that proxy's CA bundle> a `default-ca` case also runs the example
// with the CA appended to the build's trust store first.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import {
  CowDisk, MemoryFs, SparseBase, bundledBoot, bundledKernelUrl, createKernel, loadKernelModule, readKwsparse,
} from 'unkernel/node';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const image = resolve(process.argv[2] ?? join(here, 'out/gwt-docker-1.erofs'));
const relay = (process.env.RELAY ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const origin = process.env.ORIGIN ?? 'http://localhost:4321';
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const guestCa = process.env.GUEST_CA ? readFileSync(process.env.GUEST_CA) : null;

// The site's own TypeScript (engine profile options, the tool's lib), bundled for Node.
const bundle = await build({
  stdin: {
    contents: [
      "export { profileKernelOptions } from './src/services/unkernel/engine.lib.ts';",
      "export { validateBuild, buildArgv, parseResult, classifyFailure } from './src/tools/dev/dockerfile.lib.ts';",
    ].join('\n'),
    resolveDir: root, loader: 'ts',
  },
  bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error',
});
const lib = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const { profileKernelOptions, validateBuild, buildArgv, parseResult, classifyFailure } = lib;

// The page's default Dockerfile, read from the island so the check follows it.
const island = readFileSync(join(root, 'src/islands/dev/DockerfileBuild.tsx'), 'utf8');
const DEFAULT_DOCKERFILE = JSON.parse(`"${/const DEFAULT_DOCKERFILE = '((?:[^'\\]|\\.)*)'/.exec(island)[1].replace(/"/g, '\\"')}"`);

const cases = [
  {
    name: 'default', title: 'the default example, linux/amd64',
    dockerfile: DEFAULT_DOCKERFILE, platform: 'linux/amd64', want: { arch: 'amd64' },
  },
  // With GUEST_CA (a PEM bundle), the default example again, trusting that CA
  // first: what an intercepting proxy in front of this machine needs.
  ...(guestCa ? [{
    name: 'default-ca', title: 'the default example trusting GUEST_CA, linux/amd64',
    dockerfile: DEFAULT_DOCKERFILE.replace(/^RUN /m, 'COPY gwt-guest-ca.pem /tmp/\nRUN cat /tmp/gwt-guest-ca.pem >> /etc/ssl/certs/ca-certificates.crt && '),
    files: { 'gwt-guest-ca.pem': guestCa }, platform: 'linux/amd64', want: { arch: 'amd64' },
  }] : []),
  {
    name: 'npm', title: 'node:22-slim + npm i left-pad, linux/arm64',
    dockerfile: 'FROM node:22-slim\nWORKDIR /app\nRUN npm i left-pad\n', platform: 'linux/arm64', want: { arch: 'arm64' },
  },
  {
    name: 'blocked', title: 'RUN wget https://example.com',
    dockerfile: 'FROM alpine:3.20\nRUN wget https://example.com\n', platform: 'linux/arm64',
    want: { failure: { kind: 'blocked-host', host: 'example.com' } },
  },
  {
    name: 'missing-image', title: 'FROM an image the registry does not serve anonymously (401)', optIn: true,
    dockerfile: 'FROM gwt-no-such-user/no-such-image:1\n', platform: 'linux/arm64',
    want: { failure: { kind: 'auth' } },
  },
  {
    // Keeps the relay's /oci + /pkg allowance (600 per 60 s) used up during the
    // build, so the pull gets the relay's own 429.
    name: 'rate', title: 'a pull after the relay\'s registry rate limit is used up (429)', optIn: true,
    prepare: () => burn(`${relay}/oci/docker.io/v2/library/alpine/manifests/sha256:c64c687cbea9300178b30c95835354e34c4e4febc4badfe27102879de0483b5e`),
    dockerfile: 'FROM alpine:3.19\n', platform: 'linux/arm64',
    want: { failure: { kind: 'rate' } },
  },
  {
    name: 'paused', title: 'the default example against a paused relay (BUILD_RELAY=off)', optIn: true,
    dockerfile: DEFAULT_DOCKERFILE, platform: 'linux/amd64', want: { failure: { kind: 'network' } },
  },
].filter(c => (only ? only.has(c.name) : !c.optIn));

/**
 * HEAD requests to `url`, 40 at a time, until the returned stop() is called:
 * keeps the relay's per-minute allowance used up across window boundaries.
 */
function burn(url) {
  let on = true, sent = 0, limited = 0;
  const runs = Array.from({ length: 40 }, async () => {
    while (on) {
      const r = await fetch(url, { method: 'HEAD' }).catch(() => null);
      sent++;
      if (r?.status === 429) limited++;
    }
  });
  return async () => {
    on = false;
    await Promise.all(runs);
    console.log(`[check] ${sent} HEAD ${url}: ${limited} answered 429`);
  };
}

// The docker profile's kernel options, with the two Node stand-ins.
const opts = profileKernelOptions('docker', { origin: relay, coarsePointer: false });
const template = await readKwsparse(bundledBoot(await loadKernelModule(bundledKernelUrl)).datadisk);
const io = new MemoryFs();
const net = { ...opts.net, backend: { ...opts.net.backend, headers: { Origin: origin } } };
console.log(`image ${image}\nrelay ${opts.net.backend.servers} (Origin ${origin}), ${Object.keys(opts.net.backend.routes).length} routes\n`);
const vm = await createKernel({
  distro: image, memoryMiB: opts.memoryMiB, net,
  disks: [new CowDisk(new SparseBase(template.size, template.map()))], mounts: { '/mnt/io': io },
});

let failed = 0;
try {
  for (const [i, c] of cases.entries()) {
    const v = validateBuild({ dockerfile: c.dockerfile, tag: '', buildArgs: '', target: '', platform: c.platform });
    if (!v.ok) throw new Error(`${c.name}: validateBuild refused ${v.field}`);
    const dir = `run${i}`;
    io.mkdirp(`${dir}/ctx`);
    io.writeFile(`${dir}/Dockerfile`, c.dockerfile);
    for (const [f, data] of Object.entries(c.files ?? {})) io.writeFile(`${dir}/ctx/${f}`, data);
    const done = await c.prepare?.();
    const t = Date.now();
    let r, thrown;
    try {
      r = await vm.exec('sh', buildArgv(v, c.platform), { user: 'root', cwd: `/mnt/io/${dir}`, signal: AbortSignal.timeout(1_800_000) });
    } catch (e) {
      thrown = e;
    }
    await done?.();
    const log = r ? `${r.stdout}${r.stderr}` : '';
    const secs = ((Date.now() - t) / 1000).toFixed(0);
    let problem = thrown ? `threw ${thrown?.message ?? thrown}` : null;
    let outcome;
    if (!problem && r.exitCode === 0) {
      const res = parseResult(r.stdout);
      outcome = `GWT-RESULT ${r.stdout.trimEnd().split('\n').filter(l => l.startsWith('GWT-RESULT ')).at(-1)?.slice(11)}`;
      if (!res) problem = 'no GWT-RESULT';
      else if (c.want.failure) problem = 'built, want a failure';
      else if (res.arch !== c.want.arch) problem = `arch ${res.arch}, want ${c.want.arch}`;
      else if (res.size !== io.stat(`${dir}/out/image.tar`).size) problem = 'size is not image.tar\'s';
    } else if (!problem) {
      const f = classifyFailure(log, r.exitCode);
      outcome = `exit ${r.exitCode}, classifyFailure → ${JSON.stringify(f)}`;
      if (!c.want.failure) problem = 'failed, want a build';
      else if (JSON.stringify(f) !== JSON.stringify(c.want.failure)) problem = `want ${JSON.stringify(c.want.failure)}`;
    }
    if (problem) failed++;
    console.log(`${problem ? 'FAIL' : 'PASS'}  ${c.title}  (${secs} s)\n      ${outcome ?? ''}${problem ? `\n      ${problem}` : ''}`);
    if (problem || process.env.VERBOSE) console.log(log.slice(-4000).replace(/^/gm, '      | '));
    io.rm(dir, { recursive: true, force: true });
  }
} finally {
  await vm.stop();
}
console.log(`\n${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
