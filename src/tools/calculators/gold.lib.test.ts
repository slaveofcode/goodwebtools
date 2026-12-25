import { describe, it, expect } from 'vitest';
import { KARATS, karatToPurity, purityToKarat, goldValue, buyback, nisabValue } from './gold.lib';

describe('karat ⇄ purity', () => {
  it('converts the usual karats', () => {
    expect(karatToPurity(24)).toBe(100);
    expect(karatToPurity(22)).toBeCloseTo(91.67, 2);
    expect(karatToPurity(18)).toBe(75);
    expect(karatToPurity(10)).toBeCloseTo(41.67, 2);
    expect(purityToKarat(75)).toBe(18);
    expect(purityToKarat(99.99)).toBeCloseTo(24, 1);
    expect(purityToKarat(58.5)).toBeCloseTo(14.04, 2);
  });
  it('lists 24K first and has no duplicates', () => {
    expect(KARATS[0]).toBe(24);
    expect(new Set(KARATS).size).toBe(KARATS.length);
    expect(KARATS).toEqual(expect.arrayContaining([24, 22, 18, 17, 16, 10]));
  });
});

describe('goldValue', () => {
  it('scales the 24K price by purity and weight', () => {
    expect(goldValue({ weight: 10, purity: 100, price24: 1_500_000 })).toEqual({ pureGrams: 10, pricePerGram: 1_500_000, value: 15_000_000 });
    const g18 = goldValue({ weight: 4, purity: karatToPurity(18), price24: 1_200_000 });
    expect(g18.pricePerGram).toBe(900_000);
    expect(g18.value).toBe(3_600_000);
    expect(g18.pureGrams).toBe(3);
  });
  it('treats bad input as zero', () => {
    expect(goldValue({ weight: -1, purity: 75, price24: 1_000_000 }).value).toBe(0);
    expect(goldValue({ weight: 1, purity: 150, price24: 1_000_000 }).value).toBe(1_000_000);
  });
});

describe('buyback', () => {
  it('works out gain, percentage and the yearly rate', () => {
    // Bought 10 g at Rp1,000,000 on 1 Jan 2024, sold at Rp1,210,000 on 1 Jan 2026 → 21% in 2 years = 10%/year.
    const r = buyback({ weight: 10, buyPrice: 1_000_000, sellPrice: 1_210_000, buyDate: '2024-01-01', sellDate: '2026-01-01' })!;
    expect(r.cost).toBe(10_000_000);
    expect(r.proceeds).toBe(12_100_000);
    expect(r.gain).toBe(2_100_000);
    expect(r.gainPct).toBeCloseTo(21, 6);
    expect(r.days).toBe(731);
    expect(r.yearlyPct).toBeCloseTo(10, 1);
  });
  it('shows a loss when the buyback price is lower (the spread)', () => {
    const r = buyback({ weight: 5, buyPrice: 1_400_000, sellPrice: 1_250_000, buyDate: '2026-12-01', sellDate: '2026-12-25' })!;
    expect(r.gain).toBe(-750_000);
    expect(r.gainPct).toBeCloseTo(-10.714, 2);
    expect(r.yearlyPct).toBeNull(); // under a year, an annualised rate would mislead
  });
  it('returns null without a cost or with the sale before the purchase', () => {
    expect(buyback({ weight: 0, buyPrice: 1, sellPrice: 1, buyDate: '2024-01-01', sellDate: '2025-01-01' })).toBeNull();
    expect(buyback({ weight: 1, buyPrice: 1, sellPrice: 1, buyDate: '2025-01-01', sellDate: '2024-01-01' })).toBeNull();
  });
});

describe('nisabValue', () => {
  it('is 85 g of gold at the given price', () => {
    expect(nisabValue(1_500_000)).toBe(127_500_000);
  });
});
