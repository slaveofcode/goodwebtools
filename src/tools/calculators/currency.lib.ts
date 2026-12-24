/**
 * Currency conversion on a single-base rate table (ECB reference rates, base EUR,
 * served by /api/fx). Any pair is a cross rate through the base. Pure.
 */
import type { Lang } from '@/i18n/config';

export interface FxRates {
  base: string;
  date: string;
  /** Units of each currency per 1 unit of `base` (base itself = 1). */
  rates: Record<string, number>;
}

export interface FxTable extends FxRates {
  /** Currencies not published by the ECB that were derived from an official peg. */
  derived: string[];
}

export const QUICK_CURRENCIES = ['USD', 'SGD', 'MYR', 'EUR', 'JPY', 'CNY', 'SAR', 'AUD', 'KRW', 'GBP'] as const;

/** Saudi riyal is pegged to the US dollar by SAMA at 3.75 SAR per USD (since 1986). */
export const SAR_PER_USD = 3.75;

/** Validate an /api/fx (or stored) body. Requires a date and a numeric IDR rate. */
export function parseRates(v: unknown): FxRates | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as { base?: unknown; date?: unknown; rates?: unknown };
  if (typeof o.base !== 'string' || typeof o.date !== 'string' || !o.rates || typeof o.rates !== 'object') return null;
  const rates: Record<string, number> = {};
  for (const [k, n] of Object.entries(o.rates as Record<string, unknown>)) {
    if (!/^[A-Z]{3}$/.test(k)) continue;
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return null;
    rates[k] = n;
  }
  if (!rates.IDR) return null;
  rates[o.base] = 1;
  return { base: o.base, date: o.date, rates };
}

/** Add currencies the ECB does not publish but that have a fixed official peg. */
export function withPegs(r: FxRates): FxTable {
  const rates = { ...r.rates };
  const derived: string[] = [];
  if (!rates.SAR && rates.USD) {
    rates.SAR = rates.USD * SAR_PER_USD;
    derived.push('SAR');
  }
  return { ...r, rates, derived };
}

/** How many `to` per one `from`, or null when either is unknown. */
export function crossRate(from: string, to: string, r: FxRates): number | null {
  if (from === to) return 1;
  const f = r.rates[from];
  const t = r.rates[to];
  if (!f || !t) return null;
  return t / f;
}

export function convert(amount: number, from: string, to: string, r: FxRates): number | null {
  const x = crossRate(from, to, r);
  return x == null ? null : amount * x;
}

/** Read a typed amount the way people write numbers in each language. */
export function parseAmount(input: string, lang: Lang): number {
  let s = String(input ?? '').replace(/[^\d.,]/g, '');
  if (!s) return 0;
  s = lang === 'id' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  const n = Number(s.replace(/(\..*)\./g, '$1'));
  return Number.isFinite(n) ? n : 0;
}

const NO_DECIMALS = new Set(['IDR', 'JPY', 'KRW', 'HUF', 'ISK']);

/** Money in the reader's locale; tiny amounts keep three significant digits. */
export function formatAmount(value: number, currency: string, lang: Lang): string {
  const locale = lang === 'id' ? 'id-ID' : 'en-US';
  const abs = Math.abs(value);
  const opts: Intl.NumberFormatOptions = { style: 'currency', currency, currencyDisplay: 'narrowSymbol' };
  if (abs > 0 && abs < 1) {
    Object.assign(opts, { maximumSignificantDigits: 3 });
  } else if (NO_DECIMALS.has(currency)) {
    Object.assign(opts, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  } else {
    Object.assign(opts, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  try {
    return new Intl.NumberFormat(locale, opts).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}
