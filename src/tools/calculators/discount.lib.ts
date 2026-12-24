/**
 * Shop discount maths: stacked percentage discounts (50% + 20% = 60% off),
 * "buy X get Y free", a fixed-amount discount, and optional PPN on the result
 * (the same computePpn rule the PPN & PPh calculator uses). Pure.
 */
import { computePpn } from '@/tools/dev/tax.lib';

export interface DiscountInput {
  /** Price of one item. */
  price: number;
  quantity?: number;
  /** Percentage discounts applied one after another. */
  discounts?: number[];
  /** Rupiah taken off after the percentages (voucher, cashback). */
  fixed?: number;
  /** Buy `buy` get `get` free (same item). */
  buy?: number;
  get?: number;
  /** PPN rate in percent added on top of the discounted price (0 = none). */
  ppnRate?: number;
}

export interface DiscountStep { pct: number; amount: number; after: number }

export interface DiscountResult {
  original: number;
  free: number;
  freeValue: number;
  steps: DiscountStep[];
  fixed: number;
  /** Price after every discount, before PPN. */
  net: number;
  ppn: number;
  total: number;
  savings: number;
  effectivePct: number;
  /** Net price per item when buying `quantity`. */
  perItem: number;
}

const money = (v: number) => Math.round(v);
const clampPct = (p: number) => Math.min(100, Math.max(0, Number.isFinite(p) ? p : 0));

/** Free items when buying `qty` under "buy X get Y". A partial group still earns what it holds beyond X. */
export function freeItems(qty: number, buy: number, get: number): number {
  const q = Math.max(0, Math.floor(qty));
  const x = Math.max(0, Math.floor(buy));
  const y = Math.max(0, Math.floor(get));
  if (x <= 0 || y <= 0) return 0;
  const group = x + y;
  return Math.floor(q / group) * y + Math.max(0, (q % group) - x);
}

export function calcDiscount(i: DiscountInput): DiscountResult {
  const price = Math.max(0, i.price || 0);
  const qty = Math.max(1, Math.floor(i.quantity ?? 1));
  const original = money(price * qty);
  const free = freeItems(qty, i.buy ?? 0, i.get ?? 0);
  const freeValue = money(price * free);
  let running = original - freeValue;
  const steps: DiscountStep[] = [];
  for (const d of i.discounts ?? []) {
    const pct = clampPct(d);
    if (pct === 0) continue;
    const amount = money((running * pct) / 100);
    running -= amount;
    steps.push({ pct, amount, after: running });
  }
  const fixed = Math.min(running, Math.max(0, money(i.fixed ?? 0)));
  const net = running - fixed;
  const rate = Math.max(0, i.ppnRate ?? 0);
  const ppn = rate > 0 ? computePpn(net, rate / 100, false).ppn : 0;
  const savings = original - net;
  return {
    original, free, freeValue, steps, fixed, net, ppn, total: net + ppn, savings,
    effectivePct: original > 0 ? (savings / original) * 100 : 0,
    perItem: net / qty,
  };
}

/** "12,5", "12.5" or "12.5%" → 12.5. */
export function parsePercent(s: string): number {
  const n = Number(String(s ?? '').replace('%', '').replace(',', '.').trim() || '0');
  return Number.isFinite(n) ? n : 0;
}
