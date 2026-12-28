/** Text ↔ UTF-8 bytes in binary, octal, decimal and hex, and the classic letter ciphers. Pure. */

export type Radix = 2 | 8 | 10 | 16;

const WIDTH: Record<Radix, number> = { 2: 8, 8: 3, 10: 1, 16: 2 };
const DIGITS: Record<Radix, RegExp> = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[\da-f]+$/i };

export function textToBytes(text: string, radix: Radix, separator = ' '): string {
  return Array.from(new TextEncoder().encode(text), b => b.toString(radix).padStart(WIDTH[radix], '0')).join(separator);
}

export type Decoded = { text: string } | { error: 'digit' | 'length' | 'range'; at: string } | { error: 'utf8' };

/** Accepts spaces, commas and 0x / 0b / 0o / \x prefixes; joined digits are cut into whole bytes (not for decimal). */
export function bytesToText(input: string, radix: Radix): Decoded {
  let s = input;
  if (radix === 16) s = s.replace(/\\x|0x|%/gi, ' ');
  if (radix === 2) s = s.replace(/\b0b/gi, ' ');
  if (radix === 8) s = s.replace(/\b0o/gi, ' ').replace(/\\/g, ' ');
  const bytes: number[] = [];
  const width = WIDTH[radix];
  for (const token of s.split(/[\s,;]+/).filter(Boolean)) {
    if (!DIGITS[radix].test(token)) return { error: 'digit', at: token };
    let parts = [token];
    if (radix !== 10 && token.length > width) {
      if (token.length % width) return { error: 'length', at: token };
      parts = token.match(new RegExp(`.{${width}}`, 'g'))!;
    }
    for (const p of parts) {
      const n = parseInt(p, radix);
      if (n > 255) return { error: 'range', at: p };
      bytes.push(n);
    }
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(bytes)) };
  } catch {
    return { error: 'utf8' };
  }
}

const mapLetters = (s: string, f: (index: number) => number) =>
  s.replace(/[a-z]/gi, ch => {
    const base = ch <= 'Z' ? 65 : 97;
    return String.fromCharCode(base + (((f(ch.charCodeAt(0) - base) % 26) + 26) % 26));
  });

export const caesar = (s: string, shift: number): string => mapLetters(s, i => i + shift);
export const atbash = (s: string): string => mapLetters(s, i => 25 - i);

/** null when the key has no letters. The key only moves on at letters. */
export function vigenere(s: string, key: string, decrypt = false): string | null {
  const k = Array.from(key.toUpperCase()).filter(c => c >= 'A' && c <= 'Z').map(c => c.charCodeAt(0) - 65);
  if (!k.length) return null;
  let n = 0;
  return mapLetters(s, i => i + (decrypt ? -1 : 1) * k[n++ % k.length]);
}

/** Every possible reading of a Caesar text, by the shift that was used to write it. */
export const caesarAll = (s: string): { shift: number; text: string }[] =>
  Array.from({ length: 25 }, (_, i) => ({ shift: i + 1, text: caesar(s, -(i + 1)) }));
