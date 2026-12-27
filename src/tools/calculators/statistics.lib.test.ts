import { describe, it, expect } from 'vitest';
import { parseNumbers, parseTable, describeData, describeGrouped, histogram, type GroupedStats, type Row } from './statistics.lib';
import { formatMath } from './mathnum.lib';

const nums = (s: string, lang: 'en' | 'id' = 'en', mark: 'auto' | '.' | ',' = 'auto') => parseNumbers(s, lang, mark).values;
const stats = (v: number[], q: 'halves' | 'inc' | 'exc' = 'halves') => describeData(v.map(x => [x, 1]), q)!;

describe('parseNumbers', () => {
  it('reads lists however they are separated', () => {
    expect(nums('1, 2, 3')).toEqual([1, 2, 3]);
    expect(nums('1,2,3')).toEqual([1, 2, 3]);
    expect(nums('1;2\n3\t-4')).toEqual([1, 2, 3, -4]);
    expect(nums('7.5 8 9.25')).toEqual([7.5, 8, 9.25]);
  });
  it('reads Indonesian decimals', () => {
    expect(nums('7,5 8 9,25', 'id')).toEqual([7.5, 8, 9.25]);
    expect(nums('7,5; 8,25', 'id')).toEqual([7.5, 8.25]);
    expect(nums('80, 75, 90', 'id')).toEqual([80, 75, 90]);
    expect(nums('80,75,90', 'id')).toEqual([80, 75, 90]);
    expect(nums('1.250.000\n2.500.000', 'id')).toEqual([1250000, 2500000]);
    expect(nums('7.5 8.25', 'id')).toEqual([7.5, 8.25]);
  });
  it('spots comma decimals and thousands on the English page', () => {
    expect(nums('7,5\n8,25')).toEqual([7.5, 8.25]);
    expect(nums('1,500\n2,300')).toEqual([1500, 2300]);
    expect(nums('1,234.5 10')).toEqual([1234.5, 10]);
    expect(nums('70,80')).toEqual([70, 80]);
  });
  it('lets the reader force the decimal mark', () => {
    expect(nums('70,80', 'en', ',')).toEqual([70.8]);
    expect(nums('70,80', 'id', '.')).toEqual([70, 80]);
  });
  it('reports what it skipped', () => expect(parseNumbers('Score\n80\nabc 1e999 90', 'en')).toEqual({ values: [80, 90], skipped: ['Score', 'abc', '1e999'] }));
});

describe('describeData', () => {
  it('matches the textbook data set 2 4 4 4 5 5 7 9', () => {
    const s = stats([9, 2, 4, 4, 5, 4, 5, 7]);
    expect(s).toMatchObject({ n: 8, sum: 40, mean: 5, median: 4.5, modes: [4], min: 2, max: 9, range: 7, sdPop: 2, varPop: 4 });
    expect(s.sdSample).toBeCloseTo(2.13808994, 8);
    expect(s.varSample).toBeCloseTo(32 / 7, 12);
    expect(s.meanDev).toBe(1.5);
  });
  it('has the three quartile methods', () => {
    const d = [6, 7, 15, 36, 39, 40, 41, 42, 43, 47, 49];
    expect([stats(d).q1, stats(d).median, stats(d).q3]).toEqual([15, 40, 43]);
    expect([stats(d, 'inc').q1, stats(d, 'inc').q3]).toEqual([25.5, 42.5]); // Excel QUARTILE.INC
    expect([stats(d, 'exc').q1, stats(d, 'exc').q3]).toEqual([15, 43]); // Excel QUARTILE.EXC
    expect(stats([7, 15, 36, 39, 40, 41]).q1).toBe(15);
    expect(stats([1, 2, 3, 4], 'exc').q1).toBe(1.25);
  });
  it('flags outliers and handles repeated or missing modes', () => {
    expect(stats([10, 11, 12, 12, 13, 14, 60]).outliers).toEqual([60]);
    expect(stats([1, 1, 2, 2, 3]).modes).toEqual([1, 2]);
    expect(stats([1, 2, 3]).modes).toEqual([]);
    expect(stats([5, 5, 5]).modes).toEqual([5]);
  });
  it('survives one value and no values', () => {
    expect(stats([7])).toMatchObject({ n: 1, mean: 7, median: 7, q1: 7, q3: 7, sdPop: 0, sdSample: null, varSample: null });
    expect(describeData([], 'halves')).toBeNull();
    expect(describeData([[3, 0]], 'halves')).toBeNull();
  });
  it('uses frequencies', () => {
    const s = describeData([[6, 2], [7, 5], [8, 3]], 'halves')!;
    expect(s).toMatchObject({ n: 10, mean: 7.1, median: 7, modes: [7], q1: 7, q3: 8 });
  });
});

