// Boots the Dockerfile Build image on the real unkernel kernel and checks the
// run driver (/usr/share/gwt/run.sh) the way the page drives it: images are
// built with build.sh first (as the page does), then started with `load`,
// explored with exec/ls/get/inspect, served in a pty, requested with curl
// from inside the VM, and stopped. The guest network is the same as in
// check-docker.mjs (the relay's Wisp socket and registry routes).
//
//   npx wrangler dev --var DEV_ORIGINS_LOCALHOST:1      (the relay, port 8787)
//   npx -y node@24 scripts/unkernel/check-docker-run.mjs [IMAGE]
//
// IMAGE defaults to scripts/unkernel/out/gwt-docker-2.erofs. LOCAL=1 runs
// docker/run.sh and docker/common.sh from this checkout (copied into the run's
// files) instead of the copies in the image. RELAY and ORIGIN as in
// check-docker.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CowDisk, MemoryFs, SparseBase, bundledBoot, bundledKernelUrl, createKernel, fetchRoutes,
  loadKernelModule, readKwsparse, wispBackend,
} from 'unkernel/node';
import { NPM_ROUTE_HOST, REGISTRIES } from '../../worker/build-allowlist.js';

const here = dirname(fileURLToPath(import.meta.url));
const image = resolve(process.argv[2] ?? join(here, 'out/gwt-docker-2.erofs'));
const relay = (process.env.RELAY ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const origin = process.env.ORIGIN ?? 'http://localhost:4321';
const local = process.env.LOCAL === '1';

const routes = Object.fromEntries(Object.entries(REGISTRIES).map(([name, r]) => [r.route, `${relay}/oci/${name}`]));
routes[NPM_ROUTE_HOST] = `${relay}/pkg/npm`;
const net = fetchRoutes(wispBackend(`${relay.replace(/^http/, 'ws')}/api/wisp`, { headers: { Origin: origin } }), routes);
const template = await readKwsparse(bundledBoot(await loadKernelModule(bundledKernelUrl)).datadisk);
const scratch = new CowDisk(new SparseBase(template.size, template.map()));
const io = new MemoryFs();

const DRIVER = local ? '/mnt/io/gwt/run.sh' : '/usr/share/gwt/run.sh';
if (local) {
  io.mkdirp('gwt');
  for (const f of ['run.sh', 'common.sh']) io.writeFile(`gwt/${f}`, readFileSync(join(here, 'docker', f)));
}

// The images: a busybox web server (amd64, the page's default platform, so
// it runs under qemu-user), a scratch image with one file (no shell), and an
// arm64 busybox for the native case.
const IMAGES = {
  web: {
    platform: 'linux/amd64',
    dockerfile: [
      'FROM docker.io/library/busybox:1.36',
      'RUN mkdir -p /www && echo hi-from-the-image > /www/index.html && ln -s /proc/1/environ /www/env && head -c 6000000 /dev/zero > /www/big',
      'WORKDIR /www',
      'EXPOSE 8080',
      'CMD ["httpd", "-f", "-v", "-p", "8080", "-h", "/www"]',
    ].join('\n'),
    files: { 'ctx/.keep': '' },
  },
  scratch: {
    platform: 'linux/arm64',
    dockerfile: 'FROM scratch\nCOPY only.txt /only.txt\n',
    files: { 'ctx/only.txt': 'just a file\n' },
  },
  arm: {
    platform: 'linux/arm64',
    dockerfile: 'FROM docker.io/library/busybox:1.36\nCMD ["uname", "-m"]\n',
    files: { 'ctx/.keep': '' },
  },
};

const opts = (extra = {}) => ({ user: 'root', cwd: '/mnt/io', signal: AbortSignal.timeout(300_000), ...extra });
const run = (args, extra) => vm.exec('sh', [DRIVER, ...args], opts(extra));
const lastLine = (s, prefix) => s.split('\n').reverse().find((l) => l.startsWith(prefix));
const json = (s, prefix) => {
  const l = lastLine(s, prefix);
  return l ? JSON.parse(l.slice(prefix.length + 1)) : null;
};

console.log(`image ${image}${local ? ' (run.sh from the checkout)' : ''}\nrelay ${relay} (Origin ${origin})`);
const vm = await createKernel({ distro: image, memoryMiB: 2048, net, disks: [scratch], mounts: { '/mnt/io': io } });
let failed = 0;
let total = 0;
const check = async (name, fn) => {
  total++;
  const t = Date.now();
  let problem = null;
  try {
    problem = await fn();
  } catch (e) {
    problem = `threw ${e?.stack ?? e}`;
  }
  if (problem) failed++;
  console.log(`${problem ? 'FAIL' : 'PASS'}  ${name}  (${((Date.now() - t) / 1000).toFixed(0)} s)${problem ? `\n      ${String(problem).slice(-3000).replace(/\n/g, '\n      | ')}` : ''}`);
};
// A fresh response directory per request (the guest's cache keeps a
// directory removed on the host side).
let respN = 0;
const resp = () => `resp${++respN}`;
const expectExit = (r, code, what = '') => (r.exitCode === code ? null : `exit ${r.exitCode}, want ${code}${what}\n${r.stdout}${r.stderr}`);

// A pty session: its output so far, and a wait for some text in it.
async function pty(args) {
  const p = await vm.spawn('sh', [DRIVER, ...args], { user: 'root', cwd: '/mnt/io', cols: 120, rows: 30 });
  const s = { p, out: '' };
  (async () => {
    const reader = p.output.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      s.out += Buffer.from(value).toString();
    }
  })();
  s.waitFor = async (text, ms = 60_000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (s.out.includes(text)) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return false;
  };
  return s;
}

