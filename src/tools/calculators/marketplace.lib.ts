/**
 * Seller fees and profit on Shopee, Tokopedia and TikTok Shop. Pure.
 *
 * The default rates are examples for ordinary (non-Mall) shops, copied from the
 * public seller-centre pages in SOURCES on CHECKED. Marketplaces change them
 * often, so every number is editable in the UI. All rates include VAT, and
 * percentage fees are charged on the item price after the seller's own discount.
 */
export type Platform = 'shopee' | 'tokopedia' | 'tiktok';
export const PLATFORMS: Platform[] = ['shopee', 'tokopedia', 'tiktok'];
export const PLATFORM_NAMES: Record<Platform, string> = { shopee: 'Shopee', tokopedia: 'Tokopedia', tiktok: 'TikTok Shop' };

/** The day the default rates were read from the official pages. */
export const CHECKED = '2026-12-25';

export interface FeeLine {
  id: string;
  kind: 'percent' | 'fixed';
  /** Percent of the discounted item price. */
  rate: number;
  /** Most a percentage fee can cost per item, in rupiah; 0 means no cap. */
  cap: number;
  /** Rupiah per order, for fixed fees. */
  amount: number;
  enabled: boolean;
}
export type Fees = Record<Platform, FeeLine[]>;

export interface OrderInput {
  /** Per item. */
  price: number;
  cost: number;
  /** Per order. */
  packaging: number;
  qty: number;
  voucherType: 'rp' | 'percent';
  /** Seller-paid discount or voucher per item, in rupiah or percent. */
  voucher: number;
  /** Ad spend per item sold. */
  ads: number;
  affiliatePct: number;
}

