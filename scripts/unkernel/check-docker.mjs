// Boots gwt-docker-2.erofs on the real unkernel kernel and runs the Dockerfile
// Build driver (/usr/share/gwt/build.sh) the way the browser engine does: the
// guest network is the SDK's fetchRoutes() over wispBackend() against the
// build relay (worker/wisp-relay.js at /api/wisp, worker/oci-proxy.js at
// /oci and /pkg/npm), the scratch disk is the in-memory data disk the browser
// gets from { kind: "data", template: "bundled", mode: "snapshot" }, and the
// run's files are in a MemoryFs at /mnt/io.
//
//   npx wrangler dev --var DEV_ORIGINS_LOCALHOST:1      (the relay, port 8787)
//   node check-docker.mjs [IMAGE] [JSON]   (Node >= 24; default out/gwt-docker-2.erofs)
//
// RELAY (default http://127.0.0.1:8787) and ORIGIN (default
// http://localhost:4321) point it at another relay. ONLY=name,name runs some
// cases by name (no JSON is written then). The image bytes the first
// build reads (boot included) become firstUseMB in the JSON.
//
// The fixtures' RUN steps fetch Alpine packages over plain HTTP: HTTPS from
// the guest works through the relay, but a TLS-intercepting proxy in front of
// this machine (CI sandboxes) makes certificate checks fail inside the guest.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  CowDisk, MemoryFs, SparseBase, bundledBoot, bundledKernelUrl, createKernel, fetchRoutes,
  loadKernelModule, readKwsparse, wispBackend,
} from 'unkernel/node';
import { NPM_ROUTE_HOST, REGISTRIES } from '../../worker/build-allowlist.js';

