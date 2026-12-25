import { describe, it, expect } from 'vitest';
import { words, diffWords, comparePages, pixelDiff, diffReport, changedPages } from './pdf-compare.lib';

describe('words', () => {
  it('splits text on any whitespace', () => {
    expect(words('  Hello\n world\tfoo ')).toEqual(['Hello', 'world', 'foo']);
    expect(words('')).toEqual([]);
  });
});

describe('diffWords', () => {
  it('marks added and removed words, merging runs', () => {
    expect(diffWords(words('the quick brown fox'), words('the slow brown dog jumps'))).toEqual([
      { type: 'same', text: 'the' },
      { type: 'removed', text: 'quick' },
      { type: 'added', text: 'slow' },
      { type: 'same', text: 'brown' },
      { type: 'removed', text: 'fox' },
      { type: 'added', text: 'dog jumps' },
    ]);
  });
  it('handles identical and empty inputs', () => {
    expect(diffWords(['a', 'b'], ['a', 'b'])).toEqual([{ type: 'same', text: 'a b' }]);
    expect(diffWords([], ['x'])).toEqual([{ type: 'added', text: 'x' }]);
    expect(diffWords(['x'], [])).toEqual([{ type: 'removed', text: 'x' }]);
    expect(diffWords([], [])).toEqual([]);
  });
  it('finds a minimal diff in longer text', () => {
    const a = Array.from({ length: 300 }, (_, i) => `w${i}`);
    const b = [...a];
    b.splice(150, 1, 'changed');
    const ops = diffWords(a, b);
    expect(ops.filter(o => o.type !== 'same')).toEqual([{ type: 'removed', text: 'w150' }, { type: 'added', text: 'changed' }]);
  });
});

describe('comparePages', () => {
  it('pairs pages and flags changed, added and removed ones', () => {
    const r = comparePages(['one two', 'same page', 'gone'], ['one three', 'same page']);
    expect(r.map(p => p.status)).toEqual(['changed', 'same', 'removed']);
    expect(r[0]).toMatchObject({ page: 1, added: 1, removed: 1 });
    expect(r[2]).toMatchObject({ page: 3, removed: 1, added: 0 });
    expect(comparePages(['a'], ['a', 'b c'])[1]).toMatchObject({ status: 'added', added: 2 });
  });
  it('ignores differences in spacing only', () => {
    expect(comparePages(['a  b\nc'], ['a b c'])[0].status).toBe('same');
  });
  it('lists the changed page numbers', () => {
    expect(changedPages(comparePages(['a', 'b', 'c'], ['a', 'x']))).toEqual([2, 3]);
  });
});

describe('pixelDiff', () => {
  it('counts differing pixels and paints them red', () => {
    const a = new Uint8ClampedArray(2 * 1 * 4).fill(255);
    const b = new Uint8ClampedArray(a);
    b[4] = 0; b[5] = 0; b[6] = 0; // second pixel black
    const { overlay, changed } = pixelDiff(a, b, 2, 1);
    expect(changed).toBe(1);
    expect(Array.from(overlay.slice(4, 8))).toEqual([230, 0, 0, 255]);
    expect(overlay[0]).toBeGreaterThan(200); // unchanged white stays light
  });
  it('ignores tiny anti-aliasing differences', () => {
    const a = new Uint8ClampedArray([100, 100, 100, 255]);
    const b = new Uint8ClampedArray([110, 105, 100, 255]);
    expect(pixelDiff(a, b, 1, 1).changed).toBe(0);
  });
});

describe('diffReport', () => {
  it('writes a readable text report', () => {
    const txt = diffReport(comparePages(['hello world'], ['hello there', 'new page']), 'a.pdf', 'b.pdf', 'en');
    expect(txt).toContain('a.pdf');
    expect(txt).toContain('b.pdf');
    expect(txt).toContain('Page 1: changed');
    expect(txt).toContain('- world');
    expect(txt).toContain('+ there');
    expect(txt).toContain('Page 2: only in the second PDF');
  });
  it('speaks Indonesian', () => {
    expect(diffReport(comparePages(['a'], ['a']), 'a.pdf', 'b.pdf', 'id')).toContain('Tidak ada perbedaan teks');
  });
});
