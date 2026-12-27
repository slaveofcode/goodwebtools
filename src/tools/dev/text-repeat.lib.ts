/** Repeat text, and blank Unicode characters. Pure. */

/** More than this freezes phones and no chat app accepts it. */
export const MAX_CHARS = 1_000_000;

const digits = (n: number) => { // total digits of 1..n
  let sum = 0;
  for (let from = 1, len = 1; from <= n; from *= 10, len++) sum += (Math.min(n, from * 10 - 1) - from + 1) * len;
  return sum;
};

const cleanCount = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

export function repeatLength(text: string, times: number, separator: string, numbered = false): number {
  const n = cleanCount(times);
  if (!text || !n) return 0;
  return n * text.length + (n - 1) * separator.length + (numbered ? digits(n) + 2 * n : 0);
}

/** null when the result would be longer than MAX_CHARS. */
export function repeatText(text: string, times: number, separator: string, numbered = false): string | null {
  const n = cleanCount(times);
  if (!text || !n) return '';
  if (repeatLength(text, n, separator, numbered) > MAX_CHARS) return null;
  return Array.from({ length: n }, (_, i) => (numbered ? `${i + 1}. ${text}` : text)).join(separator);
}

export interface Invisible { char: string; code: string; name: string; wide: boolean }

/** `wide`: takes up room like a space; the others have no width at all. */
export const INVISIBLE: Invisible[] = [
  { char: '\u3164', code: 'U+3164', name: 'Hangul Filler', wide: true },
  { char: '\u2800', code: 'U+2800', name: 'Braille Pattern Blank', wide: true },
  { char: '\u200B', code: 'U+200B', name: 'Zero Width Space', wide: false },
  { char: '\u200E', code: 'U+200E', name: 'Left-to-Right Mark', wide: false },
  { char: '\u2060', code: 'U+2060', name: 'Word Joiner', wide: false },
  { char: '\u00A0', code: 'U+00A0', name: 'No-Break Space', wide: true },
  { char: '\u2003', code: 'U+2003', name: 'Em Space', wide: true },
];

/** Code points that show nothing (ordinary spaces, line breaks and emoji variation selectors are left out). */
const HIDDEN: [number, number][] = [
  [0xa0, 0xa0], [0xad, 0xad], [0x34f, 0x34f], [0x61c, 0x61c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180e], [0x2000, 0x200f],
  [0x2028, 0x202f], [0x205f, 0x206f], [0x2800, 0x2800], [0x3000, 0x3000], [0x3164, 0x3164], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xe0000, 0xe0fff],
];

export function findInvisible(text: string): { code: string; count: number }[] {
  const seen = new Map<string, number>();
  for (const ch of text) {
    const n = ch.codePointAt(0)!;
    if (!HIDDEN.some(([from, to]) => n >= from && n <= to)) continue;
    const code = `U+${n.toString(16).toUpperCase().padStart(4, '0')}`;
    seen.set(code, (seen.get(code) ?? 0) + 1);
  }
  return [...seen].map(([code, count]) => ({ code, count }));
}
