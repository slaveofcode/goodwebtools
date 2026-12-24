import { describe, it, expect } from 'vitest';
import { calcDiscount, freeItems, parsePercent } from './discount.lib';

describe('stacked percentage discounts', () => {
  it('50% + 20% is 60% off, not 70%', () => {
    const r = calcDiscount({ price: 100_000, discounts: [50, 20] });
    expect(r.steps.map(s => s.after)).toEqual([50_000, 40_000]);
    expect(r.steps.map(s => s.amount)).toEqual([50_000, 10_000]);
    expect(r.net).toBe(40_000);
    expect(r.savings).toBe(60_000);
    expect(r.effectivePct).toBeCloseTo(60, 10);
  });
  it('a single discount', () => {
    expect(calcDiscount({ price: 249_000, discounts: [30] }).net).toBe(174_300);
  });
  it('ignores empty and clamps to 0–100%', () => {
    expect(calcDiscount({ price: 10_000, discounts: [0, 150] }).net).toBe(0);
    expect(calcDiscount({ price: 10_000, discounts: [-10] }).net).toBe(10_000);
  });
});

describe('fixed-amount discount', () => {
  it('comes off after the percentages', () => {
    const r = calcDiscount({ price: 200_000, discounts: [10], fixed: 25_000 });
    expect(r.net).toBe(155_000);
    expect(r.effectivePct).toBeCloseTo(22.5, 10);
  });
  it('never goes below zero', () => {
    expect(calcDiscount({ price: 20_000, fixed: 50_000 }).net).toBe(0);
  });
});

describe('buy X get Y free', () => {
  it('counts free items per full group and in a partial group', () => {
    expect(freeItems(3, 2, 1)).toBe(1);
    expect(freeItems(5, 2, 1)).toBe(1);
    expect(freeItems(6, 2, 1)).toBe(2);
    expect(freeItems(1, 1, 1)).toBe(0);
    expect(freeItems(2, 1, 1)).toBe(1);
    expect(freeItems(3, 1, 2)).toBe(2);
    expect(freeItems(2, 1, 2)).toBe(1); // buy 1, the 2nd is one of the free ones
    expect(freeItems(4, 0, 1)).toBe(0);
  });
  it('buy 2 get 1 on three Rp30.000 items costs Rp60.000', () => {
    const r = calcDiscount({ price: 30_000, quantity: 3, buy: 2, get: 1 });
    expect(r.original).toBe(90_000);
    expect(r.free).toBe(1);
    expect(r.net).toBe(60_000);
    expect(r.effectivePct).toBeCloseTo(100 / 3, 10);
    expect(r.perItem).toBe(20_000);
  });
});

describe('PPN, as in the PPN & PPh calculator (tax.lib computePpn)', () => {
  it('adds 11% on the discounted price', () => {
    const r = calcDiscount({ price: 100_000, discounts: [50, 20], ppnRate: 11 });
    expect(r.ppn).toBe(4_400);
    expect(r.total).toBe(44_400);
    expect(r.savings).toBe(60_000);
  });
  it('adds 12%', () => {
    expect(calcDiscount({ price: 100_000, ppnRate: 12 }).total).toBe(112_000);
  });
  it('no PPN by default', () => {
    const r = calcDiscount({ price: 100_000 });
    expect(r.ppn).toBe(0);
    expect(r.total).toBe(100_000);
  });
});

describe('parsePercent', () => {
  it('reads comma or dot decimals and a trailing %', () => {
    expect(parsePercent('12,5')).toBe(12.5);
    expect(parsePercent('12.5%')).toBe(12.5);
    expect(parsePercent('')).toBe(0);
  });
});
