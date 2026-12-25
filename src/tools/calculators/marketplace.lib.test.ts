import { describe, it, expect } from 'vitest';
import {
  defaultFees, applyCategory, calcPlatform, priceForMargin, sanitizeState, defaultState, PLATFORMS, CATEGORIES, SOURCES,
  type FeeLine, type OrderInput,
} from './marketplace.lib';

const input = (o: Partial<OrderInput> = {}): OrderInput => ({
  price: 100_000, cost: 50_000, packaging: 2_000, qty: 1, voucherType: 'rp', voucher: 0, ads: 0, affiliatePct: 0, ...o,
});
const pct = (rate: number, cap = 0, id = 'admin'): FeeLine => ({ id, kind: 'percent', rate, cap, amount: 0, enabled: true });
const fix = (amount: number, id = 'processing'): FeeLine => ({ id, kind: 'fixed', rate: 0, cap: 0, amount, enabled: true });

describe('calcPlatform', () => {
  it('adds up a plain order', () => {
    const r = calcPlatform(input(), [pct(8.25), fix(1250)]);
    expect(r.sales).toBe(100_000);
    expect(r.lines.map(l => l.amount)).toEqual([8250, 1250]);
    expect(r.payout).toBe(90_500);
    expect(r.profit).toBe(38_500);
    expect(r.margin).toBeCloseTo(0.385);
  });
  it('charges fees on the price after the seller voucher', () => {
    expect(calcPlatform(input({ voucher: 10_000 }), [pct(10)]).lines[0].amount).toBe(9000);
    expect(calcPlatform(input({ voucherType: 'percent', voucher: 20 }), [pct(10)]).lines[0].amount).toBe(8000);
  });
  it('caps percentage fees per item, not per order (official laptop example)', () => {
    // Seller centre example: a Rp20.000.000 laptop at 4% is charged Rp60.000, shoes at Rp500.000 × 8% Rp40.000.
    expect(calcPlatform(input({ price: 20_000_000 }), [pct(4, 60_000)]).lines[0].amount).toBe(60_000);
    expect(calcPlatform(input({ price: 20_000_000, qty: 3 }), [pct(4, 60_000)]).lines[0].amount).toBe(180_000);
    expect(calcPlatform(input({ price: 500_000 }), [pct(8, 60_000)]).lines[0].amount).toBe(40_000);
  });
  it('charges fixed fees and packaging once per order, cost and ads per item', () => {
    const r = calcPlatform(input({ qty: 3, ads: 1000 }), [fix(1250)]);
    expect(r.payout).toBe(300_000 - 1250);
    expect(r.profit).toBe(300_000 - 1250 - 150_000 - 2_000 - 3_000);
  });
  it('takes the affiliate commission off the payout', () => {
    const r = calcPlatform(input({ affiliatePct: 5 }), []);
    expect(r.affiliate).toBe(5000);
    expect(r.payout).toBe(95_000);
  });
  it('skips lines that are switched off, and survives zero and oversized vouchers', () => {
    expect(calcPlatform(input(), [{ ...pct(8), enabled: false }]).lines).toEqual([]);
    const r = calcPlatform(input({ voucher: 500_000 }), [pct(8)]);
    expect(r.sales).toBe(0);
    expect(r.margin).toBeNull();
  });
});

