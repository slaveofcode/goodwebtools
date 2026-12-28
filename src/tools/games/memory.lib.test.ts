import { describe, it, expect } from 'vitest';
import { SIZES, done, flip, setup, settle, stars } from './memory.lib';

const rng = (s: number) => () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
it.each(SIZES)('%s cards: every picture exactly twice', n => {
  for (let s = 1; s < 20; s++) {
    const g = setup(n, 1, 24, rng(s)), count = new Map<number, number>();
    g.cards.forEach(c => count.set(c, (count.get(c) ?? 0) + 1));
    expect(g.cards).toHaveLength(n); expect(count.size).toBe(n / 2); expect([...count.values()].every(x => x === 2)).toBe(true);
    expect(Math.max(...g.cards)).toBeLessThan(24);
  }
});
describe('play', () => {
  const g = { ...setup(12, 2, 24, rng(1)), cards: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5] };
  it('a pair stays open and the same player goes on', () => {
    const a = flip(flip(g, 0), 1);
    expect(a.found).toEqual([0, 1]); expect(a.open).toEqual([]); expect(a.score).toEqual([1, 0]); expect(a.turn).toBe(0); expect(a.tries).toBe(1);
  });
  it('two different cards stay until they are turned back, then it is the other player', () => {
    const a = flip(flip(g, 0), 2);
    expect(a.open).toEqual([0, 2]); expect(a.turn).toBe(0);
    const b = settle(a);
    expect(b.open).toEqual([]); expect(b.turn).toBe(1); expect(b.score).toEqual([0, 0]);
    expect(flip(a, 4).open).toEqual([4]); // the next tap turns them back by itself
    expect(settle(g)).toBe(g);
  });
  it('ignores the same card twice, open pairs and wrong numbers', () => {
    const a = flip(g, 0);
    expect(flip(a, 0)).toBe(a); expect(flip(g, 99)).toBe(g); expect(flip(g, -1)).toBe(g);
    const b = flip(flip(g, 0), 1); expect(flip(b, 1)).toBe(b);
  });
  it('ends when all pairs are found', () => {
    let a = g; for (let i = 0; i < 12; i++) a = flip(a, i);
    expect(done(a)).toBe(true); expect(a.score).toEqual([6, 0]); expect(a.tries).toBe(6);
    expect(stars(a.tries, 6)).toBe(3); expect(stars(12, 6)).toBe(2); expect(stars(40, 6)).toBe(1);
  });
});