describe('grouped data', () => {
  const text = '40-49 4\n50–59\t6\n60 - 69; 10\n70-79 4\n80-89 4\n90-99 2';
  it('reads a pasted table', () => {
    const p = parseTable(text, 'id');
    expect(p.bad).toEqual([]);
    expect(p.rows[1]).toEqual({ lower: 50, upper: 59, freq: 6 });
    expect(parseTable('Nilai f\n7 5\n8,5 2', 'id')).toEqual({ rows: [{ lower: 7, upper: 7, freq: 5 }, { lower: 8.5, upper: 8.5, freq: 2 }], bad: [1] });
    expect(parseTable('5-4 2\n1-2 -3\n1-2 1.5', 'en').bad).toEqual([1, 2, 3]);
  });
  it('gives the school formulas for mean, median, mode, quartiles', () => {
    const g = describeGrouped(parseTable(text, 'id').rows) as GroupedStats;
    expect(g.n).toBe(30);
    expect(g.mean).toBeCloseTo(1975 / 30, 10);
    expect(g.median).toBeCloseTo(64.5, 10);
    expect(g.modes[0]).toBeCloseTo(63.5, 10);
    expect(g.q1).toBeCloseTo(55.3333333, 6);
    expect(g.q3).toBeCloseTo(75.75, 10);
    expect(g.classes[0]).toMatchObject({ from: 39.5, to: 49.5, mid: 44.5, cum: 4 });
    // Σf(x−x̄)² = 5946.6667 worked out by hand
    expect(g.varPop).toBeCloseTo(5946.666667 / 30, 5);
  });
  it('uses the limits as they are when classes touch', () => expect(describeGrouped([{ lower: 0, upper: 10, freq: 5 }, { lower: 10, upper: 20, freq: 5 }])).toMatchObject({ median: 10 }));
  it('refuses overlaps and gives no mode when all classes are equal', () => {
    expect(describeGrouped([{ lower: 0, upper: 10, freq: 5 }, { lower: 5, upper: 20, freq: 5 }])).toBe('overlap');
    expect(describeGrouped([{ lower: 1, upper: 5, freq: 3 }, { lower: 6, upper: 10, freq: 3 }])).toMatchObject({ modes: [] });
    expect(describeGrouped([] as Row[])).toBeNull();
  });
});

describe('histogram and formatting', () => {
  it('puts every value in one class', () => {
    const h = histogram([[1, 1], [2, 1], [5, 2], [10, 1]], 3);
    expect(h.map(b => b.count)).toEqual([2, 2, 1]);
    expect(histogram([[4, 3]]).map(b => b.count)).toEqual([3]);
    const auto = histogram(Array.from({ length: 100 }, (_, i) => [i / 10, 1] as [number, number]));
    expect(auto.reduce((a, b) => a + b.count, 0)).toBe(100);
    expect(auto[0].from).toBe(0);
  });
  it('formats without NaN', () => {
    expect(formatMath(0.1 + 0.2, 'en')).toBe('0.3');
    expect(formatMath(1234.5, 'id')).toBe('1.234,5');
    expect(formatMath(NaN, 'en')).toBe('–');
    expect(formatMath(-1e-20, 'id')).toBe('-1 × 10^-20');
  });
});
