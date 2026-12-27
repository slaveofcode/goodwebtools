/**
 * Exact fractions on BigInt, shared by the fraction, matrix and equation tools.
 * A Rat is always in lowest terms with a positive denominator. Pure.
 */
import type { Lang } from '@/i18n/config';

export interface Rat { n: bigint; d: bigint }

/** Longest number accepted from a text box, so a pasted novel cannot freeze the page. */
export const MAX_DIGITS = 60;

export const absBig = (a: bigint) => (a < 0n ? -a : a);
export function gcdBig(a: bigint, b: bigint): bigint {
  let x = absBig(a), y = absBig(b);
  while (y) [x, y] = [y, x % y];
  return x;
}
export const lcmBig = (a: bigint, b: bigint) => (a && b ? absBig(a / gcdBig(a, b) * b) : 0n);

export function rat(n: bigint, d: bigint = 1n): Rat {
  if (d === 0n) throw new RangeError('division by zero');
  const g = gcdBig(n, d) * (d < 0n ? -1n : 1n);
  return { n: n / g, d: d / g };
}
export const ZERO: Rat = { n: 0n, d: 1n };
export const ONE: Rat = { n: 1n, d: 1n };
export const int = (n: number | bigint): Rat => ({ n: BigInt(n), d: 1n });
export const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rat, b: Rat) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
export const div = (a: Rat, b: Rat) => rat(a.n * b.d, a.d * b.n);
export const neg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export const isZero = (a: Rat) => a.n === 0n;
export const isOne = (a: Rat) => a.n === 1n && a.d === 1n;
export function cmp(a: Rat, b: Rat): -1 | 0 | 1 {
  const v = a.n * b.d - b.n * a.d;
  return v > 0n ? 1 : v < 0n ? -1 : 0;
}

/** "3/4", or "5" for a whole number. */
export const ratText = (a: Rat) => (a.d === 1n ? String(a.n) : `${a.n}/${a.d}`);
/** "1 1/2" for an improper fraction. */
export function mixedText(a: Rat): string {
  const n = absBig(a.n), whole = n / a.d, rest = n % a.d, sign = a.n < 0n ? '-' : '';
  return whole && rest ? `${sign}${whole} ${rest}/${a.d}` : ratText(a);
}

/** Nearest double, also when both parts are far beyond the double range. */
export function toNumber(a: Rat): number {
  if (!a.n) return 0;
  const n = absBig(a.n), shift = a.d.toString(2).length - n.toString(2).length + 64;
  const q = shift >= 0 ? (n << BigInt(shift)) / a.d : n / (a.d << BigInt(-shift));
  // Two steps, because 2^-shift alone can be outside the double range.
  const half = Math.trunc(shift / 2);
  return Number(q) * 2 ** -half * 2 ** -(shift - half) * (a.n < 0n ? -1 : 1);
}

export interface DecimalText { text: string; kind: 'exact' | 'repeating' | 'cut' }

/** Long division. The repeating part goes in brackets: 1/6 = 0.1(6). */
export function toDecimal(a: Rat, lang: Lang, maxDigits = 120): DecimalText {
  const sign = a.n < 0n ? '-' : '', n = absBig(a.n), whole = `${sign}${n / a.d}`;
  let r = n % a.d;
  if (!r) return { text: whole, kind: 'exact' };
  const mark = lang === 'id' ? ',' : '.', seen = new Map<bigint, number>();
  let digits = '';
  while (r && !seen.has(r)) {
    if (digits.length >= maxDigits) return { text: `${whole}${mark}${digits}…`, kind: 'cut' };
    seen.set(r, digits.length);
    r *= 10n;
    digits += r / a.d;
    r %= a.d;
  }
  if (!r) return { text: `${whole}${mark}${digits}`, kind: 'exact' };
  const at = seen.get(r)!;
  return { text: `${whole}${mark}${digits.slice(0, at)}(${digits.slice(at)})`, kind: 'repeating' };
}

const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

/** An unsigned decimal, optionally with a repeating part in brackets, in either language's notation. */
function parsePlain(s: string, lang: Lang): Rat | null {
  const m = /^([\d.,]*)(?:\((\d+)\))?$/.exec(s);
  if (!m || !/\d/.test(s)) return null;
  const body = m[1], rep = m[2];
  const dots = body.split('.').length - 1, commas = body.split(',').length - 1;
  let mark = '';
  if (dots && commas) mark = body.lastIndexOf('.') > body.lastIndexOf(',') ? '.' : ',';
  else if (dots + commas === 1) {
    const used = dots ? '.' : ',';
    const grouped = !rep && /^[1-9]\d{0,2}[.,]\d{3}$/.test(body) && used === (lang === 'id' ? '.' : ',');
    if (!grouped) mark = used;
  }
  const at = mark ? body.lastIndexOf(mark) : body.length;
  const head = body.slice(0, at), tail = body.slice(at + 1);
  if (rep && !mark) return null;
  if (/[.,]/.test(head) && !/^\d{1,3}(\.\d{3})+$|^\d{1,3}(,\d{3})+$/.test(head)) return null;
  const whole = head.replace(/\D/g, '') || '0';
  const base = rat(BigInt(whole + tail), 10n ** BigInt(tail.length));
  if (!rep) return base;
  return add(base, rat(BigInt(rep), (10n ** BigInt(rep.length) - 1n) * 10n ** BigInt(tail.length)));
}

/** Read "3/4", "1 1/2", "0,75", "0.1(6)" or "1½". Null when it is not a number. */
export function parseRat(input: string, lang: Lang): Rat | null {
  let s = String(input ?? '').trim().replace(/[−–]/g, '-').replace(/[½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞]/g, c => ` ${VULGAR[c]}`).replace(/\s*\/\s*/g, '/').trim();
  if (s.replace(/\D/g, '').length > MAX_DIGITS) return null;
  const minus = /^-\s*/.test(s);
  s = s.replace(/^[-+]\s*/, '');
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(s);
  let v: Rat | null;
  if (mixed) v = BigInt(mixed[3]) ? add(int(BigInt(mixed[1])), rat(BigInt(mixed[2]), BigInt(mixed[3]))) : null;
  else {
    const parts = s.split('/');
    if (parts.length > 2) return null;
    const a = parsePlain(parts[0], lang), b = parts.length === 2 ? parsePlain(parts[1], lang) : ONE;
    v = a && b && b.n ? div(a, b) : null;
  }
  return v && minus ? neg(v) : v;
}
