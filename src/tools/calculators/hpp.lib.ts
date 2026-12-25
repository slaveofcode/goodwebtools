/**
 * HPP (harga pokok produksi, cost of goods made) and selling price for small
 * producers: materials with unit conversion, labour, overhead, yield and waste. Pure.
 */
import type { Lang } from '@/i18n/config';
import { formatDecimal } from './decimal.lib';

const UNIT_GROUPS = {
  mass: { g: 1, ons: 100, kg: 1000 },
  volume: { ml: 1, l: 1000 },
  count: { pcs: 1, dozen: 12 },
  length: { cm: 1, m: 100 },
} as const;
export type UnitGroup = keyof typeof UNIT_GROUPS;
export type Unit = 'g' | 'ons' | 'kg' | 'ml' | 'l' | 'pcs' | 'dozen' | 'cm' | 'm';
export const UNITS: Unit[] = ['g', 'ons', 'kg', 'ml', 'l', 'pcs', 'dozen', 'cm', 'm'];

export const unitGroup = (u: Unit): UnitGroup =>
  (Object.keys(UNIT_GROUPS) as UnitGroup[]).find(g => u in UNIT_GROUPS[g])!;
const factor = (u: Unit): number => (UNIT_GROUPS[unitGroup(u)] as Record<string, number>)[u];

/** Convert between units of the same kind; null when they can't be compared (kg → ml). */
export function convert(n: number, from: Unit, to: Unit): number | null {
  return unitGroup(from) === unitGroup(to) ? (n * factor(from)) / factor(to) : null;
}

export interface Material { name: string; price: number; packSize: number; packUnit: Unit; amount: number; unit: Unit }
export interface Tier { minQty: number; discount: number }
export type PriceBasis = 'markup' | 'margin' | 'own';
export interface Recipe {
  id: string;
  name: string;
  materials: Material[];
  /** Per batch. */
  labour: number;
  overhead: number;
  yieldQty: number;
  wastePct: number;
  markup: number;
  margin: number;
  rounding: number;
  basis: PriceBasis;
  ownPrice: number;
  tiers: Tier[];
  monthlyFixed: number;
}

export const ROUNDINGS = [0, 100, 500, 1000, 5000];

/** Cost of the amount used, or null when it can't be worked out. */
export function materialCost(m: Material): number | null {
  if (m.price === 0 || m.amount === 0) return 0;
  const used = convert(m.amount, m.unit, m.packUnit);
  return used === null || m.packSize <= 0 ? null : (m.price / m.packSize) * used;
}

export interface HppResult {
  materials: number;
  batch: number;
  /** Units left to sell after waste. */
  sellable: number;
  /** HPP per sellable unit, or null when it can't be worked out. */
  unit: number | null;
  /** Indexes of materials whose cost can't be worked out. */
  invalid: number[];
}

export function calcHpp(r: Pick<Recipe, 'materials' | 'labour' | 'overhead' | 'yieldQty' | 'wastePct'>): HppResult {
  const costs = r.materials.map(materialCost);
  const invalid = costs.flatMap((c, i) => (c === null ? [i] : []));
  const materials = costs.reduce<number>((s, c) => s + (c ?? 0), 0);
  const batch = materials + r.labour + r.overhead;
  const sellable = r.yieldQty * (1 - Math.min(100, r.wastePct) / 100);
  return { materials, batch, sellable, unit: invalid.length || sellable <= 0 ? null : batch / sellable, invalid };
}

/** Markup is a percentage of the cost: 50% on Rp10.000 sells for Rp15.000. */
export const priceFromMarkup = (cost: number, markup: number) => cost * (1 + markup / 100);
/** Margin is a percentage of the selling price: 50% on Rp10.000 sells for Rp20.000. Null from 100% up. */
export const priceFromMargin = (cost: number, margin: number) => (margin >= 100 ? null : cost / (1 - margin / 100));

/** Round up to a multiple of `step` rupiah (0 = whole rupiah). */
export function roundUp(price: number, step: number): number {
  const s = step > 0 ? step : 1;
  return Math.ceil(price / s - 1e-9) * s;
}

/** Units to sell each month to cover the fixed cost; null when each sale makes nothing. */
export function breakEvenUnits(fixed: number, price: number, cost: number): number | null {
  if (fixed <= 0) return 0;
  return price > cost ? Math.ceil(fixed / (price - cost) - 1e-9) : null;
}

export function tierPrice(retail: number, cost: number, discount: number) {
  const price = Math.round(retail * (1 - Math.min(100, discount) / 100));
  const profit = price - cost;
  return { price, profit, margin: price > 0 ? profit / price : null };
}

/** The retail price the recipe settles on, after rounding. */
export function chosenPrice(r: Recipe, cost: number): number | null {
  if (r.basis === 'own') return r.ownPrice;
  const p = r.basis === 'markup' ? priceFromMarkup(cost, r.markup) : priceFromMargin(cost, r.margin);
  return p === null ? null : roundUp(p, r.rounding);
}

const newId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const newMaterial = (): Material => ({ name: '', price: 0, packSize: 1, packUnit: 'kg', amount: 0, unit: 'g' });

export function newRecipe(): Recipe {
  return {
    id: newId(), name: '', materials: [newMaterial()], labour: 0, overhead: 0, yieldQty: 1, wastePct: 0,
    markup: 50, margin: 30, rounding: 500, basis: 'markup', ownPrice: 0, tiers: [{ minQty: 12, discount: 10 }], monthlyFixed: 0,
  };
}

