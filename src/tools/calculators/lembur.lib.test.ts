import { describe, it, expect } from 'vitest';
import { splitHours, monthlyBase, hourlyWage, calcOvertime, busyWeeks, type OvertimeEntry } from './lembur.lib';

const units = (t: Parameters<typeof splitHours>[0], h: number) => splitHours(t, h).reduce((s, x) => s + x.hours * x.rate, 0);
const e = (p: Partial<OvertimeEntry>): OvertimeEntry => ({ id: 1, date: '', day: 'workday', hours: 1, ...p });

describe('lembur', () => {
  it('working day: 1.5x the first hour, 2x after', () => {
    expect(units('workday', 1)).toBe(1.5);
    expect(units('workday', 3)).toBe(5.5);
    expect(units('workday', 0.5)).toBe(0.75);
    expect(units('workday', 2.5)).toBe(4.5);
  });
  it('rest day in a 5-day week: 8 hours 2x, 9th 3x, then 4x', () => {
    expect(units('rest5', 8)).toBe(16);
    expect(units('rest5', 10)).toBe(23);
    expect(units('rest5', 12)).toBe(31);
  });
  it('rest day in a 6-day week and a holiday on the shortest day', () => {
    expect(units('rest6', 7)).toBe(14);
    expect(units('rest6', 9)).toBe(21);
    expect(units('short6', 5)).toBe(10);
    expect(units('short6', 7)).toBe(17);
  });
  it('one hour is 1/173 of the month', () => {
    expect(hourlyWage(1_730_000)).toBe(10_000);
    const r = calcOvertime(6_920_000, [e({ hours: 3 }), e({ id: 2, day: 'rest5', hours: 10 })]);
    expect(r.rows.map(x => x.pay)).toEqual([220_000, 920_000]);
    expect(r.total).toBe(1_140_000);
    expect(r.hours).toBe(13);
  });
  it('uses 75% of all pay when the fixed part is smaller', () => {
    expect(monthlyBase({ kind: 'monthly', fixed: 6_000_000, variable: 4_000_000, days: 5 })).toBe(7_500_000);
    expect(monthlyBase({ kind: 'monthly', fixed: 9_000_000, variable: 1_000_000, days: 5 })).toBe(9_000_000);
  });
  it('daily pay becomes a month: 25 days (6-day week) or 21 days (5-day week)', () => {
    expect(monthlyBase({ kind: 'daily', fixed: 200_000, variable: 0, days: 6 })).toBe(5_000_000);
    expect(monthlyBase({ kind: 'daily', fixed: 200_000, variable: 0, days: 5 })).toBe(4_200_000);
  });
  it('flags days over the legal limit and weeks over 18 hours', () => {
    const r = calcOvertime(5_000_000, [e({ hours: 5 }), e({ hours: 4 }), e({ day: 'rest6', hours: 12 })]);
    expect(r.rows.map(x => x.over)).toEqual([true, false, true]);
    // Mon 4 – Sat 9 Jan 2027 is one week; Sun 10 closes it, Mon 11 starts the next.
    const week = ['04', '05', '06', '07', '08'].map((d, i) => e({ id: i, date: `2027-01-${d}`, hours: 4 }));
    expect(busyWeeks(week)).toEqual([{ start: '2027-01-04', hours: 20 }]);
    expect(busyWeeks([...week.slice(0, 4), e({ date: '2027-01-11', hours: 4 })])).toEqual([]);
  });
  it('survives bad numbers', () => {
    expect(calcOvertime(NaN, [e({ hours: NaN }), e({ hours: -4 })]).total).toBe(0);
    expect(calcOvertime(1e6, [e({ hours: 999 })]).rows[0].hours).toBe(24);
  });
});
