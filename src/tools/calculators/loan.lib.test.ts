import { describe, it, expect } from 'vitest';
import { calcLoan, annualRate, flatToEffective } from './loan.lib';

describe('annualRate', () => {
  it('1% a month is 12% a year', () => {
    expect(annualRate(1, 'month')).toBe(12);
    expect(annualRate(12, 'year')).toBe(12);
  });
});

describe('flat interest (bunga flat)', () => {
  // Rp10 jt, 12 months, flat 1%/month: interest Rp100.000 every month on the original amount.
  const r = calcLoan({ amount: 10_000_000, months: 12, rate: 1, ratePer: 'month', method: 'flat' });
  it('monthly instalment is principal/n + fixed interest', () => {
    expect(r.monthly).toBeCloseTo(933_333.33, 2);
    expect(r.totalInterest).toBeCloseTo(1_200_000, 6);
    expect(r.totalPaid).toBeCloseTo(11_200_000, 6);
  });
  it('schedule has equal interest each month and ends at zero', () => {
    expect(r.schedule).toHaveLength(12);
    expect(r.schedule[0].interest).toBeCloseTo(100_000, 6);
    expect(r.schedule[11].interest).toBeCloseTo(100_000, 6);
    expect(r.schedule[11].balance).toBeCloseTo(0, 6);
  });
});

describe('annuity (bunga efektif / anuitas), via kpr.lib', () => {
  // Same as spreadsheet PMT(1%, 12, -10.000.000) = 888.487,89.
  const r = calcLoan({ amount: 10_000_000, months: 12, rate: 12, ratePer: 'year', method: 'annuity' });
  it('matches PMT', () => {
    expect(r.monthly).toBeCloseTo(888_487.89, 2);
    expect(r.totalInterest).toBeCloseTo(661_854.62, 1);
  });
  it('interest falls as the balance falls', () => {
    expect(r.schedule[0].interest).toBeCloseTo(100_000, 6);
    expect(r.schedule[11].interest).toBeLessThan(r.schedule[0].interest);
    expect(r.schedule[11].balance).toBe(0);
  });
});

describe('flat vs effective comparison', () => {
  it('flat 12%/yr over a year is about 21.5%/yr effective', () => {
    const eff = flatToEffective(12, 12);
    expect(eff).toBeGreaterThan(21.4);
    expect(eff).toBeLessThan(21.6);
    // Paying the flat instalment at that effective rate settles the loan.
    const check = calcLoan({ amount: 10_000_000, months: 12, rate: eff, ratePer: 'year', method: 'annuity' });
    expect(check.monthly).toBeCloseTo(933_333.33, 0);
  });
  it('compare gives both methods and the difference', () => {
    const r = calcLoan({ amount: 10_000_000, months: 12, rate: 12, ratePer: 'year', method: 'flat' });
    expect(r.compare.flat.totalInterest).toBeCloseTo(1_200_000, 6);
    expect(r.compare.annuity.totalInterest).toBeCloseTo(661_854.62, 1);
    expect(r.compare.flatEffectiveRate).toBeCloseTo(flatToEffective(12, 12), 10);
  });
  it('zero interest is just principal / months', () => {
    expect(calcLoan({ amount: 1_200_000, months: 12, rate: 0, ratePer: 'year', method: 'annuity' }).monthly).toBe(100_000);
    expect(flatToEffective(0, 12)).toBe(0);
  });
});

describe('down payment and admin fee', () => {
  it('DP reduces the loan; admin fee adds to the total cost', () => {
    const r = calcLoan({ amount: 100_000_000, dpPct: 20, adminFee: 500_000, months: 24, rate: 1, ratePer: 'month', method: 'flat' });
    expect(r.dp).toBe(20_000_000);
    expect(r.principal).toBe(80_000_000);
    expect(r.totalInterest).toBeCloseTo(80_000_000 * 0.01 * 24, 4);
    expect(r.totalCost).toBeCloseTo(20_000_000 + 500_000 + r.totalPaid, 4);
  });
  it('nothing to borrow gives an empty result', () => {
    const r = calcLoan({ amount: 0, months: 12, rate: 10, ratePer: 'year', method: 'annuity' });
    expect(r.monthly).toBe(0);
    expect(r.schedule).toEqual([]);
  });
});
