import { describe, it, expect } from 'vitest';
import { monthsLate, daysLate, swdFine, pkbFromNjkb, finePct, FINE_RULES, SWDKLLJ, calcVehicleTax } from './pkb.lib';

const base = { pkb: 500_000, opsen: 0, swdBase: 32_000, card: 3_000, extra: 0, rule: FINE_RULES.pp35 };

describe('vehicle tax', () => {
  it('counts part of a month as a whole month', () => {
    expect(monthsLate('2026-01-10', '2026-01-10')).toBe(0);
    expect(monthsLate('2026-01-10', '2026-01-11')).toBe(1);
    expect(monthsLate('2026-01-10', '2026-02-10')).toBe(1);
    expect(monthsLate('2026-01-10', '2026-02-11')).toBe(2);
    expect(monthsLate('2025-11-30', '2026-02-28')).toBe(3);
    expect(monthsLate('2026-01-10', '2025-12-01')).toBe(0);
    expect(daysLate('2026-01-10', '2026-04-10')).toBe(90);
  });
  it('SWDKLLJ fine steps of PMK 16/2017, at most Rp100,000', () => {
    expect([0, 1, 90, 91, 180, 181, 270, 271].map(d => swdFine(32_000, d))).toEqual([0, 8_000, 8_000, 16_000, 16_000, 24_000, 24_000, 32_000]);
    expect(swdFine(140_000, 400)).toBe(100_000);
    expect(SWDKLLJ.find(v => v.id === 'motor')?.amount).toBe(32_000);
    expect(SWDKLLJ.find(v => v.id === 'car')?.amount).toBe(140_000);
  });
  it('works out PKB and opsen from the selling value', () => {
    expect(pkbFromNjkb(200_000_000, 1, 2, 0)).toEqual({ pkb: 4_000_000, opsen: 0 });
    expect(pkbFromNjkb(100_000_000, 1.05, 1.12, 66)).toEqual({ pkb: 1_176_000, opsen: 776_160 });
  });
  it('knows the common fine rules', () => {
    expect(finePct(FINE_RULES.pp35, 3)).toBeCloseTo(3);
    expect(finePct(FINE_RULES.pp35, 40)).toBeCloseTo(24);
    expect(finePct(FINE_RULES.two, 3)).toBeCloseTo(6);
    expect(finePct(FINE_RULES.year25, 6)).toBeCloseTo(12.5);
    expect(finePct(FINE_RULES.year25, 30)).toBeCloseTo(25);
    expect(finePct(FINE_RULES.first25, 1)).toBeCloseTo(25);
    expect(finePct(FINE_RULES.first25, 3)).toBeCloseTo(29);
    expect(finePct(FINE_RULES.pp35, 0)).toBe(0);
  });
  it('on time: only the tax', () => {
    const r = calcVehicleTax({ ...base, due: '2027-05-01', pay: '2027-04-01' });
    expect(r.rows).toHaveLength(1);
    expect(r.total).toBe(535_000);
  });
  it('three months late at 1% a month', () => {
    const r = calcVehicleTax({ ...base, opsen: 330_000, due: '2026-01-10', pay: '2026-04-05' });
    // 1% × 3 × (500,000 + 330,000) = 24,900; SWDKLLJ 85 days → 25% × 32,000 = 8,000
    expect(r.rows[0]).toMatchObject({ months: 3, fine: 24_900, swdFine: 8_000 });
    expect(r.total).toBe(830_000 + 35_000 + 24_900 + 8_000);
  });
  it('one year late with the 25% rule matches the published example of Rp125,000 + Rp32,000', () => {
    const r = calcVehicleTax({ ...base, rule: FINE_RULES.year25, due: '2025-03-01', pay: '2026-02-28' });
    expect(r.rows[0].fine + r.rows[0].swdFine).toBe(157_000);
  });
  it('adds every missed year with its own fine', () => {
    const r = calcVehicleTax({ ...base, due: '2024-06-15', pay: '2026-08-01' });
    expect(r.rows.map(x => [x.due, x.months])).toEqual([['2024-06-15', 26], ['2025-06-15', 14], ['2026-06-15', 2]]);
    expect(r.rows.map(x => x.fine)).toEqual([120_000, 70_000, 10_000]);
  });
  it('handles 29 February, bad dates and silly numbers', () => {
    expect(calcVehicleTax({ ...base, due: '2024-02-29', pay: '2025-03-01' }).rows.map(x => x.due)).toEqual(['2024-02-29', '2025-02-28']);
    expect(calcVehicleTax({ ...base, due: '', pay: '2025-03-01' }).rows).toEqual([]);
    expect(calcVehicleTax({ ...base, pkb: NaN, opsen: -4, due: '2026-01-01', pay: '2026-01-01' }).total).toBe(35_000);
    expect(calcVehicleTax({ ...base, due: '1950-01-01', pay: '2026-01-01' })).toMatchObject({ clipped: true });
  });
});
