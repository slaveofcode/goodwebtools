import { describe, it, expect } from 'vitest';
import { clickSummary, level } from './click-speed.lib';

const every = (gap: number, until: number) => Array.from({ length: Math.ceil(until / gap) }, (_, i) => i * gap);

describe('clickSummary', () => {
  it('counts per second', () => {
    const s = clickSummary(every(100, 5000), 5); // 10 a second for 5 s
    expect(s.clicks).toBe(50);
    expect(s.cps).toBe(10);
    expect(s.perSecond).toEqual([10, 10, 10, 10, 10]);
    expect(s.peak).toBe(10);
    expect(s.medianGap).toBe(100);
  });
  it('finds the best second anywhere, not only between whole seconds', () => {
    // Eight clicks from 0.6 s to 1.3 s.
    const s = clickSummary([0, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 4000], 5);
    expect(s.perSecond).toEqual([5, 4, 0, 0, 1]);
    expect(s.peak).toBe(8);
    expect(s.cps).toBe(2);
  });
  it('ignores clicks after the end and copes with one or none', () => {
    expect(clickSummary([0, 500, 1000, 1500], 1)).toMatchObject({ clicks: 2, cps: 2, perSecond: [2] });
    expect(clickSummary([], 10)).toMatchObject({ clicks: 0, cps: 0, peak: 0, medianGap: null });
    expect(clickSummary([0], 10)).toMatchObject({ clicks: 1, cps: 0.1, medianGap: null });
  });
});

describe('level', () => {
  it('has five steps', () => {
    expect([0, 3.9, 4, 5.9, 6, 8.9, 9, 12.9, 13, 40].map(level)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});