try {
  // --- build the images (build.sh, as the page does), each to its own dir.
  for (const [name, img] of Object.entries(IMAGES)) {
    io.mkdirp(name);
    io.writeFile(`${name}/Dockerfile`, `${img.dockerfile}\n`);
    for (const [f, data] of Object.entries(img.files)) io.writeFile(`${name}/${f}`, data);
    await check(`build ${name} (${img.platform})`, async () => {
      const r = await vm.exec('sh', ['/usr/share/gwt/build.sh', img.platform, `gwt-${name}:1`, 'Dockerfile', 'ctx', 'out'],
        opts({ cwd: `/mnt/io/${name}`, signal: AbortSignal.timeout(1_800_000) }));
      return expectExit(r, 0);
    });
  }

  await check('exec before load exits 5', async () => expectExit(await run(['exec', '--', 'true']), 5));

  await check('load prints GWT-RUN with the arch', async () => {
    const r = await run(['load', 'web/out/image.tar', 'gwt-web:1']);
    const res = json(r.stdout, 'GWT-RUN');
    if (r.exitCode !== 0 || !res) return `exit ${r.exitCode}\n${r.stdout}${r.stderr}`;
    return res.container === 'gwt-run' && res.arch === 'amd64' && res.os === 'linux' ? null : `GWT-RUN ${JSON.stringify(res)}`;
  });

  await check('exec -- echo ok', async () => {
    const r = await run(['exec', '--', 'echo', 'ok']);
    return expectExit(r, 0) ?? (r.stdout.includes('ok') ? null : `stdout ${JSON.stringify(r.stdout)}`);
  });
  await check('exec exit code passes through', async () => expectExit(await run(['exec', '--', 'sh', '-c', 'exit 3']), 3));
  await check('exec runs in the image WORKDIR, --workdir and --env apply', async () => {
    const a = await run(['exec', '--', 'pwd']);
    if (!a.stdout.includes('/www')) return `pwd ${JSON.stringify(a.stdout)}`;
    const b = await run(['exec', '--workdir', '/etc', '--env', 'GREETING=a b;c', '--', 'sh', '-c', 'echo "$PWD $GREETING"']);
    return expectExit(b, 0) ?? (b.stdout.includes('/etc a b;c') ? null : `stdout ${JSON.stringify(b.stdout)}`);
  });
  await check('exec with a bad --env is refused', async () => expectExit(await run(['exec', '--env', 'NOEQUALS', '--', 'true']), 2));

  // --- the server in a pty, and requests from inside the VM.
  const server = await pty(['serve']);
  await check('request GET gives 200 and the body', async () => {
    let res = null;
    let r;
    // httpd under qemu-user takes a moment to listen.
    let dir;
    for (let i = 0; i < 60 && res?.status !== 200; i++) {
      dir = resp();
      r = await run(['request', 'GET', 'http://localhost:8080/', dir, '--timeout', '10']);
      res = json(r.stdout, 'GWT-RESPONSE');
      if (res?.status !== 200) await new Promise((ok) => setTimeout(ok, 1000));
    }
    if (!res || res.status !== 200) return `last ${r.stdout}${r.stderr}\nserver: ${server.out}`;
    const body = Buffer.from(io.readFile(`${dir}/body`)).toString();
    const headers = Buffer.from(io.readFile(`${dir}/headers`)).toString();
    if (!body.includes('hi-from-the-image')) return `body ${JSON.stringify(body)}`;
    if (!/^HTTP\/1\.[01] 200/.test(headers)) return `headers ${JSON.stringify(headers)}`;
    return res.size === body.length && res.truncated === false && res.curl === 0 && typeof res.time === 'number' ? null : `GWT-RESPONSE ${JSON.stringify(res)}`;
  });
  await check('request POST with headers and a data file reaches the server', async () => {
    io.writeFile('req.body', '{"a":1}');
    const r = await run(['request', 'POST', 'http://127.0.0.1:8080/x?q=1', resp(), '--header', 'Content-Type: application/json', '--header', 'X-Check: yes', '--data-file', 'req.body', '--timeout', '30']);
    const res = json(r.stdout, 'GWT-RESPONSE');
    if (!res || !(res.status >= 100)) return `${r.stdout}${r.stderr}`;
    // busybox httpd has no POST handler for a plain file: it answers 501,
    // and -v logs each answer to the pty.
    if (res.status !== 501) return `GWT-RESPONSE ${JSON.stringify(res)}`;
    return (await server.waitFor('response:501', 10_000)) ? null : `server log lacks the request: ${server.out}`;
  });
  await check('the server log shows in the pty', async () => (server.out.includes('response:200') ? null : `pty ${JSON.stringify(server.out)}`));
  await check('a body over 5 MiB is cut and marked truncated', async () => {
    const dir = resp();
    const r = await run(['request', 'GET', 'http://localhost:8080/big', dir]);
    const res = json(r.stdout, 'GWT-RESPONSE');
    const size = io.stat(`${dir}/body`).size;
    return res?.status === 200 && res.truncated === true && res.curl === 0 && size === 5 * 1024 * 1024 ? null : `${JSON.stringify(res)} body ${size}\n${r.stderr}`;
  });
  await check('request to another host exits 7', async () => expectExit(await run(['request', 'GET', 'http://example.com/', 'resp']), 7));
  await check('request to https or a userinfo URL exits 7', async () => {
    const a = await run(['request', 'GET', 'https://localhost:8080/', 'resp']);
    const b = await run(['request', 'GET', 'http://localhost:8080@example.com/', 'resp']);
    return expectExit(a, 7) ?? expectExit(b, 7);
  });
  await check('request with a bad method or a header with a newline exits 2', async () => {
    const a = await run(['request', 'GET /x', 'http://localhost:8080/', 'resp']);
    const b = await run(['request', 'GET', 'http://localhost:8080/', 'resp', '--header', 'X: a\nY: b']);
    return expectExit(a, 2) ?? expectExit(b, 2);
  });
  await check('request to an unused port gives status 0, curl 7', async () => {
    const r = await run(['request', 'GET', 'http://localhost:8081/', resp()]);
    const res = json(r.stdout, 'GWT-RESPONSE');
    return res && res.status === 0 && res.curl === 7 ? null : `${r.exitCode} ${r.stdout}${r.stderr}`;
  });
  await check('a concurrent exec works while the server runs', async () => expectExit(await run(['exec', '--', 'true']), 0));

  // --- files.
  await check('ls / lists bin as a dir', async () => {
    const r = await run(['ls', '/']);
    const entries = r.stdout.split('\n').filter((l) => l.startsWith('GWT-LS ')).map((l) => JSON.parse(l.slice(7)));
    const bin = entries.find((e) => e.name === 'bin');
    return expectExit(r, 0) ?? (bin?.type === 'dir' && /^0[0-7]{3}$/.test(bin.mode) ? null : `entries ${JSON.stringify(entries)}`);
  });
  await check('ls /www shows the symlink with its target', async () => {
    const r = await run(['ls', '/www']);
    const entries = r.stdout.split('\n').filter((l) => l.startsWith('GWT-LS ')).map((l) => JSON.parse(l.slice(7)));
    const env = entries.find((e) => e.name === 'env');
    const index = entries.find((e) => e.name === 'index.html');
    return env?.type === 'link' && env.target === '/proc/1/environ' && index?.type === 'file' && index.size === 18 ? null : `entries ${JSON.stringify(entries)}`;
  });
  await check('ls /../.. is refused (6)', async () => expectExit(await run(['ls', '/../..']), 6));
  await check('get of a symlink out of the image is refused (6)', async () => expectExit(await run(['get', '/www/env', 'env.out']), 6));
  await check('get /www/index.html copies the file', async () => {
    const r = await run(['get', '/www/index.html', 'got/index.html']);
    return expectExit(r, 0) ?? (Buffer.from(io.readFile('got/index.html')).toString() === 'hi-from-the-image\n' ? null : 'content differs');
  });
  await check('get of a directory is refused', async () => {
    const r = await run(['get', '/www', 'x.out']);
    return r.exitCode !== 0 ? null : 'exit 0';
  });

  await check('inspect has ExposedPorts 8080/tcp', async () => {
    const r = await run(['inspect']);
    const res = json(r.stdout, 'GWT-INSPECT');
    const ports = res?.OCIv1?.config?.ExposedPorts ?? res?.Docker?.config?.ExposedPorts ?? {};
    return '8080/tcp' in ports ? null : `${r.stdout.slice(0, 2000)}${r.stderr}`;
  });

  // --- stop: the server's pty ends, a later exec exits 5.
  await check('stop prints GWT-STOPPED and ends the server', async () => {
    const r = await run(['stop']);
    if (!r.stdout.includes('GWT-STOPPED')) return `${r.exitCode} ${r.stdout}${r.stderr}`;
    const ended = await Promise.race([server.p.ended, new Promise((ok) => setTimeout(() => ok('timeout'), 20_000))]);
    if (ended === 'timeout') return 'the server pty did not end';
    const ps = await vm.exec('sh', ['-c', 'ps -o args | grep -c "[h]ttpd" || true'], opts());
    return ps.stdout.trim() === '0' ? null : `httpd still running: ${ps.stdout}`;
  });
  await check('exec after stop exits 5', async () => expectExit(await run(['exec', '--', 'true']), 5));

  // --- a terminal in the container.
  await check('shell in a pty runs commands', async () => {
    const r = await run(['load', 'arm/out/image.tar', 'gwt-arm:1']);
    if (r.exitCode !== 0) return `load ${r.stdout}${r.stderr}`;
    const sh = await pty(['shell']);
    await new Promise((ok) => setTimeout(ok, 2000));
    await sh.p.write(new TextEncoder().encode('echo SHELL-$((40+2))\n'));
    const ok = await sh.waitFor('SHELL-42', 30_000);
    await sh.p.close();
    return ok ? null : `pty ${JSON.stringify(sh.out)}`;
  });
  await check('arm64 default command prints aarch64', async () => {
    const r = await run(['exec', '--']);
    return expectExit(r, 0) ?? (r.stdout.includes('aarch64') ? null : `stdout ${JSON.stringify(r.stdout)}`);
  });
  await check('a second load replaces the container', async () => {
    const r = await run(['load', 'arm/out/image.tar', 'gwt-arm:1']);
    const c = await vm.exec('sh', ['-c', 'buildah --storage-driver overlay containers --noheading | wc -l'], opts());
    return expectExit(r, 0) ?? (c.stdout.trim() === '1' ? null : `containers: ${c.stdout}`);
  });

  await check('shell on an image with no shell', async () => {
    const r = await run(['load', 'scratch/out/image.tar', 'gwt-scratch:1']);
    if (r.exitCode !== 0) return `load ${r.stdout}${r.stderr}`;
    const s = await run(['shell']);
    return expectExit(s, 2) ?? (`${s.stdout}${s.stderr}`.includes('GWT-ERROR 2 no shell in the image') ? null : `${s.stdout}${s.stderr}`);
  });
  await check('exec with no default command', async () => {
    const s = await run(['exec', '--']);
    return expectExit(s, 2) ?? (`${s.stdout}${s.stderr}`.includes('GWT-ERROR 2 the image has no default command') ? null : `${s.stdout}${s.stderr}`);
  });
  await check('a build after a run removes the container (rebuild)', async () => {
    const r = await vm.exec('sh', ['/usr/share/gwt/build.sh', 'linux/arm64', 'gwt-scratch:1', 'Dockerfile', 'ctx', 'out'], opts({ cwd: '/mnt/io/scratch' }));
    if (r.exitCode !== 0) return `build ${r.stdout}${r.stderr}`;
    return expectExit(await run(['exec', '--', 'true']), 5);
  });
} finally {
  await vm.stop();
}

console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
