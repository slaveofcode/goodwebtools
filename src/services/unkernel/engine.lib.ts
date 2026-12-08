/** Pure helpers for the unkernel engine (no browser APIs, unit-tested). */

/** Last `max` characters of stderr, prefixed with an ellipsis when truncated. */
export function stderrTail(s: string, max = 600): string {
  if (s.length <= max) return s;
  return '…' + s.slice(s.length - (max - 1));
}

const LIMIT_MB = { mobile: 150, desktop: 500 } as const;

/** Error message when `bytes` exceeds the device limit, else null. */
export function checkInputSize(bytes: number, mobile: boolean): string | null {
  const n = mobile ? LIMIT_MB.mobile : LIMIT_MB.desktop;
  if (bytes <= n * 1e6) return null;
  return `File is too large for the beta Linux engine on this device (limit ${n} MB).`;
}

/** Basename with every char outside [\w.-] replaced by `_` and leading `-` removed (never an option); the extension is kept. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const cleaned = base.replace(/[^\w.-]/g, '_').replace(/^-+/, '').replace(/^\.+$/, '');
  return cleaned || 'file';
}

/** safeName for each entry, made unique within the call via `-2`, `-3` before the extension. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const s = safeName(n);
    const count = (seen.get(s) ?? 0) + 1;
    seen.set(s, count);
    if (count === 1) return s;
    const dot = s.lastIndexOf('.');
    return dot > 0 ? `${s.slice(0, dot)}-${count}${s.slice(dot)}` : `${s}-${count}`;
  });
}

interface WalkFs {
  list(path: string): string[];
  stat(path: string): { type: string } | undefined;
}

/** Paths (relative, no leading slash) of the regular files under `dir`, sorted. Links are skipped. */
export function walkFiles(fs: WalkFs, dir = ''): string[] {
  const out: string[] = [];
  for (const name of fs.list('/' + dir)) {
    const rel = dir ? `${dir}/${name}` : name;
    const type = fs.stat('/' + rel)?.type;
    if (type === 'dir') out.push(...walkFiles(fs, rel));
    else if (type === 'file') out.push(rel);
  }
  return out.sort();
}
