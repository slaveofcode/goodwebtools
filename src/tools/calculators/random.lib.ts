/**
 * Fair random numbers, dice and coins from the browser's cryptographic random
 * source. Integers in a range use rejection sampling, so every value is exactly
 * as likely as any other (no modulo bias). Pure apart from the default source.
 */

/** A source of uniformly distributed unsigned 32-bit integers. */
export type Rng = () => number;

const TWO_32 = 2 ** 32;

export const cryptoUint32: Rng = () => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
};

/** A uniform integer in [min, max] (inclusive). The range may span at most 2^32 values. */
export function randomInt(min: number, max: number, rng: Rng = cryptoUint32): number {
  const range = max - min + 1;
  if (range <= 1) return min;
  // Throw away draws from the top slice that would make the low values more likely.
  const limit = Math.floor(TWO_32 / range) * range;
  let u = rng();
  while (u >= limit) u = rng();
  return min + (u % range);
}

export const MAX_COUNT = 10_000;
export type RandomError = 'notWhole' | 'count' | 'notEnough' | 'range';
export interface RandomOptions { min: number; max: number; count: number; unique: boolean; sort: boolean }

export function randomNumbers(o: RandomOptions, rng: Rng = cryptoUint32):
  { ok: true; numbers: number[] } | { ok: false; error: RandomError } {
  if (![o.min, o.max, o.count].every(Number.isSafeInteger)) return { ok: false, error: 'notWhole' };
  if (o.count < 1 || o.count > MAX_COUNT) return { ok: false, error: 'count' };
  const lo = Math.min(o.min, o.max);
  const hi = Math.max(o.min, o.max);
  const range = hi - lo + 1;
  if (range > TWO_32) return { ok: false, error: 'range' };
  if (o.unique && o.count > range) return { ok: false, error: 'notEnough' };

  let numbers: number[];
  if (!o.unique) {
    numbers = Array.from({ length: o.count }, () => randomInt(lo, hi, rng));
  } else if (range <= 4 * o.count) {
    // Dense: partial Fisher–Yates shuffle of the whole range.
    const pool = Array.from({ length: range }, (_, i) => lo + i);
    for (let i = 0; i < o.count; i++) {
      const j = randomInt(i, range - 1, rng);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    numbers = pool.slice(0, o.count);
  } else {
    const seen = new Set<number>();
    numbers = [];
    while (numbers.length < o.count) {
      const n = randomInt(lo, hi, rng);
      if (!seen.has(n)) { seen.add(n); numbers.push(n); }
    }
  }
  if (o.sort) numbers.sort((a, b) => a - b);
  return { ok: true, numbers };
}

export const DICE_SIDES = [4, 6, 8, 10, 12, 20] as const;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));

export function rollDice(count: number, sides: number, rng: Rng = cryptoUint32): { rolls: number[]; total: number } {
  const rolls = Array.from({ length: clamp(count, 1, 10) }, () => randomInt(1, sides, rng));
  return { rolls, total: rolls.reduce((a, b) => a + b, 0) };
}

export type Coin = 'H' | 'T';
export function flipCoins(count: number, rng: Rng = cryptoUint32): { flips: Coin[]; heads: number; tails: number } {
  const flips = Array.from({ length: clamp(count, 1, 100) }, (): Coin => (randomInt(0, 1, rng) === 0 ? 'H' : 'T'));
  const heads = flips.filter(f => f === 'H').length;
  return { flips, heads, tails: flips.length - heads };
}
