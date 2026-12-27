/**
 * GCD, LCM, prime factors and prime checks for whole numbers up to 20 digits, with
 * the material for the school methods: division table, factor tree, Euclid. Pure.
 */
import type { Lang } from '@/i18n/config';
import { gcdBig, lcmBig } from './rational.lib';

export const MAX_INT_DIGITS = 20;
export const MAX_NUMBERS = 12;
/** [prime, exponent] */
export type Factor = [bigint, number];

export function parseIntegers(text: string, lang: Lang): { values: bigint[]; bad: string[] } {
  const values: bigint[] = [], bad: string[] = [];
  for (const raw of text.replace(/[−–]/g, '-').replace(/\b(dan|and)\b/gi, ' ').split(/[\s;,&]+/).filter(Boolean)) {
    const t = lang === 'id' && /^\d{1,3}(\.\d{3})+$/.test(raw) ? raw.replace(/\./g, '') : raw;
    if (/^[1-9]\d*$/.test(t) && t.length <= MAX_INT_DIGITS) values.push(BigInt(t));
    else bad.push(raw);
  }
  return { values, bad };
}

function powMod(b: bigint, e: bigint, m: bigint): bigint {
  let r = 1n, x = b % m;
  for (let k = e; k; k >>= 1n) { if (k & 1n) r = (r * x) % m; x = (x * x) % m; }
  return r;
}

const SMALL = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n, 41n];
/** Miller–Rabin. With the primes up to 41 as bases the answer is certain below 3.3 × 10^24. */
export function isPrime(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) if (n % p === 0n) return n === p;
  let d = n - 1n, s = 0;
  while (!(d & 1n)) { d >>= 1n; s++; }
  return SMALL.every(a => {
    let x = powMod(a, d, n);
    if (x === 1n || x === n - 1n) return true;
    for (let i = 1; i < s; i++) { x = (x * x) % n; if (x === n - 1n) return true; }
    return false;
  });
}

/** Pollard's rho: some factor of a composite n. The constant changes until one works. */
function findFactor(n: bigint): bigint {
  for (let c = 1n; ; c++) {
    let x = 2n, y = 2n, d = 1n;
    const step = (v: bigint) => (v * v + c) % n;
    while (d === 1n) {
      // Multiply differences together so the costly gcd runs once per batch.
      let q = 1n;
      const x0 = x, y0 = y;
      for (let i = 0; i < 64; i++) { x = step(x); y = step(step(y)); q = (q * (x - y)) % n; }
      d = gcdBig(q, n);
      if (d === n) {
        x = x0; y = y0; d = 1n;
        while (d === 1n) { x = step(x); y = step(step(y)); d = gcdBig(x - y, n); }
      }
    }
    if (d !== n) return d;
  }
}

export function factorize(n: bigint): Factor[] {
  const map = new Map<bigint, number>();
  const put = (p: bigint) => map.set(p, (map.get(p) ?? 0) + 1);
  let m = n;
  for (let p = 2n; p < 1000n && p * p <= m; p += p === 2n ? 1n : 2n) while (m % p === 0n) { put(p); m /= p; }
  const stack = m > 1n ? [m] : [];
  while (stack.length) {
    const v = stack.pop()!;
    if (isPrime(v)) { put(v); continue; }
    const d = findFactor(v);
    stack.push(d, v / d);
  }
  return [...map].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export const powersText = (f: Factor[]) => f.map(([p, e]) => (e > 1 ? `${p}^${e}` : String(p))).join(' × ') || '1';
export const divisorCount = (f: Factor[]) => f.reduce((a, [, e]) => a * (e + 1), 1);
export function divisors(f: Factor[]): bigint[] {
  let out = [1n];
  for (const [p, e] of f) out = out.flatMap(d => Array.from({ length: e + 1 }, (_, i) => d * p ** BigInt(i)));
  return out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

export const gcdAll = (v: bigint[]) => v.reduce((a, b) => gcdBig(a, b), 0n);
export const lcmAll = (v: bigint[]) => v.reduce((a, b) => lcmBig(a, b), 1n);

/** "1071 = 2 × 462 + 147" and so on, until the remainder is 0. */
export function euclid(a: bigint, b: bigint): string[] {
  let [x, y] = a >= b ? [a, b] : [b, a];
  const out: string[] = [];
  while (y) { out.push(`${x} = ${x / y} × ${y} + ${x % y}`); [x, y] = [y, x % y]; }
  return out;
}

/** For every prime, the smallest (GCD) or largest (LCM) exponent found in the numbers. */
function combine(factors: Factor[][], how: (...n: number[]) => number): Factor[] {
  const primes = [...new Set(factors.flatMap(f => f.map(p => p[0])))].sort((a, b) => (a < b ? -1 : 1));
  return primes.map((p): Factor => [p, how(...factors.map(f => f.find(x => x[0] === p)?.[1] ?? 0))]).filter(x => x[1] > 0);
}

export interface LadderRow { prime: bigint; shared: boolean; row: bigint[] }
const flat = (f: Factor[]) => f.flatMap(([p, e]) => Array<bigint>(e).fill(p));

/** Divide all numbers by primes until only 1 is left. Shared primes multiply to the GCD, all primes to the LCM. */
export function ladder(values: bigint[], factors = values.map(factorize)): LadderRow[] {
  let row = [...values];
  // The primes come from the numbers themselves; the LCM can be far too large to factorise.
  return flat(combine(factors, Math.max)).map(prime => {
    const shared = row.every(v => v % prime === 0n);
    row = row.map(v => (v % prime === 0n ? v / prime : v));
    return { prime, shared, row };
  });
}

export interface Tree { value: bigint; left?: bigint; right?: Tree }
export function factorTree(n: bigint, factors = factorize(n)): Tree {
  const primes = flat(factors);
  const build = (v: bigint, i: number): Tree => (i >= primes.length - 1 ? { value: v } : { value: v, left: primes[i], right: build(v / primes[i], i + 1) });
  return build(n, 0);
}

/** Everything the page shows for a list of numbers. */
export function analyse(values: bigint[]) {
  const factors = values.map(factorize);
  return { factors, gcd: gcdAll(values), lcm: lcmAll(values), gcdText: powersText(combine(factors, Math.min)), lcmText: powersText(combine(factors, Math.max)) };
}
