import { describe, it, expect } from 'vitest';
import { calcSpt, calcUmkm, positionCost, type Employer } from './spt.lib';

const job = (p: Partial<Employer> = {}): Employer => ({ id: 1, gross: 120_000_000, months: 12, pension: 0, withheld: 0, ...p });
const base = { otherNet: 0, zakat: 0, status: 'TK/0' as const, jointWife: false, otherCredit: 0, instalments: 0 };

describe('annual income tax (employee)', () => {
  it('Rp120 million a year, TK/0: PKP 60 million, tax 3 million', () => {
    const r = calcSpt({ ...base, employers: [job({ withheld: 3_000_000 })] });
    expect(r.positionCost).toBe(6_000_000);
    expect(r.pkp).toBe(60_000_000);
    expect(r.tax).toBe(3_000_000);
    expect(r.balance).toBe(0);
  });
  it('the two higher layers', () => {
    // 306 − 6 = 300; − 54 = 246 → 3 + 15% × 186 = 30.9 million
    expect(calcSpt({ ...base, employers: [job({ gross: 306_000_000 })] }).tax).toBe(30_900_000);
  });
  it('position cost is capped at Rp500,000 for each month worked, per employer', () => {
    expect(positionCost(120_000_000, 6)).toBe(3_000_000);
    expect(positionCost(60_000_000, 12)).toBe(3_000_000);
    expect(positionCost(240_000_000, 12)).toBe(6_000_000);
  });
  it('changing jobs gives underpaid tax because PTKP was used twice', () => {
    // Each employer: 60 − 3 = 57; − 54 = 3 → 150,000 withheld. Together: 114 − 54 = 60 → 3,000,000.
    const half = job({ gross: 60_000_000, months: 6, withheld: 150_000 });
    const r = calcSpt({ ...base, employers: [half, { ...half, id: 2 }] });
    expect(r.tax).toBe(3_000_000);
    expect(r.balance).toBe(2_700_000);
  });
  it('shows an overpayment as negative and counts every credit', () => {
    const r = calcSpt({ ...base, employers: [job({ withheld: 2_500_000 })], otherCredit: 400_000, instalments: 600_000 });
    expect(r.credits).toBe(3_500_000);
    expect(r.balance).toBe(-500_000);
  });
  it('subtracts pension, zakat and PTKP, and rounds PKP down to thousands', () => {
    const r = calcSpt({ ...base, status: 'K/1', employers: [job({ gross: 100_000_999, pension: 3_000_000 })], zakat: 2_000_000 });
    expect(r.ptkp).toBe(63_000_000);
    expect(r.pkp).toBe(27_000_000); // 100,000,999 − 5,000,050 − 3,000,000 − 2,000,000 − 63,000,000 = 27,000,949
    expect(r.tax).toBe(1_350_000);
  });
  it('a joint wife adds another Rp54 million', () => {
    expect(calcSpt({ ...base, status: 'K/0', jointWife: true, employers: [job()] }).ptkp).toBe(112_500_000);
    expect(calcSpt({ ...base, status: 'TK/0', jointWife: true, employers: [job()] }).ptkp).toBe(54_000_000);
  });
  it('is zero for no income', () => {
    const r = calcSpt({ ...base, employers: [job({ gross: NaN, months: NaN, pension: -1, withheld: NaN })] });
    expect([r.tax, r.balance, r.net]).toEqual([0, 0, 0]);
  });
});

describe('final 0.5% for small business', () => {
  it('taxes only turnover above Rp500 million', () => {
    const r = calcUmkm(Array(12).fill(60_000_000), true);
    expect(r.turnover).toBe(720_000_000);
    expect(r.tax).toBe(1_100_000);
    expect(r.rows[7]).toEqual({ turnover: 60_000_000, taxable: 0, tax: 0 });
    expect(r.rows[8]).toEqual({ turnover: 60_000_000, taxable: 40_000_000, tax: 200_000 });
  });
  it('taxes everything for a company or cooperative', () => {
    expect(calcUmkm(Array(12).fill(60_000_000), false).tax).toBe(3_600_000);
  });
  it('flags turnover above Rp4.8 billion', () => {
    expect(calcUmkm(Array(12).fill(400_000_000), true).overLimit).toBe(false);
    expect(calcUmkm(Array(12).fill(400_000_001), true).overLimit).toBe(true);
    expect(calcUmkm([NaN, -5], true).tax).toBe(0);
  });
});
