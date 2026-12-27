import { describe, it, expect } from 'vitest';
import { bedtimes, wakeTimes, rate, AGE_GROUPS, parseClock, formatClock } from './sleep.lib';

const at = (h: number, m = 0) => h * 60 + m;

describe('bedtimes', () => {
  it('counts back whole cycles plus the time to fall asleep', () => {
    const b = bedtimes(at(6), 15, 90);
    expect(b.map(x => [x.cycles, formatClock(x.time)])).toEqual([[7, '19:15'], [6, '20:45'], [5, '22:15'], [4, '23:45'], [3, '01:15']]);
    expect(b[2]).toMatchObject({ sleep: 450, dayShift: -1 });
    expect(b[4].dayShift).toBe(0);
  });
  it('stays on the clock for late risers', () => {
    expect(bedtimes(at(23), 15, 90).find(x => x.cycles === 5)).toMatchObject({ time: at(15, 15), dayShift: 0 });
  });
});

describe('wakeTimes', () => {
  it('counts forward', () => {
    const w = wakeTimes(at(22), 15, 90);
    expect(w.find(x => x.cycles === 5)).toMatchObject({ time: at(5, 45), dayShift: 1, sleep: 450 });
    expect(w.map(x => x.cycles)).toEqual([3, 4, 5, 6, 7]);
  });
  it('uses another cycle length and time to fall asleep', () => {
    expect(formatClock(wakeTimes(at(23), 30, 100).find(x => x.cycles === 5)!.time)).toBe('07:50');
  });
});

describe('rate', () => {
  const adult = AGE_GROUPS.find(g => g.id === 'adult')!;
  const teen = AGE_GROUPS.find(g => g.id === 'teen')!;
  it('compares with the recommended hours', () => {
    expect(rate(450, adult)).toBe('good');
    expect(rate(360, adult)).toBe('short');
    expect(rate(420, adult)).toBe('good');
    expect(rate(630, adult)).toBe('long');
    expect(rate(450, teen)).toBe('short');
    expect(rate(540, teen)).toBe('good');
  });
});

describe('AGE_GROUPS', () => {
  it('has the published hours', () => {
    const hours = Object.fromEntries(AGE_GROUPS.map(g => [g.id, [g.min, g.max]]));
    expect(hours).toEqual({
      newborn: [14, 17], infant: [12, 16], toddler: [11, 14], preschool: [10, 13],
      school: [9, 12], teen: [8, 10], adult: [7, 9], older: [7, 8],
    });
  });
});

describe('clock text', () => {
  it('reads and writes', () => {
    expect(parseClock('06:05')).toBe(365);
    expect(parseClock('')).toBeNull();
    expect(parseClock('25:00')).toBeNull();
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(-30)).toBe('23:30');
  });
});