const here = dirname(fileURLToPath(import.meta.url));
const image = resolve(process.argv[2] ?? join(here, 'out/gwt-docker-2.erofs'));
const jsonPath = resolve(process.argv[3] ?? image.replace(/\.erofs$/, '.json'));
const relay = (process.env.RELAY ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const origin = process.env.ORIGIN ?? 'http://localhost:4321';
const MB = 1024 * 1024;

// The kept platforms, with what `uname -m` says inside a RUN step.
const PLATFORMS = {
  'linux/amd64': { arch: 'amd64', uname: 'x86_64' },
  'linux/arm64': { arch: 'arm64', uname: 'aarch64' },
  'linux/386': { arch: '386', uname: 'i686' },
  'linux/arm/v7': { arch: 'arm', uname: 'armv7l' },
};

// --- a minimal ustar writer (for the context-archive cases).
function tar(entries) {
  const blocks = [];
  for (const [name, text] of entries) {
    const body = Buffer.from(text);
    const h = Buffer.alloc(512);
    h.write(name, 0, 100);
    h.write('0000644\0', 100);
    h.write('0000000\0', 108);
    h.write('0000000\0', 116);
    h.write(`${body.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.write('        ', 148);
    h.write('0', 156);
    h.write('ustar\0' + '00', 257);
    let sum = 0;
    for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(h, body, Buffer.alloc((512 - (body.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return Buffer.concat(blocks);
}

// --- reading the docker-archive back (manifest.json and the image config).
function untar(buf) {
  const files = new Map();
  for (let o = 0; o + 512 <= buf.length;) {
    const h = buf.subarray(o, o + 512);
    if (h.every((b) => b === 0)) break;
    const name = h.subarray(0, 100).toString().replace(/\0.*$/s, '');
    const size = parseInt(h.subarray(124, 136).toString().replace(/\0.*$/s, '').trim() || '0', 8);
    files.set(name, buf.subarray(o + 512, o + 512 + size));
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const alpineDockerfile = (extra = '') => [
  'FROM docker.io/library/alpine:3.20',
  'RUN sed -i s/https:/http:/ /etc/apk/repositories && apk add --no-cache curl >/dev/null && echo "uname=$(uname -m)" && curl --version | head -1',
  'COPY a.txt /a.txt',
  extra,
  'CMD ["cat", "/a.txt"]',
].filter(Boolean).join('\n') + '\n';

const allCases = [
  ...Object.entries(PLATFORMS).map(([platform, want]) => ({
    name: `alpine ${platform}`,
    platform,
    dockerfile: alpineDockerfile(),
    files: { 'ctx/a.txt': 'from the context\n' },
    want: { exit: 0, arch: want.arch, output: [`uname=${want.uname}`, 'curl '] },
  })),
  {
    name: 'npm through /pkg/npm (node:22-slim, amd64)',
    platform: 'linux/amd64',
    dockerfile: 'FROM node:22-slim\nWORKDIR /app\nRUN npm i left-pad && node -e "console.log(\'pad=\' + require(\'left-pad\')(\'x\', 5, \'-\'))"\n',
    files: { 'ctx/.keep': '' },
    want: { exit: 0, arch: 'amd64', output: ['pad=----x'], noEnv: 'npm_config_registry' },
  },
  {
    name: 'leftovers of a cancelled build are removed at start',
    platform: 'linux/arm64',
    // A built-but-never-exported image, as a build cancelled during export leaves it.
    before: 'buildah --storage-driver overlay tag docker.io/library/alpine:3.20 gwt-build-99999',
    after: "buildah --storage-driver overlay images --noheading --format '{{.Name}}' | grep gwt-build- || echo no-leftovers",
    dockerfile: 'FROM docker.io/library/alpine:3.20\nRUN true\n',
    files: { 'ctx/.keep': '' },
    want: { exit: 0, arch: 'arm64', output: [], afterOutput: 'no-leftovers' },
  },
  {
    name: 'context from a .tar.gz, --build-arg and --target',
    platform: 'linux/arm64',
    dockerfile: 'FROM docker.io/library/alpine:3.20 AS base\nARG GREETING\nCOPY sub/b.txt /b.txt\nRUN echo "greeting=$GREETING $(cat /b.txt)"\nFROM base AS other\nRUN false\n',
    files: { 'ctx.tar.gz': gzipSync(tar([['sub/b.txt', 'from the archive\n']])) },
    context: 'ctx.tar.gz',
    args: ['--target', 'base', '--build-arg', 'GREETING=hello'],
    want: { exit: 0, arch: 'arm64', output: ['greeting=hello from the archive'] },
  },
  {
    name: 'context archive with a .. member is refused',
    platform: 'linux/arm64',
    dockerfile: 'FROM docker.io/library/alpine:3.20\n',
    files: { 'bad.tar': tar([['ok.txt', 'x'], ['../evil.txt', 'x']]) },
    context: 'bad.tar',
    want: { exit: 6, output: ['GWT-ERROR 6'] },
  },
  {
    name: 'context archive with an absolute member is refused',
    platform: 'linux/arm64',
    dockerfile: 'FROM docker.io/library/alpine:3.20\n',
    files: { 'abs.tar': tar([['/etc/evil', 'x']]) },
    context: 'abs.tar',
    want: { exit: 6, output: ['GWT-ERROR 6'] },
  },
  {
    name: 'tag that is not a lowercase name[:tag] is refused',
    platform: 'linux/arm64',
    tag: 'Bad/Tag:1',
    dockerfile: 'FROM docker.io/library/alpine:3.20\n',
    files: { 'ctx/.keep': '' },
    want: { exit: 2, output: ['GWT-ERROR 2 bad tag'] },
  },
  {
    name: 'unsupported platform',
    platform: 'linux/s390x',
    dockerfile: 'FROM docker.io/library/alpine:3.20\n',
    files: { 'ctx/.keep': '' },
    want: { exit: 3, output: ['GWT-ERROR 3'] },
  },
  {
    name: 'RUN reaching a host that is not on the relay list',
    platform: 'linux/arm64',
    dockerfile: 'FROM docker.io/library/alpine:3.20\nRUN wget -O- http://example.com/\n',
    files: { 'ctx/.keep': '' },
    want: { exitNot: 0, output: ['Connecting to example.com (198.18.', 'Connection reset by peer'] },
  },
];

// ONLY=name,name runs some cases (the JSON is then not written).
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const cases = only ? allCases.filter((c) => only.has(c.name)) : allCases;

// The guest's network, as the browser engine's NetSpec describes it.
const routes = Object.fromEntries(Object.entries(REGISTRIES).map(([name, r]) => [r.route, `${relay}/oci/${name}`]));
routes[NPM_ROUTE_HOST] = `${relay}/pkg/npm`;
const net = fetchRoutes(wispBackend(`${relay.replace(/^http/, 'ws')}/api/wisp`, { headers: { Origin: origin } }), routes);

// The scratch disk: the browser's in-memory data disk (bundled 4 GiB ext4
// template labelled kwdata, mounted by the base at /data).
const template = await readKwsparse(bundledBoot(await loadKernelModule(bundledKernelUrl)).datadisk);
const scratch = new CowDisk(new SparseBase(template.size, template.map()));

const io = new MemoryFs();
console.log(`image ${image}\nrelay ${relay} (Origin ${origin})`);
const vm = await createKernel({ distro: image, memoryMiB: 2048, net, disks: [scratch], mounts: { '/mnt/io': io } });
let failed = 0;
let firstUseMB;
try {
  for (const [i, c] of cases.entries()) {
    const dir = `run${i}`;
    io.mkdirp(dir);
    io.writeFile(`${dir}/Dockerfile`, c.dockerfile);
    for (const [f, data] of Object.entries(c.files)) io.writeFile(`${dir}/${f}`, data);
    const argv = ['/usr/share/gwt/build.sh', c.platform, c.tag ?? 'gwt-check:1', 'Dockerfile', c.context ?? 'ctx', 'out', ...(c.args ?? [])];
    const t = Date.now();
    let r;
    let problem = null;
    if (c.before) {
      const b = await vm.exec('sh', ['-c', c.before], { user: 'root', signal: AbortSignal.timeout(120_000) });
      if (b.exitCode !== 0) problem = `before: exit ${b.exitCode} ${b.stderr}`;
    }
    try {
      r = await vm.exec('sh', argv, { user: 'root', cwd: `/mnt/io/${dir}`, signal: AbortSignal.timeout(1_800_000) });
    } catch (e) {
      problem ??= `threw ${e?.message ?? e}`;
    }
    const log = r ? `${r.stdout}${r.stderr}` : '';
    if (!problem && c.want.exit !== undefined && r.exitCode !== c.want.exit) problem = `exit ${r.exitCode}, want ${c.want.exit}`;
    if (!problem && c.want.exitNot !== undefined && r.exitCode === c.want.exitNot) problem = `exit ${r.exitCode}`;
    for (const s of c.want.output ?? []) if (!problem && !log.includes(s)) problem = `output lacks ${JSON.stringify(s)}`;
    if (!problem && c.want.exit === 0) {
      const last = r.stdout.trimEnd().split('\n').at(-1);
      const m = /^GWT-RESULT (\{.*\})$/.exec(last);
      const res = m ? JSON.parse(m[1]) : null;
      if (!res) problem = `last line is not GWT-RESULT: ${JSON.stringify(last)}`;
      else if (res.arch !== c.want.arch || res.os !== 'linux' || res.tag !== 'gwt-check:1') problem = `result ${m[1]}`;
      else if (!/^sha256:[0-9a-f]{64}$/.test(res.digest)) problem = `digest ${res.digest}`;
      else {
        const archive = untar(Buffer.from(io.readFile(`${dir}/out/image.tar`)));
        const oci = untar(Buffer.from(io.readFile(`${dir}/out/image.oci.tar`)));
        const manifest = archive.get('manifest.json');
        if (!manifest) problem = 'image.tar has no manifest.json';
        else if (!oci.has('index.json')) problem = 'image.oci.tar has no index.json';
        else if (res.size !== io.stat(`${dir}/out/image.tar`).size) problem = `size ${res.size} is not image.tar's`;
        else {
          const [entry] = JSON.parse(manifest.toString());
          const config = JSON.parse(archive.get(entry.Config).toString());
          if (`sha256:${entry.Config.replace(/\.json$/, '')}` !== res.digest) problem = `digest ${res.digest} is not the config's`;
          else if (JSON.stringify(entry.RepoTags) !== JSON.stringify(['docker.io/library/gwt-check:1'])) problem = `RepoTags ${JSON.stringify(entry.RepoTags)}`;
          else if (config.architecture !== c.want.arch) problem = `config architecture ${config.architecture}`;
          else if (c.want.noEnv && (config.config?.Env ?? []).some((e) => e.startsWith(`${c.want.noEnv}=`))) problem = `${c.want.noEnv} left in the image's Env`;
        }
      }
    }
    if (!problem && c.after) {
      const a = await vm.exec('sh', ['-c', c.after], { user: 'root', signal: AbortSignal.timeout(120_000) });
      if (!a.stdout.includes(c.want.afterOutput)) problem = `after: ${JSON.stringify(a.stdout.trim())}`;
    }
    if (i === 0) firstUseMB = Math.ceil((vm.stats().block.bytesRead / MB) * 10) / 10;
    if (problem) failed++;
    console.log(`${problem ? 'FAIL' : 'PASS'}  ${c.name}  (exit ${r?.exitCode}, ${((Date.now() - t) / 1000).toFixed(0)} s)${problem ? `\n      ${problem}\n${log.slice(-3000).replace(/^/gm, '      | ')}` : ''}`);
    io.rm(dir, { recursive: true, force: true });
  }
} finally {
  await vm.stop();
}

const bytes = readFileSync(image);
const size = bytes.length;
const sha256 = createHash('sha256').update(bytes).digest('hex');
const prev = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
if ((prev.sha256 && prev.sha256 !== sha256) || (prev.size && prev.size !== size)) {
  console.error(`${jsonPath} describes another image (${prev.size} bytes, ${prev.sha256})`);
  process.exit(1);
}
const out = { size, sha256, firstUseMB: { 'dockerfile-build': firstUseMB } };
console.log(`\n${cases.length - failed}/${cases.length} passed; first use ${firstUseMB} MB; ${size} bytes (${(size / MB).toFixed(1)} MiB), sha256 ${sha256}`);
if (!failed && !only) {
  writeFileSync(jsonPath, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`${jsonPath}:\n${JSON.stringify(out, null, 2)}`);
} else {
  console.log(`${jsonPath} not written (failures)`);
}
process.exit(failed ? 1 : 0);
