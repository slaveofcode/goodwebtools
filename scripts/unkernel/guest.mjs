// Build steps that need an aarch64 Linux, run on the unkernel kernel itself.
//   node guest.mjs extract IMAGE OUT.tar
//     The file tree of an erofs distro image as a tar stream: the released
//     images are zstd-compressed, which Ubuntu's erofs-utils (1.7) cannot read.
//   node guest.mjs compile IMAGE DIR PREFIX
//     Byte-compiles the Python files in DIR (a host directory, written in
//     place) with IMAGE's python3, so the .pyc files match its version;
//     PREFIX is where DIR's files will be in the image (for tracebacks).
// Node >= 24.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createKernel, nodeFs } from 'unkernel/node';

const [what, image, arg, prefix] = process.argv.slice(2);
if (!['extract', 'compile'].includes(what) || !image || !arg || (what === 'compile' && !prefix)) {
  console.error('usage: node guest.mjs extract IMAGE OUT.tar | compile IMAGE DIR PREFIX');
  process.exit(2);
}

const vm = await createKernel({ distro: resolve(image) });
const run = async (cmd, args, opts = {}) => {
  const r = await vm.exec(cmd, args, { user: 'root', signal: AbortSignal.timeout(1_800_000), ...opts });
  if (r.exitCode !== 0) throw new Error(`${cmd} exited ${r.exitCode}: ${Buffer.from(r.stderr).toString()}`);
  return r;
};
try {
  if (what === 'extract') {
    // The base mounts the distro image read-only here, under its overlay.
    const r = await run('/bin/tar', ['-C', '/run/kw-lower/kw/distro', '-cf', '-', '.'], {
      encoding: 'buffer',
      maxBuffer: 512 * 1024 * 1024,
    });
    writeFileSync(arg, r.stdout);
    console.log(`${arg}: ${r.stdout.length} bytes`);
  } else {
    await vm.mount('/mnt/src', nodeFs(resolve(arg)));
    // unchecked-hash: the .pyc files do not depend on the sources' mtimes.
    await run('python3', ['-m', 'compileall', '-q', '-j', '0', '--invalidation-mode', 'unchecked-hash', '-s', '/mnt/src', '-p', prefix, '/mnt/src']);
    console.log(`${arg}: compiled`);
  }
} finally {
  await vm.stop();
}
