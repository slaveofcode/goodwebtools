import { describe, it, expect } from 'vitest';
import { predictCycles, checkCycle, dayMarks, cycleDay, monthGrid, type CycleInput } from './cycle.lib';

const base: CycleInput = { lastPeriod: '2026-06-01', shortest: 28, longest: 28, period: 5, luteal: 14 };

describe('predictCycles', () => {
  it('puts ovulation 14 days before the next period and the window on the 6 days ending there', () => {
    const [c] = predictCycles(base, '2026-06-03', 1);
    expect(c).toEqual({
      start: '2026-06-01', periodEnd: '2026-06-05', ovulation: '2026-06-15', ovulationTo: '2026-06-15',
      fertileFrom: '2026-06-10', fertileTo: '2026-06-15', next: '2026-06-29', nextTo: '2026-06-29',
    });
  });
  it('gives six cycles in a row', () => {
    const c = predictCycles(base, '2026-06-03');
    expect(c.map(x => x.start)).toEqual(['2026-06-01', '2026-06-29', '2026-07-27', '2026-08-24', '2026-09-21', '2026-10-19']);
  });
  it('uses a longer cycle and a shorter luteal phase', () => {
    expect(predictCycles({ ...base, shortest: 32, longest: 32 }, '2026-06-03', 1)[0].ovulation).toBe('2026-06-19');
    expect(predictCycles({ ...base, luteal: 12 }, '2026-06-03', 1)[0].ovulation).toBe('2026-06-17');
  });
  it('widens the window when cycles vary', () => {
    const [a, b] = predictCycles({ ...base, shortest: 26, longest: 32 }, '2026-06-03', 2);
    expect(a).toMatchObject({ ovulation: '2026-06-13', ovulationTo: '2026-06-19', fertileFrom: '2026-06-08', fertileTo: '2026-06-19', next: '2026-06-27', nextTo: '2026-07-03' });
    // Later cycles count from the average length, 29 days.
    expect(b.start).toBe('2026-06-30');
  });
  it('starts with the cycle that holds today when the last period is long ago', () => {
    expect(predictCycles(base, '2026-08-01', 1)[0].start).toBe('2026-07-27');
    expect(predictCycles(base, '2026-07-27', 1)[0].start).toBe('2026-07-27');
    expect(predictCycles(base, '2026-07-26', 1)[0].start).toBe('2026-06-29');
  });
});

describe('dayMarks and cycleDay', () => {
  const cycles = predictCycles(base, '2026-06-03');
  it('marks period, fertile and ovulation days', () => {
    expect(dayMarks('2026-06-05', cycles)).toEqual({ period: true, fertile: false, ovulation: false });
    expect(dayMarks('2026-06-10', cycles)).toEqual({ period: false, fertile: true, ovulation: false });
    expect(dayMarks('2026-06-15', cycles)).toEqual({ period: false, fertile: true, ovulation: true });
    expect(dayMarks('2026-06-16', cycles)).toEqual({ period: false, fertile: false, ovulation: false });
  });
  it('can overlap in very short cycles', () => {
    const short = predictCycles({ ...base, shortest: 21, longest: 21, period: 7 }, '2026-06-03');
    expect(dayMarks('2026-06-05', short)).toMatchObject({ period: true, fertile: true });
  });
  it('counts the first day as day 1', () => {
    expect(cycleDay(cycles[0], '2026-06-01')).toBe(1);
    expect(cycleDay(cycles[0], '2026-06-15')).toBe(15);
  });
});

describe('monthGrid', () => {
  it('starts on Sunday and pads with nulls', () => {
    const g = monthGrid('2026-06'); // 1 June 2026 is a Monday
    expect(g.slice(0, 2)).toEqual([null, '2026-06-01']);
    expect(g.filter(Boolean)).toHaveLength(30);
    expect(g.length % 7).toBe(0);
  });
});

describe('checkCycle', () => {
  const t = '2026-06-10';
  it('checks each field', () => {
    expect(checkCycle(base, t)).toBeNull();
    expect(checkCycle({ ...base, lastPeriod: '' }, t)).toBe('date');
    expect(checkCycle({ ...base, lastPeriod: '2026-06-11' }, t)).toBe('future');
    expect(checkCycle({ ...base, lastPeriod: '2020-06-11' }, t)).toBe('old');
    expect(checkCycle({ ...base, shortest: 0 }, t)).toBe('cycle');
    expect(checkCycle({ ...base, longest: NaN }, t)).toBe('cycle');
    expect(checkCycle({ ...base, shortest: 30 }, t)).toBe('order');
    expect(checkCycle({ ...base, period: 0 }, t)).toBe('period');
    expect(checkCycle({ ...base, period: 11 }, t)).toBe('period');
  });
});
