import { describe, it, expect } from 'vitest';
import { randomInt, randomNumbers, rollDice, flipCoins, cryptoUint32, DICE_SIDES, type Rng } from './random.lib';

/** A fake source that replays the given 32-bit values. */
const seq = (...vals: number[]): Rng => { let i = 0; return () => vals[i++ % vals.length]; };

describe('randomInt', () => {
  it('stays inside [min, max] and hits both ends', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 5000; i++) {
      const n = randomInt(-3, 3);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(3);
      seen.add(n);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  });

  it('rejects draws from the uneven top of the 32-bit range (no modulo bias)', () => {
    // Range 6: the largest multiple of 6 below 2^32 is 4294967292, so 4294967292..4294967295 are thrown away.
    const rng = seq(4294967295, 4294967292, 7);
    expect(randomInt(1, 6, rng)).toBe(1 + (7 % 6));
  });

  it('min === max returns that number', () => {
    expect(randomInt(5, 5)).toBe(5);
  });

  it('is roughly uniform (a d6 rolled 60,000 times)', () => {
    const counts = Array(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[randomInt(1, 6) - 1]++;
    // Expected 10,000 each; chi-square with 5 d.f. — 20.5 is the p = 0.001 critical value.
    const chi = counts.reduce((s, c) => s + (c - 10_000) ** 2 / 10_000, 0);
    expect(chi).toBeLessThan(20.5);
  });

  it('cryptoUint32 gives 32-bit unsigned integers', () => {
    for (let i = 0; i < 100; i++) {
      const v = cryptoUint32();
      expect(Number.isInteger(v) && v >= 0 && v < 2 ** 32).toBe(true);
    }
  });
});

describe('randomNumbers', () => {
  it('makes the requested count within bounds', () => {
    const r = randomNumbers({ min: 1, max: 100, count: 20, unique: false, sort: false });
    expect(r.ok && r.numbers.length).toBe(20);
    if (r.ok) expect(r.numbers.every(n => n >= 1 && n <= 100)).toBe(true);
  });

  it('unique numbers never repeat, even when every number is drawn', () => {
    const r = randomNumbers({ min: 1, max: 10, count: 10, unique: true, sort: true });
    expect(r.ok && r.numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const big = randomNumbers({ min: 1, max: 1_000_000, count: 500, unique: true, sort: false });
    expect(big.ok && new Set(big.numbers).size).toBe(500);
  });

  it('sorts ascending when asked', () => {
    const r = randomNumbers({ min: 0, max: 1000, count: 50, unique: false, sort: true });
    if (!r.ok) throw new Error(r.error);
    expect(r.numbers).toEqual([...r.numbers].sort((a, b) => a - b));
  });

  it('swaps min and max typed the wrong way round', () => {
    const r = randomNumbers({ min: 10, max: 1, count: 5, unique: false, sort: false });
    expect(r.ok && r.numbers.every(n => n >= 1 && n <= 10)).toBe(true);
  });

  it('explains what is wrong', () => {
    expect(randomNumbers({ min: 1, max: 5, count: 6, unique: true, sort: false })).toEqual({ ok: false, error: 'notEnough' });
    expect(randomNumbers({ min: 1.5, max: 5, count: 1, unique: false, sort: false })).toEqual({ ok: false, error: 'notWhole' });
    expect(randomNumbers({ min: 1, max: 5, count: 0, unique: false, sort: false })).toEqual({ ok: false, error: 'count' });
    expect(randomNumbers({ min: 1, max: 5, count: 10_001, unique: false, sort: false })).toEqual({ ok: false, error: 'count' });
    expect(randomNumbers({ min: 0, max: 2 ** 33, count: 1, unique: false, sort: false })).toEqual({ ok: false, error: 'range' });
  });
});

describe('rollDice', () => {
  it('rolls each die between 1 and its sides and totals them', () => {
    for (const sides of DICE_SIDES) {
      const r = rollDice(10, sides);
      expect(r.rolls).toHaveLength(10);
      expect(r.rolls.every(n => n >= 1 && n <= sides)).toBe(true);
      expect(r.total).toBe(r.rolls.reduce((a, b) => a + b, 0));
    }
  });
  it('clamps the number of dice to 1–10', () => {
    expect(rollDice(0, 6).rolls).toHaveLength(1);
    expect(rollDice(50, 6).rolls).toHaveLength(10);
  });
});

describe('flipCoins', () => {
  it('counts heads and tails', () => {
    const r = flipCoins(4, seq(0, 1, 1, 1));
    expect(r.flips).toEqual(['H', 'T', 'T', 'T']);
    expect(r.heads).toBe(1);
    expect(r.tails).toBe(3);
  });
  it('clamps to 1–100 coins and is about half heads', () => {
    expect(flipCoins(500).flips).toHaveLength(100);
    let heads = 0;
    for (let i = 0; i < 200; i++) heads += flipCoins(100).heads;
    expect(heads / 20_000).toBeGreaterThan(0.47);
    expect(heads / 20_000).toBeLessThan(0.53);
  });
});