describe('priceForMargin', () => {
  const near = (o: OrderInput, fees: FeeLine[], m: number) => {
    const p = priceForMargin(o, fees, m)!;
    expect(p).not.toBeNull();
    const at = calcPlatform({ ...o, price: p }, fees), below = calcPlatform({ ...o, price: p - 1 }, fees);
    expect(at.profit).toBeGreaterThanOrEqual((m / 100) * at.sales - 1e-6);
    expect(below.profit).toBeLessThan((m / 100) * below.sales);
  };
  it('finds the lowest whole-rupiah price: no caps, caps, vouchers, quantities', () => {
    const fees = [pct(8.25), pct(8, 60_000, 'dynamic'), pct(9, 40_000, 'xtra'), fix(1250)];
    for (const cost of [5_000, 50_000, 700_000, 9_000_000])
      for (const m of [0, 20, 45])
        for (const v of [{ voucher: 0 }, { voucher: 7_500 }, { voucherType: 'percent' as const, voucher: 12.5 }])
          for (const qty of [1, 4]) near(input({ cost, qty, ads: 300, affiliatePct: 3, ...v }), fees, m);
  });
  it('solves by hand: 50.000 cost, 10% fee, 1.250 fixed, 20% margin', () => {
    // b(1 − 0.1 − 0.2) = 53.250 → 76.071,4 → 76.072
    expect(priceForMargin(input(), [pct(10), fix(1250)], 20)).toBe(76_072);
  });
  it('still finds a price when only the cap makes the margin possible', () => {
    // 60% + 50% > 100%, but the fee stops at Rp10.000.
    near(input(), [pct(60, 10_000)], 50);
  });
  it('returns null when no price can reach it', () => {
    expect(priceForMargin(input(), [pct(60)], 50)).toBeNull();
    expect(priceForMargin(input({ voucherType: 'percent', voucher: 100 }), [], 10)).toBeNull();
  });
});

describe('defaults', () => {
  const line = (p: 'shopee' | 'tokopedia' | 'tiktok', id: string, cat = 'womens-clothing') => defaultFees(cat)[p].find(l => l.id === id)!;
  it('match the official pages checked on 25 December 2026', () => {
    expect(line('shopee', 'admin').rate).toBe(8.25);
    expect(line('shopee', 'admin').cap).toBe(0);
    expect(line('shopee', 'processing').amount).toBe(1250);
    expect(line('shopee', 'xtra')).toMatchObject({ rate: 9, cap: 60_000, enabled: false });
    expect(line('shopee', 'promo')).toMatchObject({ rate: 4.5, cap: 60_000, enabled: false });
    for (const p of ['tokopedia', 'tiktok'] as const) {
      expect(line(p, 'commission').rate).toBe(9.25);
      expect(line(p, 'dynamic')).toMatchObject({ rate: 8, cap: 60_000, enabled: true });
      expect(line(p, 'processing').amount).toBe(1250);
      expect(line(p, 'logistics').amount).toBe(990);
    }
    expect(line('shopee', 'admin', 'phones').rate).toBe(5.25);
    expect(line('tiktok', 'commission', 'phones').rate).toBe(4.75);
  });
  it('every default fee line names an official https source', () => {
    for (const c of CATEGORIES) for (const p of PLATFORMS) for (const l of defaultFees(c.id)[p]) {
      if (l.id === 'other') continue;
      const s = SOURCES[p][l.id];
      expect(s, `${p}/${l.id}`).toMatch(/^https:\/\/(seller\.shopee\.co\.id|seller-id\.tokopedia\.com)\//);
    }
  });
  it('changing category only replaces the category rates', () => {
    const f = defaultFees('womens-clothing');
    f.shopee.find(l => l.id === 'processing')!.amount = 2000;
    const g = applyCategory(f, 'phones');
    expect(g.shopee.find(l => l.id === 'admin')!.rate).toBe(5.25);
    expect(g.shopee.find(l => l.id === 'processing')!.amount).toBe(2000);
    expect(f.shopee.find(l => l.id === 'admin')!.rate).toBe(8.25);
  });
});

describe('sanitizeState', () => {
  it('returns the defaults for junk', () => {
    for (const junk of [null, 5, 'x', {}, { fees: { shopee: 'no' }, input: [] }]) expect(sanitizeState(junk)).toEqual(defaultState());
  });
  it('keeps saved numbers and drops broken ones', () => {
    const s = defaultState();
    s.fees.shopee[0].rate = 7; s.input.price = 123;
    const r = sanitizeState(JSON.parse(JSON.stringify({ ...s, input: { ...s.input, qty: 'NaN', cost: -5 } })));
    expect(r.fees.shopee[0].rate).toBe(7);
    expect(r.input.price).toBe(123);
    expect(r.input.qty).toBe(1);
    expect(r.input.cost).toBe(defaultState().input.cost);
  });
});
