/**
 * Gold maths: value by weight and karat from a 24K price per gram, karat ⇄
 * purity, buyback profit or loss with a yearly rate, and the zakat nisab.
 * Karat is parts of gold in 24, so 18K = 18/24 = 75%. No price feed: the user
 * types today's price. Pure.
 */
import { NISAB_GOLD_GRAMS } from './zakat.lib';

export const KARATS = [24, 23, 22, 21, 20, 18, 17, 16, 14, 12, 10, 9, 8] as const;

export const karatToPurity = (k: number) => (k / 24) * 100;
export const purityToKarat = (p: number) => (p / 100) * 24;

const pos = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);

export function goldValue({ weight, purity, price24 }: { weight: number; purity: number; price24: number }) {
  const p = Math.min(100, pos(purity)) / 100;
  const w = pos(weight);
  const pricePerGram = pos(price24) * p;
  return { pureGrams: w * p, pricePerGram, value: w * pricePerGram };
}

const DAY_MS = 86_400_000;
const dayNum = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / DAY_MS : NaN;
};

export interface BuybackResult { cost: number; proceeds: number; gain: number; gainPct: number; days: number; years: number; yearlyPct: number | null }

/** Prices are per gram. The yearly rate (CAGR) is only given for holdings of a year or more. */
export function buyback(o: { weight: number; buyPrice: number; sellPrice: number; buyDate: string; sellDate: string }): BuybackResult | null {
  const cost = pos(o.weight) * pos(o.buyPrice);
  if (!cost) return null;
  const proceeds = pos(o.weight) * pos(o.sellPrice);
  const days = dayNum(o.sellDate) - dayNum(o.buyDate);
  if (!Number.isFinite(days) || days < 0) return null;
  const years = days / 365.25;
  const gain = proceeds - cost;
  const yearlyPct = years >= 1 && proceeds > 0 ? (Math.pow(proceeds / cost, 1 / years) - 1) * 100 : null;
  return { cost, proceeds, gain, gainPct: (gain / cost) * 100, days, years, yearlyPct };
}

export const nisabValue = (price24: number) => NISAB_GOLD_GRAMS * pos(price24);