/** A made-up example so the first screen shows how it works. */
export function sampleRecipe(lang: Lang): Recipe {
  const n = lang === 'id'
    ? { name: 'Contoh: brownies', flour: 'Tepung terigu', choc: 'Cokelat batang', eggs: 'Telur', oil: 'Minyak goreng', box: 'Kotak kemasan' }
    : { name: 'Example: brownies', flour: 'Flour', choc: 'Chocolate bar', eggs: 'Eggs', oil: 'Cooking oil', box: 'Box' };
  return {
    ...newRecipe(), name: n.name,
    materials: [
      { name: n.flour, price: 14_000, packSize: 1, packUnit: 'kg', amount: 250, unit: 'g' },
      { name: n.choc, price: 50_000, packSize: 1, packUnit: 'kg', amount: 300, unit: 'g' },
      { name: n.eggs, price: 30_000, packSize: 10, packUnit: 'pcs', amount: 4, unit: 'pcs' },
      { name: n.oil, price: 20_000, packSize: 1, packUnit: 'l', amount: 100, unit: 'ml' },
      { name: n.box, price: 25_000, packSize: 25, packUnit: 'pcs', amount: 20, unit: 'pcs' },
    ],
    labour: 25_000, overhead: 7_500, yieldQty: 20, wastePct: 5, monthlyFixed: 1_000_000,
  };
}

const APP = 'goodwebtools-hpp';
export const exportRecipes = (recipes: Recipe[]) => JSON.stringify({ app: APP, version: 1, recipes }, null, 2);

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 200) : '');
const unit = (v: unknown, d: Unit): Unit => (UNITS.includes(v as Unit) ? (v as Unit) : d);
const list = (v: unknown) => (Array.isArray(v) ? v.slice(0, 200).map(record) : []);

/** Fill in anything missing or broken in a saved recipe. */
export function sanitizeRecipe(raw: unknown): Recipe {
  const d = newRecipe(), r = record(raw);
  return {
    id: typeof r.id === 'string' && r.id ? r.id : d.id,
    name: str(r.name),
    materials: list(r.materials).map(m => ({
      name: str(m.name), price: num(m.price, 0), packSize: num(m.packSize, 1), packUnit: unit(m.packUnit, 'g'), amount: num(m.amount, 0), unit: unit(m.unit, 'g'),
    })),
    labour: num(r.labour, 0), overhead: num(r.overhead, 0), yieldQty: num(r.yieldQty, d.yieldQty), wastePct: Math.min(100, num(r.wastePct, 0)),
    markup: num(r.markup, d.markup), margin: num(r.margin, d.margin), rounding: ROUNDINGS.includes(r.rounding as number) ? (r.rounding as number) : d.rounding,
    basis: r.basis === 'margin' || r.basis === 'own' ? r.basis : 'markup', ownPrice: num(r.ownPrice, 0),
    tiers: list(r.tiers).map(x => ({ minQty: num(x.minQty, 1), discount: Math.min(100, num(x.discount, 0)) })),
    monthlyFixed: num(r.monthlyFixed, 0),
  };
}

/** Read an exported file. Recipes get new ids so an import never overwrites one. Null when it isn't ours. */
export function parseRecipes(text: string): Recipe[] | null {
  let raw: Record<string, unknown>;
  try { raw = record(JSON.parse(text)); } catch { return null; }
  if (raw.app !== APP || !Array.isArray(raw.recipes) || !raw.recipes.length) return null;
  return raw.recipes.slice(0, 200).map(r => ({ ...sanitizeRecipe(r), id: newId() }));
}

const cell = (v: string | number | null, lang: Lang) => {
  let s = typeof v === 'number' ? formatDecimal(Math.round(v * 100) / 100, lang) : v ?? '';
  if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`; // never let a spreadsheet run typed text as a formula
  return /[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const CSV_TEXT: Record<Lang, string[]> = {
  en: ['Recipe', 'Material', 'Pack price (Rp)', 'Pack size', 'Pack unit', 'Amount used', 'Unit', 'Cost (Rp)', 'Labour per batch', 'Overhead per batch', 'Batch cost', 'Units to sell after waste', 'HPP per unit', 'Selling price'],
  id: ['Resep', 'Bahan', 'Harga beli (Rp)', 'Isi kemasan', 'Satuan kemasan', 'Jumlah dipakai', 'Satuan', 'Biaya (Rp)', 'Tenaga kerja per batch', 'Overhead per batch', 'Biaya per batch', 'Jumlah siap jual setelah susut', 'HPP per unit', 'Harga jual'],
};

export function recipeCsv(r: Recipe, lang: Lang): string {
  const t = CSV_TEXT[lang], h = calcHpp(r);
  const rows: (string | number | null)[][] = [
    [t[0], r.name], [], t.slice(1, 8),
    ...r.materials.map(m => [m.name, m.price, m.packSize, m.packUnit, m.amount, m.unit, materialCost(m)]),
    [], [t[8], r.labour], [t[9], r.overhead], [t[10], h.batch], [t[11], h.sellable], [t[12], h.unit],
    [t[13], h.unit === null ? null : chosenPrice(r, h.unit)],
  ];
  return rows.map(x => x.map(v => cell(v, lang)).join(lang === 'id' ? ';' : ',')).join('\r\n');
}
