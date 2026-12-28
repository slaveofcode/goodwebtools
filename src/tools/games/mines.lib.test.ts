import { describe, it, expect } from 'vitest';
import { LEVELS, chord, create, fromSaved, neighbours, open, sizeFor, toggleFlag, type Field } from './mines.lib';

const rng = (s: number) => () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
/** A field with known mines, from rows such as "*..". */
function field(...rows: string[]): Field {
  const w = rows[0].length, s = rows.join('');
  return fromSaved({ ...create(w, rows.length, [...s].filter(c => c === '*').length), placed: true, mine: [...s].map(c => c === '*') })!;
}
const view = (f: Field) => Array.from({ length: f.h }, (_, r) => f.open.slice(r * f.w, (r + 1) * f.w).map((o, c) => (o ? (f.mine[r * f.w + c] ? '*' : f.count(r * f.w + c)) : f.flag[r * f.w + c] ? 'F' : '#')).join(''));

it('knows the neighbours at corners, edges and inside', () => {
  expect(neighbours(create(3, 3, 1), 0).sort()).toEqual([1, 3, 4]);
  expect(neighbours(create(3, 3, 1), 1)).toHaveLength(5);
  expect(neighbours(create(3, 3, 1), 4)).toHaveLength(8);
  expect(neighbours(create(1, 1, 0), 0)).toEqual([]);
});

describe('first click', () => {
  it.each(LEVELS)('is always safe and opens an area on %s', level => {
    for (const narrow of [false, true]) for (let k = 0; k < 40; k++) {
      const s = sizeFor(level, narrow), at = Math.floor(rng(k)() * s.w * s.h), f = open(create(s.w, s.h, s.mines), at, rng(k + 1));
      expect(f.state).not.toBe('lost');
      expect(f.mine.filter(Boolean)).toHaveLength(s.mines);
      expect(f.count(at)).toBe(0);
      expect(f.open.filter(Boolean).length).toBeGreaterThan(3);
    }
  });
  it('spreads mines evenly', () => {
    const hits = Array(25).fill(0);
    for (let k = 0; k < 4000; k++) open(create(5, 5, 4), 12, Math.random).mine.forEach((m, i) => { if (m) hits[i]++; });
    // 16 cells are left for 4 mines: 1000 each.
    [0, 4, 20, 24, 2, 10].forEach(i => { expect(hits[i]).toBeGreaterThan(850); expect(hits[i]).toBeLessThan(1150); });
    [6, 7, 8, 11, 12, 13, 16, 17, 18].forEach(i => expect(hits[i]).toBe(0));
  });
  it('copes with a field that is almost full', () => {
    const f = open(create(3, 3, 8), 4, rng(3));
    expect(f.state).toBe('won'); expect(f.mine[4]).toBe(false);
    expect(create(3, 3, 99).mines).toBe(8);
  });
});

describe('play', () => {
  it('opens empty areas up to the numbers around them', () => {
    expect(view(open(field('*...', '....', '...*'), 3))).toEqual(['#100', '#111', '####']);
  });
  it('wins when all safe cells are open, and loses on a mine', () => {
    const f = field('*..', '...');
    const won = open(open(f, 2), 3);
    expect(won.state).toBe('won');
    const lost = open(f, 0);
    expect(lost.state).toBe('lost'); expect(lost.hit).toEqual([0]);
    expect(open(lost, 5)).toBe(lost);
  });
  it('does not open flagged cells and counts what is left', () => {
    const f = toggleFlag(field('*..', '...'), 0);
    expect(f.left).toBe(0); expect(open(f, 0)).toBe(f);
    expect(toggleFlag(f, 0).left).toBe(1);
    expect(toggleFlag(create(3, 3, 1), 0).flag[0]).toBe(true); // before the first click too
  });
  it('opens around a number once its flags are set', () => {
    const f = open(field('*..', '...', '...'), 4); // shows 1
    expect(chord(f, 4)).toBe(f);
    expect(chord(toggleFlag(f, 0), 4).state).toBe('won');
    expect(chord(toggleFlag(f, 1), 4).state).toBe('lost'); // a wrong flag
  });
});

it('restores a saved game and refuses a broken one', () => {
  const f = toggleFlag(open(create(9, 9, 10), 40, rng(5)), 0), s = JSON.parse(JSON.stringify(f));
  const back = fromSaved(s)!;
  expect(back.open).toEqual(f.open); expect(back.left).toBe(f.left); expect(back.count(40)).toBe(0);
  expect(fromSaved({ ...s, mine: [true] })).toBeNull();
  expect(fromSaved({ ...s, mine: s.mine.map(() => false) })).toBeNull();
  expect(fromSaved(null)).toBeNull();
});
