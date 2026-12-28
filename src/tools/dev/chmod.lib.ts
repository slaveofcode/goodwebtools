/** Unix file modes: octal, ls -l text and chmod clauses. Pure. */

const RWX = ['r', 'w', 'x'] as const;

export const toOctal = (mode: number): string => mode.toString(8).padStart(3, '0');

/** The nine letters of ls -l, with s/S and t/T for the special bits. */
export function toSymbolic(mode: number): string {
  const out = [...'rwxrwxrwx'].map((c, i) => (mode & (1 << (8 - i)) ? c : '-'));
  const special: [number, number, string][] = [[0o4000, 2, 's'], [0o2000, 5, 's'], [0o1000, 8, 't']];
  for (const [bit, i, c] of special) if (mode & bit) out[i] = out[i] === 'x' ? c : c.toUpperCase();
  return out.join('');
}

/** For example u=rwx,go=rx. Groups with the same rights are written together. */
export function toClauses(mode: number): string {
  const rights = (['u', 'g', 'o'] as const).map((who, i) => ({ who: who as string, r: RWX.filter((_, j) => mode & (1 << (8 - i * 3 - j))).join('') }));
  const groups: { who: string; r: string }[] = [];
  for (const x of rights) { const same = groups.find(g => g.r === x.r); if (same) same.who += x.who; else groups.push({ ...x }); }
  const extra = [...(mode & 0o4000 ? ['u+s'] : []), ...(mode & 0o2000 ? ['g+s'] : []), ...(mode & 0o1000 ? ['+t'] : [])];
  return [...groups.map(g => `${g.who === 'ugo' ? 'a' : g.who}=${g.r}`), ...(extra.length ? extra : [])].join(',');
}

const SHIFT = { u: 6, g: 3, o: 0 } as const;

function applyClauses(text: string, from: number): number | null {
  let mode = from;
  for (const clause of text.split(',')) {
    const m = /^([ugoa]*)((?:[-+=](?:[rwxXst]*|[ugo]))+)$/.exec(clause);
    if (!m) return null;
    const who = (m[1] === '' || m[1].includes('a') ? ['u', 'g', 'o'] : [...new Set(m[1])]) as (keyof typeof SHIFT)[];
    for (const [, op, what] of m[2].matchAll(/([-+=])([ugo]|[rwxXst]*)/g)) {
      let bits = 0, clear = 0;
      const copied = /^[ugo]$/.test(what) ? (mode >> SHIFT[what as keyof typeof SHIFT]) & 7 : null;
      for (const w of who) {
        const r = copied ?? (what.includes('r') ? 4 : 0) + (what.includes('w') ? 2 : 0) + (what.includes('x') || (what.includes('X') && mode & 0o111) ? 1 : 0);
        bits |= r << SHIFT[w];
        clear |= 7 << SHIFT[w];
        if (w !== 'o') { const special = w === 'u' ? 0o4000 : 0o2000; clear |= special; if (what.includes('s')) bits |= special; }
      }
      if (who.length === 3 || who.includes('o')) { clear |= 0o1000; if (what.includes('t')) bits |= 0o1000; }
      // Without u, g, o or a, chmod leaves out what the umask forbids; 022 is the usual one.
      if (m[1] === '') bits &= ~0o022;
      mode = op === '+' ? mode | bits : op === '-' ? mode & ~bits : (mode & ~clear) | bits;
    }
  }
  return mode;
}

/**
 * A mode typed in any notation: 755, -rwxr-xr-x, u=rwx,go=rx or a whole chmod
 * command. Clauses such as g+w change `from`. Null when it is none of these.
 */
export function parseMode(input: string, from: number): number | null {
  let text = input.trim();
  const command = /^(?:sudo\s+)?chmod\s+(?:-{1,2}[A-Za-z]+\s+)*(\S+)/.exec(text);
  if (command) text = command[1];
  if (/^(0o)?[0-7]{1,5}$/i.test(text)) {
    const n = parseInt(text.replace(/^0o/i, ''), 8);
    return n <= 0o7777 ? n : null;
  }
  const ls = /^[-dlbcps]?([-r][-w][-xsS][-r][-w][-xsS][-r][-w][-xtT])[.+@]?$/.exec(text)?.[1];
  if (ls) {
    let mode = 0;
    [...ls].forEach((c, i) => { if (c !== '-' && c !== 'S' && c !== 'T') mode |= 1 << (8 - i); });
    if (/s/i.test(ls[2])) mode |= 0o4000;
    if (/s/i.test(ls[5])) mode |= 0o2000;
    if (/t/i.test(ls[8])) mode |= 0o1000;
    return mode;
  }
  return text ? applyClauses(text, from) : null;
}

/** Rights of new files and folders under a umask. Programs create files without x. */
export const umaskResult = (umask: number) => ({ file: 0o666 & ~umask, dir: 0o777 & ~umask });

export type Risk = 'world-write' | 'setuid' | 'dir-no-x' | 'owner-less';

export function risks(mode: number, kind: 'file' | 'dir'): Risk[] {
  const out: Risk[] = [];
  if (mode & 0o002 && !(kind === 'dir' && mode & 0o1000)) out.push('world-write');
  if (kind === 'file' && mode & 0o6000) out.push('setuid');
  if (kind === 'dir' && [6, 3, 0].some(s => ((mode >> s) & 4) && !((mode >> s) & 1))) out.push('dir-no-x');
  const owner = (mode >> 6) & 7;
  if (((mode >> 3) & 7 & ~owner) || (mode & 7 & ~owner)) out.push('owner-less');
  return out;
}
