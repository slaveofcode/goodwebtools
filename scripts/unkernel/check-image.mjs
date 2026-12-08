// Boots gwt-1.erofs on the real unkernel kernel (no network) and runs every
// program the tools use against the fixtures, the way the browser does it: a
// MemoryFs at /mnt/io as the working directory, as the image's user.
// Each group runs in a fresh kernel; the image bytes it read (boot included)
// become firstUseMB for its tools in gwt-1.json.
//   node check-image.mjs [IMAGE] [JSON]   (Node >= 24; default out/gwt-1.erofs, out/gwt-1.json)
// unkernel comes from scripts/unkernel/node_modules, which build-image.sh installs.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryFs, createKernel } from 'unkernel/node';

const here = dirname(fileURLToPath(import.meta.url));
const image = resolve(process.argv[2] ?? join(here, 'out/gwt-1.erofs'));
const jsonPath = resolve(process.argv[3] ?? image.replace(/\.erofs$/, '.json'));
const fixtures = join(here, 'fixtures');
const MB = 1024 * 1024;

const nonEmpty = (...files) => (io) => {
  for (const f of files) {
    const st = io.stat(f);
    if (!st || !(st.size > 0)) return `${f} missing or empty`;
  }
  return null;
};
const stdoutIs = (want) => (_io, r) => (r.stdout.trim() === want ? null : `stdout ${JSON.stringify(r.stdout.trim())}, want ${JSON.stringify(want)}`);
const outputHas = (want) => (_io, r) => (`${r.stdout}${r.stderr}`.includes(want) ? null : `output lacks ${JSON.stringify(want)}`);
const all = (...fns) => (io, r) => fns.map((f) => f(io, r)).find(Boolean) ?? null;

// tools: the GoodWebTools tool ids that need the group's programs.
const groups = [
  {
    tools: ['linux-terminal'],
    checks: [{ cmd: 'sh', args: ['-c', 'uname -m && ls /'], ok: outputHas('aarch64') }],
  },
  {
    tools: ['document-convert'],
    inputs: ['a.md'],
    checks: [{ cmd: 'pandoc', args: ['a.md', '-o', 'a.docx'], ok: nonEmpty('a.docx') }],
  },
  {
    tools: ['pdf-to-pdfa', 'pdf-compress'],
    inputs: ['a.pdf'],
    checks: [
      {
        cmd: 'gs',
        args: ['-dPDFA=2', '-dBATCH', '-dNOPAUSE', '-sDEVICE=pdfwrite', '-sColorConversionStrategy=RGB', '-dPDFACompatibilityPolicy=1', '-sOutputFile=o.pdf', 'a.pdf'],
        ok: nonEmpty('o.pdf'),
      },
    ],
  },
  {
    tools: ['raw-to-image', 'image-convert'],
    inputs: ['a.dng'],
    checks: [
      { cmd: 'dcraw_emu', args: ['-T', 'a.dng'], ok: nonEmpty('a.dng.tiff') },
      // Task 8's form: 8-bit PPM named <in>.ppm, camera white balance.
      { cmd: 'dcraw_emu', args: ['-w', 'a.dng'], ok: nonEmpty('a.dng.ppm') },
    ],
  },
  {
    tools: ['zip'],
    inputs: ['a.md'],
    checks: [{ cmd: '7zz', args: ['a', 'o.7z', 'a.md'], ok: nonEmpty('o.7z') }],
  },
  {
    tools: ['archive-extract'],
    inputs: ['a.7z'],
    checks: [
      { cmd: '7zz', args: ['x', 'a.7z'], ok: nonEmpty('inner.md') },
      // Task 13's form: -y, an output directory, and -p so it never prompts.
      { cmd: '7zz', args: ['x', '-y', '-oout', 'a.7z', '-p'], ok: nonEmpty('out/inner.md') },
    ],
  },
  {
    tools: ['code-scratchpad'],
    checks: [{ cmd: 'python3', args: ['-c', 'print(1+1)'], ok: stdoutIs('2') }],
  },
  {
    tools: ['font-convert'],
    inputs: ['a.ttf'],
    checks: [
      { cmd: 'fonttools', args: ['ttLib.woff2', 'compress', 'a.ttf'], ok: nonEmpty('a.woff2') },
      { cmd: 'python3', args: ['/usr/share/gwt/font.py', 'a.ttf', 'b.woff2', 'woff2'], ok: nonEmpty('b.woff2') },
      { cmd: 'python3', args: ['/usr/share/gwt/font.py', 'a.ttf', 'b.woff', 'woff'], ok: nonEmpty('b.woff') },
      { cmd: 'python3', args: ['/usr/share/gwt/font.py', 'b.woff2', 'b.ttf', 'ttf'], ok: nonEmpty('b.ttf') },
    ],
  },
  {
    tools: ['gpg-tool'],
    checks: [{ cmd: 'gpg', args: ['--version'], ok: outputHas('gpg (GnuPG)') }],
  },
  {
    tools: ['openssl-tool'],
    checks: [
      {
        cmd: 'openssl',
        args: ['req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-subj', '/CN=test', '-keyout', 'k.pem', '-out', 'r.csr'],
        ok: nonEmpty('k.pem', 'r.csr'),
      },
    ],
  },
  {
    tools: ['ssh-keygen'],
    checks: [{ cmd: 'ssh-keygen', args: ['-t', 'ed25519', '-N', '', '-f', 'id'], ok: nonEmpty('id', 'id.pub') }],
  },
  {
    tools: ['esp-flasher'],
    checks: [{ cmd: 'esptool', args: ['version'], ok: outputHas('5.7.0') }],
  },
  {
    tools: ['arduino-uploader'],
    checks: [{ cmd: 'avrdude', args: ['-?'], exit: [0, 1], ok: outputHas('avrdude') }],
  },
  {
    tools: ['adb-fastboot'],
    checks: [
      { cmd: 'adb', args: ['version'], ok: outputHas('Android Debug Bridge') },
      { cmd: 'fastboot', args: ['--version'], ok: outputHas('fastboot version') },
    ],
  },
];

