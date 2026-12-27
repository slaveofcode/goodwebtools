/**
 * Split a restaurant bill: items shared by some, a discount, service, tax and other
 * costs, exact to the rupiah, and who pays whom. Pure.
 */
import { rupiah } from './money.lib';
import { clamp, pos } from './calc-num';

export interface Person { id: string; name: string }
/** `by` empty = everyone shares it. */
export interface Item { id: string; name: string; price: number; qty: number; by: string[] }
export interface Bill {
  people: Person[];
  items: Item[];
  discountType: 'rp' | 'pct';
  discount: number;
  service: number;
  tax: number;
  /** Tax is charged on service too. */
  taxOnService: boolean;
  /** Delivery, parking, tip: split equally. */
  other: number;
  /** Total printed on the receipt; 0 = use the calculated total. */
  receipt: number;
  /** Person who paid everything, or '' when several paid (see `paid`). */
  payer: string;
  paid: Record<string, number>;
}
export interface Transfer { from: string; to: string; amount: number }
export interface Share { id: string; items: number; total: number }
export interface BillResult { subtotal: number; discount: number; service: number; tax: number; other: number; difference: number; total: number; shares: Share[]; unpaid: number; transfers: Transfer[] }

/** Divide a whole amount by weights without losing a rupiah (largest remainder first). */
export function apportion(total: number, weights: number[]): number[] {
  if (!weights.length) return [];
  const sum = weights.reduce((s, w) => s + w, 0);
  const w = sum > 0 ? weights : weights.map(() => 1), all = sum > 0 ? sum : weights.length;
  const exact = w.map(x => (total * x) / all);
  const out = exact.map(Math.floor);
  const order = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  let left = total - out.reduce((s, x) => s + x, 0);
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k].i]++;
  return out;
}

/** Balances (paid − share) to transfers: the biggest debt goes to the biggest credit first. */
export function settle(balance: Record<string, number>): Transfer[] {
  const left = Object.entries(balance).map(([id, v]) => ({ id, v }));
  const out: Transfer[] = [];
  for (;;) {
    const from = left.reduce((a, b) => (b.v < a.v ? b : a), { id: '', v: 0 });
    const to = left.reduce((a, b) => (b.v > a.v ? b : a), { id: '', v: 0 });
    const amount = Math.min(-from.v, to.v);
    if (!(amount > 0)) return out;
    out.push({ from: from.id, to: to.id, amount });
    from.v += amount; to.v -= amount;
  }
}

export function calcBill(b: Bill): BillResult {
  const ids = b.people.map(p => p.id);
  const weights = Object.fromEntries(ids.map(id => [id, 0])) as Record<string, number>;
  let subtotal = 0;
  for (const it of b.items) {
    const cost = Math.round(pos(it.price) * Math.floor(pos(it.qty)));
    const by = it.by.filter(id => ids.includes(id));
    const who = by.length ? by : ids;
    subtotal += cost;
    for (const id of who) weights[id] += cost / who.length;
  }
  const discount = Math.min(subtotal, Math.round(b.discountType === 'pct' ? (subtotal * clamp(b.discount, 0, 100)) / 100 : pos(b.discount)));
  const net = subtotal - discount;
  const service = Math.round((net * clamp(b.service, 0, 100)) / 100);
  const tax = Math.round(((net + (b.taxOnService ? service : 0)) * clamp(b.tax, 0, 100)) / 100);
  const other = Math.round(pos(b.other));
  const calculated = net + service + tax + other;
  const total = Math.round(pos(b.receipt)) || calculated;
  // Other costs are equal for everyone; the rest follows what each person ordered.
  const equal = Math.min(other, total), n = ids.length;
  const rest = apportion(total - equal, ids.map(id => weights[id]));
  const same = apportion(equal, ids.map(() => 1));
  const shares = ids.map((id, i) => ({ id, items: Math.round(weights[id]), total: rest[i] + same[i] }));
  const paid = (id: string) => (b.payer && ids.includes(b.payer) ? (id === b.payer ? total : 0) : Math.round(pos(b.paid[id])));
  const unpaid = n ? total - ids.reduce((s, id) => s + paid(id), 0) : 0;
  const transfers = unpaid === 0 ? settle(Object.fromEntries(shares.map(s => [s.id, paid(s.id) - s.total]))) : [];
  return { subtotal, discount, service, tax, other, difference: total - calculated, total, shares, unpaid, transfers };
}

/** The result as a chat message (WhatsApp shows *text* in bold). */
export function billText(b: Bill, r: BillResult, lang: 'en' | 'id', title: string): string {
  const name = (id: string) => b.people.find(p => p.id === id)?.name.trim() || '?';
  const t = lang === 'id'
    ? { title: 'Patungan', total: 'Total', share: 'Bagian masing-masing', pay: 'Transfer' }
    : { title: 'Split bill', total: 'Total', share: 'Each share', pay: 'Who pays whom' };
  const lines = [`*${title.trim() || t.title}*`, `${t.total}: ${rupiah(r.total)}`, '', `*${t.share}*`, ...r.shares.map(s => `${name(s.id)}: ${rupiah(s.total)}`)];
  if (r.transfers.length) lines.push('', `*${t.pay}*`, ...r.transfers.map(x => `${name(x.from)} → ${name(x.to)}: ${rupiah(x.amount)}`));
  return lines.join('\n');
}