export interface PlatformResult {
  /** What the buyer pays for the goods: price after the seller's voucher × quantity. */
  sales: number;
  lines: { id: string; amount: number }[];
  affiliate: number;
  /** Marketplace fees plus affiliate commission. */
  fees: number;
  payout: number;
  /** Goods, packaging and ads. */
  costs: number;
  profit: number;
  /** Profit ÷ sales, or null when there are no sales. */
  margin: number | null;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Item price after the seller's own discount: what the fees are charged on. */
export function priceAfterVoucher(o: OrderInput): number {
  const off = o.voucherType === 'percent' ? (o.price * clamp(o.voucher, 0, 100)) / 100 : o.voucher;
  return Math.max(0, o.price - off);
}

const percentFee = (l: FeeLine, base: number) => {
  const fee = (base * l.rate) / 100;
  return l.cap > 0 ? Math.min(fee, l.cap) : fee;
};

export function calcPlatform(o: OrderInput, fees: FeeLine[]): PlatformResult {
  const base = priceAfterVoucher(o);
  const sales = base * o.qty;
  const lines = fees.filter(l => l.enabled).map(l => ({
    id: l.id, amount: l.kind === 'fixed' ? l.amount : percentFee(l, base) * o.qty,
  }));
  const affiliate = (sales * o.affiliatePct) / 100;
  const total = lines.reduce((s, l) => s + l.amount, 0) + affiliate;
  const payout = sales - total;
  const costs = o.cost * o.qty + o.packaging + o.ads * o.qty;
  const profit = payout - costs;
  return { sales, lines, affiliate, fees: total, payout, costs, profit, margin: sales > 0 ? profit / sales : null };
}

/**
 * Lowest whole-rupiah list price that gives at least `marginPct` profit on sales
 * (0 = break even), or null when no price can.
 *
 * Profit minus the target is piecewise linear in the discounted price and only
 * gets steeper, because each fee stops growing at its cap. So it crosses zero at
 * most once on the way up: walk the caps in order and solve the segment it is in.
 */
export function priceForMargin(o: OrderInput, fees: FeeLine[], marginPct: number): number | null {
  const pct = fees.filter(l => l.enabled && l.kind === 'percent' && l.rate > 0);
  const perOrder = fees.filter(l => l.enabled && l.kind === 'fixed').reduce((s, l) => s + l.amount, 0);
  const keep = o.voucherType === 'percent' ? 1 - clamp(o.voucher, 0, 100) / 100 : 1;
  if (keep <= 0 || o.qty <= 0) return null;
  // Per item: what the discounted price has to cover.
  let constant = o.cost + o.ads + (o.packaging + perOrder) / o.qty;
  let slope = 1 - (o.affiliatePct + marginPct) / 100 - pct.reduce((s, l) => s + l.rate / 100, 0);
  const caps = pct.filter(l => l.cap > 0).map(l => ({ at: (l.cap / l.rate) * 100, l })).sort((a, b) => a.at - b.at);
  let base: number | null = null;
  for (let i = 0; i <= caps.length; i++) {
    const end = caps[i]?.at ?? Infinity;
    if (slope > 1e-9 && constant / slope <= end) { base = constant / slope; break; }
    if (i < caps.length) { slope += caps[i].l.rate / 100; constant += caps[i].l.cap; }
  }
  if (base === null) return null;
  let price = Math.ceil((o.voucherType === 'percent' ? base / keep : base + o.voucher) - 1e-6);
  const ok = (p: number) => {
    const r = calcPlatform({ ...o, price: p }, fees);
    return r.profit - (marginPct / 100) * r.sales >= -1e-6;
  };
  // Absorb floating-point error around the whole rupiah.
  for (let i = 0; i < 3 && !ok(price); i++) price++;
  return price;
}

/** Rates that depend on what is sold: [Shopee admin, Shopee Gratis Ongkir XTRA, Tokopedia/TikTok commission, dynamic commission]. */
export const CATEGORIES: { id: string; rates: [number, number, number, number] }[] = [
  { id: 'womens-clothing', rates: [8.25, 9, 9.25, 8] },
  { id: 'shoes', rates: [9, 10.5, 10, 8] },
  { id: 'bags', rates: [9, 11, 10, 8] },
  { id: 'skincare', rates: [8.25, 9, 9.25, 7] },
  { id: 'snacks', rates: [10, 9.5, 10, 6.5] },
  { id: 'phones', rates: [5.25, 1.5, 4.75, 3] },
];

const SHOPEE = 'https://seller.shopee.co.id/edu/article/';
const TOKO = 'https://seller-id.tokopedia.com/university/essay?knowledge_id=';
const TOKO_SOURCES: Record<string, string> = {
  commission: `${TOKO}5411650459305729`,
  dynamic: `${TOKO}6385751723132688`,
  processing: `${TOKO}2767365667784464`,
  logistics: `${TOKO}3039885401655041`,
  growth: `${TOKO}7753828090824449`,
  mall: `${TOKO}7868735055857409`,
  preorder: `${TOKO}5411650459305729`,
};
/** Official page each default comes from. Tokopedia and TikTok Shop share one seller centre and one fee table. */
export const SOURCES: Record<Platform, Record<string, string>> = {
  shopee: {
    admin: `${SHOPEE}15965`,
    processing: `${SHOPEE}25787`,
    xtra: `${SHOPEE}7216`,
    promo: `${SHOPEE}2038`,
    mall: `${SHOPEE}3489`,
    preorder: `${SHOPEE}3489`,
  },
  tokopedia: TOKO_SOURCES,
  tiktok: TOKO_SOURCES,
};
/** The overview page of all seller fees, per platform. */
export const OVERVIEW: Record<Platform, string> = { shopee: `${SHOPEE}3489`, tokopedia: TOKO_SOURCES.growth, tiktok: TOKO_SOURCES.growth };

const percent = (id: string, rate: number, cap = 0, enabled = true): FeeLine => ({ id, kind: 'percent', rate, cap, amount: 0, enabled });
const fixed = (id: string, amount: number): FeeLine => ({ id, kind: 'fixed', rate: 0, cap: 0, amount, enabled: true });

export function defaultFees(category: string): Fees {
  const [admin, xtra, commission, dynamic] = (CATEGORIES.find(c => c.id === category) ?? CATEGORIES[0]).rates;
  const toko = (): FeeLine[] => [
    percent('commission', commission),
    percent('dynamic', dynamic, 60_000),
    fixed('processing', 1250),
    fixed('logistics', 990), // Java outside Jakarta, up to 1 kg; Rp540–5.060 elsewhere
    percent('growth', 4, 0, false),
    percent('mall', 1.8, 50_000, false),
    percent('preorder', 3, 0, false),
    percent('other', 0, 0, false),
  ];
  return {
    shopee: [
      percent('admin', admin),
      fixed('processing', 1250),
      percent('xtra', xtra, 60_000, false),
      percent('promo', 4.5, 60_000, false),
      percent('mall', 1.8, 50_000, false),
      percent('preorder', 3, 0, false),
      percent('other', 0, 0, false),
    ],
    tokopedia: toko(),
    tiktok: toko(),
  };
}

const BY_CATEGORY = ['admin', 'xtra', 'commission', 'dynamic'];

/** Swap in a category's example rates, leaving every other edited fee alone. */
export function applyCategory(fees: Fees, category: string): Fees {
  const d = defaultFees(category);
  const out = {} as Fees;
  for (const p of PLATFORMS) {
    out[p] = fees[p].map(l => (BY_CATEGORY.includes(l.id) ? { ...l, rate: d[p].find(x => x.id === l.id)!.rate } : l));
  }
  return out;
}

export interface SavedState { category: string; input: OrderInput; targetMargin: number; fees: Fees }

export const defaultState = (): SavedState => ({
  category: CATEGORIES[0].id,
  input: { price: 100_000, cost: 50_000, packaging: 2_000, qty: 1, voucherType: 'rp', voucher: 0, ads: 0, affiliatePct: 0 },
  targetMargin: 20,
  fees: defaultFees(CATEGORIES[0].id),
});

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback);

/** Read saved state back, keeping what is valid and falling back to the defaults for the rest. */
export function sanitizeState(raw: unknown): SavedState {
  const d = defaultState(), r = record(raw), i = record(r.input), f = record(r.fees);
  const category = CATEGORIES.some(c => c.id === r.category) ? (r.category as string) : d.category;
  const base = defaultFees(category);
  const fees = {} as Fees;
  for (const p of PLATFORMS) {
    const saved = Array.isArray(f[p]) ? (f[p] as unknown[]).map(record) : [];
    fees[p] = base[p].map(l => {
      const s = saved.find(x => x.id === l.id);
      return s ? { ...l, rate: num(s.rate, l.rate), cap: num(s.cap, l.cap), amount: num(s.amount, l.amount), enabled: typeof s.enabled === 'boolean' ? s.enabled : l.enabled } : l;
    });
  }
  return {
    category, fees, targetMargin: num(r.targetMargin, d.targetMargin),
    input: {
      price: num(i.price, d.input.price), cost: num(i.cost, d.input.cost), packaging: num(i.packaging, d.input.packaging),
      qty: Math.max(1, Math.floor(num(i.qty, d.input.qty))), voucherType: i.voucherType === 'percent' ? 'percent' : 'rp',
      voucher: num(i.voucher, d.input.voucher), ads: num(i.ads, d.input.ads), affiliatePct: num(i.affiliatePct, d.input.affiliatePct),
    },
  };
}
