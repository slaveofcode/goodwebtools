import { describe, it, expect } from 'vitest';
import { GROUPS, group, tokenToKwh, kwhToCost, applianceUse } from './listrik.lib';

describe('PLN token and bill', () => {
  it('has the household tariffs for October–December 2026', () => {
    expect(['r1-450', 'r1-900s', 'r1-900', 'r1-1300', 'r1-2200', 'r2', 'r3'].map(id => group(id).tariff)).toEqual([415, 605, 1352, 1444.7, 1444.7, 1699.53, 1699.53]);
    expect(GROUPS.filter(g => g.ppn).map(g => g.id)).toEqual(['r3']);
  });
  it('a token of Rp100,000 at 1,300 VA', () => {
    const r = tokenToKwh({ amount: 100_000, admin: 2_500, adminOnTop: true, tariff: 1000, ppj: 25, ppn: 0 });
    expect(r.energy).toBe(80_000);
    expect(r.ppj).toBe(20_000);
    expect(r.kwh).toBe(80);
    expect(r.pay).toBe(102_500);
  });
  it('takes the admin fee out of the amount when asked', () => {
    const r = tokenToKwh({ amount: 102_500, admin: 2_500, adminOnTop: false, tariff: 1000, ppj: 0, ppn: 0 });
    expect([r.kwh, r.pay]).toEqual([100, 102_500]);
  });
  it('charges PPN next to PPJ and stamp duty above Rp5 million', () => {
    const r = tokenToKwh({ amount: 1_150_000, admin: 0, adminOnTop: true, tariff: 1000, ppj: 4, ppn: 11 });
    expect(r.kwh).toBeCloseTo(1000, 6);
    expect(r.ppn).toBeCloseTo(110_000, 6);
    expect(tokenToKwh({ amount: 5_010_000, admin: 0, adminOnTop: true, tariff: 1000, ppj: 0, ppn: 0 })).toMatchObject({ stamp: 10_000, kwh: 5000 });
    expect(tokenToKwh({ amount: 5_000_000, admin: 0, adminOnTop: true, tariff: 1000, ppj: 0, ppn: 0 }).stamp).toBe(0);
  });
  it('turns kWh into a bill and back', () => {
    const c = kwhToCost({ kwh: 100, admin: 2_500, tariff: 1444.7, ppj: 2.4, ppn: 0 });
    expect(c.energy).toBeCloseTo(144_470, 6);
    expect(c.total).toBeCloseTo(144_470 * 1.024 + 2_500, 6);
  });
  it('adds up appliances', () => {
    const r = applianceUse([{ watts: 400, hours: 8, days: 30, qty: 1 }, { watts: 10, hours: 10, days: 30, qty: 5 }]);
    expect(r.rows).toEqual([96, 15]);
    expect(r.total).toBe(111);
  });
  it('survives zero and bad input', () => {
    expect(tokenToKwh({ amount: 0, admin: 2_500, adminOnTop: false, tariff: 0, ppj: NaN, ppn: 0 }).kwh).toBe(0);
    expect(kwhToCost({ kwh: NaN, admin: 0, tariff: 1000, ppj: 0, ppn: 0 }).total).toBe(0);
    expect(applianceUse([{ watts: -5, hours: 50, days: 99, qty: 1 }]).total).toBe(0);
    expect(applianceUse([{ watts: 1000, hours: 50, days: 99, qty: 1 }]).total).toBe(24 * 31);
  });
});
