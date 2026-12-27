import { describe, it, expect } from 'vitest';
import { lawFor, tenure, upMonths, upmkMonths, reasonsFor, calcSeverance, severanceTax, pkwtMonths, pkwtCompensation } from './pesangon.lib';

const base = { wage: 10_000_000, leaveDays: 0, leaveDivisor: 25, travel: 0, other: 0, uangPisah: 0 };

describe('pesangon', () => {
  it('picks the law by the date the job ends', () => {
    expect(lawFor('2026-10-27')).toBe('pp35');
    expect(lawFor('2026-10-28')).toBe('uu27');
    expect(lawFor('2031-01-01')).toBe('uu27');
  });

  it('reads tenure from two dates', () => {
    expect(tenure('2016-01-01', '2026-01-01')).toEqual({ years: 10, months: 0, days: 0 });
    expect(tenure('2022-08-15', '2026-11-20')).toEqual({ years: 4, months: 3, days: 5 });
    expect(tenure('2026-02-02', '2026-01-01')).toBeNull();
    expect(tenure('', '2026-01-01')).toBeNull();
  });

  it('follows the tables of Pasal 232', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 30].map(upMonths)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 9]);
    expect([0, 2, 3, 5, 6, 9, 12, 15, 18, 21, 23, 24, 40].map(upmkMonths)).toEqual([0, 0, 2, 2, 3, 4, 5, 6, 7, 8, 8, 10, 10]);
  });

  it('closure after two years of losses: Rp130 million now, Rp85 million under PP 35/2021', () => {
    expect(calcSeverance({ ...base, years: 10, law: 'uu27', reason: 'closure-loss' }).total).toBe(130_000_000);
    expect(calcSeverance({ ...base, years: 10, law: 'pp35', reason: 'closure-loss' }).total).toBe(85_000_000);
  });

  it('a worker of 4 years who declines the merger gets 7 months', () => {
    expect(calcSeverance({ ...base, wage: 8_000_000, years: 4, law: 'uu27', reason: 'merger-worker' }).total).toBe(56_000_000);
  });

  it('retirement went from 1.75x to 2x, long illness doubles the service award too', () => {
    expect(calcSeverance({ ...base, years: 24, law: 'pp35', reason: 'retirement' }).total).toBe(257_500_000);
    expect(calcSeverance({ ...base, years: 24, law: 'uu27', reason: 'retirement' }).total).toBe(280_000_000);
    expect(calcSeverance({ ...base, years: 24, law: 'uu27', reason: 'illness' }).total).toBe(380_000_000);
    expect(calcSeverance({ ...base, years: 3, law: 'uu27', reason: 'closure-owner' }).total).toBe(70_000_000);
  });

  it('resignation pays only the rights and uang pisah', () => {
    const r = calcSeverance({ ...base, years: 9, law: 'uu27', reason: 'resign', leaveDays: 5, travel: 500_000, other: 100_000, uangPisah: 10_000_000 });
    expect([r.up, r.upmk]).toEqual([0, 0]);
    expect(r.leave).toBe(2_000_000);
    expect(r.total).toBe(12_600_000);
  });

  it('ignores uang pisah for reasons that pay severance', () => {
    expect(calcSeverance({ ...base, years: 0, law: 'uu27', reason: 'death', uangPisah: 9_000_000 }).total).toBe(20_000_000);
  });

  it('marks efficiency as unclear under the new law', () => {
    expect(reasonsFor('uu27').find(r => r.id === 'efficiency')?.unclear).toBe(true);
    expect(reasonsFor('pp35').find(r => r.id === 'efficiency-loss')?.up).toBe(0.5);
  });

  it('applies the final tax layers of PP 68/2009', () => {
    expect(severanceTax(50_000_000)).toBe(0);
    expect(severanceTax(100_000_000)).toBe(2_500_000);
    expect(severanceTax(130_000_000)).toBe(7_000_000);
    expect(severanceTax(600_000_000)).toBe(87_500_000);
    expect(severanceTax(-1)).toBe(0);
  });

  it('PKWT compensation is months ÷ 12 × wage, from one month on', () => {
    expect(pkwtCompensation(6_000_000, 12)).toBe(6_000_000);
    expect(pkwtCompensation(6_000_000, 7)).toBe(3_500_000);
    expect(pkwtCompensation(6_000_000, 24)).toBe(12_000_000);
    expect(pkwtCompensation(6_000_000, 0.9)).toBe(0);
    expect(pkwtMonths('2026-01-01', '2026-06-30')).toBe(6);
    expect(pkwtMonths('2026-01-01', '2026-12-31')).toBe(12);
    expect(pkwtMonths('2026-01-31', '2026-01-01')).toBeNull();
  });

  it('never returns NaN', () => {
    const r = calcSeverance({ wage: NaN, years: -3, law: 'uu27', reason: 'nope', leaveDays: NaN, leaveDivisor: 0, travel: -5, other: NaN, uangPisah: NaN });
    expect(r.total).toBe(0);
  });
});