const quote = (a) => (/^[\w./:=,@+-]+$/.test(a) ? a : `'${a.replaceAll("'", "'\\''")}'`);
const results = [];
const firstUseMB = {};
let failed = 0;

console.log(`image ${image}`);
for (const group of groups) {
  const tree = Object.fromEntries((group.inputs ?? []).map((f) => [f, readFileSync(join(fixtures, f))]));
  const io = new MemoryFs(tree);
  const t0 = Date.now();
  const vm = await createKernel({ distro: image, mounts: { '/mnt/io': io } });
  try {
    for (const c of group.checks) {
      const line = `${c.cmd} ${c.args.map(quote).join(' ')}`;
      const t = Date.now();
      let r;
      let problem;
      try {
        r = await vm.exec(c.cmd, c.args, { cwd: '/mnt/io', signal: AbortSignal.timeout(600_000) });
        const okExit = c.exit ?? [0];
        problem = okExit.includes(r.exitCode) ? c.ok(io, r) : `exit ${r.exitCode}${r.signal ? ` (${r.signal})` : ''}`;
      } catch (e) {
        problem = `threw ${e?.message ?? e}`;
      }
      const ms = Date.now() - t;
      if (problem) failed++;
      results.push({ tools: group.tools, cmd: line, exit: r?.exitCode, ms, ok: !problem, problem });
      console.log(`${problem ? 'FAIL' : 'PASS'}  ${line}  (exit ${r?.exitCode}, ${ms} ms)${problem ? `\n      ${problem}` : ''}`);
      if (problem && r) console.log(`      stdout: ${r.stdout.slice(-600)}\n      stderr: ${r.stderr.slice(-600)}`);
    }
  } finally {
    const read = vm.stats().block.bytesRead;
    await vm.stop();
    const mb = Math.ceil((read / MB) * 10) / 10;
    for (const tool of group.tools) firstUseMB[tool] = mb;
    console.log(`      [${group.tools.join(', ')}] read ${(read / MB).toFixed(2)} MB of the image, ${Date.now() - t0} ms with the boot`);
  }
}

const bytes = readFileSync(image);
const size = bytes.length;
const sha256 = createHash('sha256').update(bytes).digest('hex');
const prev = existsSync(jsonPath) ? JSON.parse(readFileSync(jsonPath, 'utf8')) : {};
if ((prev.sha256 && prev.sha256 !== sha256) || (prev.size && prev.size !== size)) {
  console.error(`${jsonPath} describes another image (${prev.size} bytes, ${prev.sha256})`);
  process.exit(1);
}
writeFileSync(jsonPath, `${JSON.stringify({ size, sha256, firstUseMB }, null, 2)}\n`);
console.log(`\n${results.length - failed}/${results.length} passed; ${size} bytes (${(size / MB).toFixed(1)} MiB), sha256 ${sha256}`);
console.log(`${jsonPath}:\n${JSON.stringify({ size, sha256, firstUseMB }, null, 2)}`);
process.exit(failed ? 1 : 0);
