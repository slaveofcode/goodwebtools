/** Argument builders for the 7zz (7-Zip) program in the Linux engine. Pure, unit-tested. */

/** Extract into `out/` (relative to the run's working directory). `-p` is always passed so 7zz never prompts. */
export function sevenExtractArgs(archive: string, password?: string): string[] {
  return ['x', '-y', '-oout', archive, password ? '-p' + password : '-p'];
}

/** Create a .7z; a password also encrypts the file names (`-mhe=on`). */
export function sevenCreateArgs(out: string, files: string[], opts: { password?: string; level: 1 | 5 | 9 }): string[] {
  const args = ['a', '-t7z', `-mx=${opts.level}`];
  if (opts.password) args.push('-p' + opts.password, '-mhe=on');
  return [...args, out, ...files];
}

/** True when 7zz's stderr says the archive is encrypted and needs (another) password. */
export function needsPassword(stderr: string): boolean {
  return /Wrong password|Can not open encrypted/.test(stderr);
}
