import { describe, it, expect } from 'vitest';
import { calcBill, settle, apportion, billText, type Bill } from './splitbill.lib';

const people = [{ id: 'a', name: 'Ani' }, { id: 'b', name: 'Budi' }, { id: 'c', name: 'Citra' }];
const bill = (p: Partial<Bill> = {}): Bill => ({
  people, items: [], discountType: 'rp', discount: 0, service: 0, tax: 0, taxOnService: true, other: 0, receipt: 0, paid: {}, payer: 'a', ...p,
});
const item = (name: string, price: number, by: string[] = [], qty = 1) => ({ id: name, name, price, qty, by });
const sum = (r: ReturnType<typeof calcBill>) => r.shares.reduce((s, x) => s + x.total, 0);

describe('split bill', () => {
  it('splits exactly, to the last rupiah', () => {
    expect(apportion(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(apportion(10, [0, 0])).toEqual([5, 5]);
    const r = calcBill(bill({ items: [item('Pizza', 100_000)] }));
    expect(r.shares.map(s => s.total)).toEqual([33_334, 33_333, 33_333]);
    expect(sum(r)).toBe(100_000);
  });
  it('charges people only for what they shared, with service and tax on top', () => {
    const r = calcBill(bill({ items: [item('Steak', 100_000, ['a']), item('Teh', 10_000, ['b', 'c'], 2)], service: 5, tax: 10 }));
    // 120,000 + 5% = 126,000 + 10% = 138,600
    expect(r).toMatchObject({ subtotal: 120_000, service: 6_000, tax: 12_600, total: 138_600 });
    expect(r.shares.map(s => s.total)).toEqual([115_500, 11_550, 11_550]);
  });
  it('can leave service out of the tax base', () => {
    expect(calcBill(bill({ items: [item('x', 100_000)], service: 10, tax: 10, taxOnService: false })).total).toBe(120_000);
  });
  it('spreads a discount by what people ordered and other costs equally', () => {
    const r = calcBill(bill({ items: [item('x', 60_000, ['a']), item('y', 30_000, ['b'])], discountType: 'pct', discount: 50, other: 9_000 }));
    expect(r.total).toBe(54_000);
    expect(r.shares.map(s => s.total)).toEqual([33_000, 18_000, 3_000]);
  });
  it('never discounts below zero', () => {
    expect(calcBill(bill({ items: [item('x', 10_000)], discount: 50_000 })).total).toBe(0);
  });
  it('matches the total printed on the receipt', () => {
    const r = calcBill(bill({ items: [item('x', 33_333, ['a']), item('y', 33_333, ['b'])], tax: 10, receipt: 73_500 }));
    expect(r.total).toBe(73_500);
    expect(r.difference).toBe(73_500 - 73_333);
    expect(sum(r)).toBe(73_500);
  });
  it('stays exact for many odd bills', () => {
    for (let i = 1; i <= 200; i++) {
      const r = calcBill(bill({ items: [item('x', i * 7_919, ['a', 'b']), item('y', i * 1_237), item('z', i * 311, ['c'], 3)], service: 7.5, tax: 11, discount: i * 13, other: i }));
      expect(sum(r)).toBe(r.total);
    }
  });
  it('one payer: everyone else pays them back', () => {
    const r = calcBill(bill({ items: [item('x', 90_000)], payer: 'b' }));
    expect(r.transfers).toEqual([{ from: 'a', to: 'b', amount: 30_000 }, { from: 'c', to: 'b', amount: 30_000 }]);
  });
  it('several payers are settled with few transfers', () => {
    const r = calcBill(bill({ items: [item('x', 90_000)], payer: '', paid: { a: 70_000, b: 20_000 } }));
    expect(r.unpaid).toBe(0);
    expect(r.transfers).toEqual([{ from: 'c', to: 'a', amount: 30_000 }, { from: 'b', to: 'a', amount: 10_000 }]);
    expect(calcBill(bill({ items: [item('x', 90_000)], payer: '', paid: { a: 50_000 } }))).toMatchObject({ unpaid: 40_000, transfers: [] });
  });
  it('settles balances to zero', () => {
    expect(settle({ a: 0, b: 0 })).toEqual([]);
    expect(settle({ a: 50, b: -20, c: -30 })).toEqual([{ from: 'c', to: 'a', amount: 30 }, { from: 'b', to: 'a', amount: 20 }]);
  });
  it('ignores removed people and empty bills', () => {
    expect(calcBill(bill({ items: [item('x', 10_000, ['gone'])] })).shares.map(s => s.total)).toEqual([3_334, 3_333, 3_333]);
    expect(calcBill(bill()).total).toBe(0);
    expect(calcBill(bill({ people: [] })).shares).toEqual([]);
    expect(calcBill(bill({ items: [item('x', NaN)], tax: NaN })).total).toBe(0);
  });
  it('writes a chat message', () => {
    const b = bill({ items: [item('Pizza', 90_000)], payer: 'a' });
    const text = billText(b, calcBill(b), 'id', 'Makan siang');
    expect(text).toContain('*Makan siang*');
    expect(text).toContain('Total: Rp90.000');
    expect(text).toContain('Budi: Rp30.000');
    expect(text).toContain('Budi → Ani: Rp30.000');
  });
});
