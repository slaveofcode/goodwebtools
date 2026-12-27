/**
 * Descriptive statistics for a list, a frequency table or grouped classes (data
 * kelompok), and the text parsing that lets people paste from a spreadsheet. Pure.
 */
import type { Lang } from '@/i18n/config';

export type Mark = 'auto' | '.' | ',';
export type QuartileMethod = 'halves' | 'inc' | 'exc';
/** [value, how many times] */
export type Weighted = [number, number];
export interface Row { lower: number; upper: number; freq: number }

const LIMIT = 1e100; // squares stay inside the double range
const NUM = /^[-+]?(\d+(\.\d*)?|\.\d+)$/;
const toNum = (s: string) => { const n = NUM.test(s) ? Number(s) : NaN; return Math.abs(n) <= LIMIT ? n : NaN; };
const GROUPED = { ',': /^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/, '.': /^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/ };

/** Decide what a comma means from the whole text, because "7,5" alone can be read two ways. */
function guessMark(tokens: string[], lang: Lang): '.' | ',' {
  const commas = tokens.filter(t => /^[-+]?\d+,\d+$/.test(t));
  if (tokens.some(t => /\d,$|,.*,/.test(t))) return '.';
  if (lang === 'id') return ',';
  return commas.length > 1 && commas.length + tokens.filter(t => NUM.test(t)).length === tokens.filter(t => /\d/.test(t)).length && !commas.every(t => /,\d{3}$/.test(t)) ? ',' : '.';
}

export function parseNumbers(text: string, lang: Lang, mark: Mark = 'auto'): { values: number[]; skipped: string[] } {
  const tokens = text.replace(/[−–]/g, '-').split(/[\s;|]+/).filter(Boolean);
  const m = mark === 'auto' ? guessMark(tokens, lang) : mark;
  const values: number[] = [], skipped: string[] = [];
  const take = (raw: string, shown: string) => { const n = toNum(raw); if (Number.isFinite(n)) values.push(n); else skipped.push(shown); };
  // With several single-group commas ("1,500 2,300") the comma groups thousands; "100,200" alone is a list.
  const commaGroups = tokens.filter(t => /^[-+]?\d+,\d+$/.test(t)).length > 1;
  for (const t of tokens) {
    if (m === ',') {
      if (GROUPED['.'].test(t)) take(t.replace(/\./g, '').replace(',', '.'), t);
      else take(t.replace(',', '.'), t);
    } else if (GROUPED['.'].test(t) && lang === 'id' && mark === 'auto' && !/^[-+]?0/.test(t)) take(t.replace(/\./g, '').replace(',', '.'), t);
    else if (GROUPED[','].test(t) && (/\./.test(t) || commaGroups) && mark !== ',') take(t.replace(/,/g, ''), t);
    else for (const p of t.split(',').filter(Boolean)) take(p, p);
  }
  return { values, skipped };
}

/** One number typed in either notation, for table cells. */
function cellNumber(s: string, lang: Lang): number {
  const { values, skipped } = parseNumbers(s, lang, /^[-+]?\d+,\d+$/.test(s) ? ',' : 'auto');
  return values.length === 1 && !skipped.length ? values[0] : NaN;
}

/** Lines such as "40-49 4" (a class) or "7 5" (a value and how often it occurs). `bad` holds 1-based line numbers. */
export function parseTable(text: string, lang: Lang): { rows: Row[]; bad: number[] } {
  const rows: Row[] = [], bad: number[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const m = /^\s*(-?[\d.,]*\d)\s*(?:(?:-|–|—|s\/d|sampai|to)\s*(-?[\d.,]*\d))?\s*[\s;:|,]\s*(\d+)\s*$/i.exec(line);
    const lower = m ? cellNumber(m[1], lang) : NaN, upper = m?.[2] ? cellNumber(m[2], lang) : lower, freq = m ? Number(m[3]) : NaN;
    if (Number.isFinite(lower) && Number.isFinite(upper) && upper >= lower && Number.isSafeInteger(freq)) rows.push({ lower, upper, freq });
    else bad.push(i + 1);
  });
  return { rows, bad };
}

function merge(data: Weighted[]): Weighted[] {
  const map = new Map<number, number>();
  for (const [v, f] of data) if (f > 0) map.set(v === 0 ? 0 : v, (map.get(v === 0 ? 0 : v) ?? 0) + f);
  return [...map].sort((a, b) => a[0] - b[0]);
}

function spread(pairs: Weighted[], n: number) {
  const sum = pairs.reduce((a, [v, f]) => a + v * f, 0), mean = sum / n;
  const ss = pairs.reduce((a, [v, f]) => a + f * (v - mean) ** 2, 0);
  const meanDev = pairs.reduce((a, [v, f]) => a + f * Math.abs(v - mean), 0) / n;
  const varPop = ss / n, varSample = n > 1 ? ss / (n - 1) : null;
  return { n, sum, mean, ss, meanDev, varPop, varSample, sdPop: Math.sqrt(varPop), sdSample: varSample === null ? null : Math.sqrt(varSample) };
}

export function describeData(data: Weighted[], method: QuartileMethod) {
  const pairs = merge(data), n = pairs.reduce((a, p) => a + p[1], 0);
  if (!n) return null;
  /** The k-th smallest value, counting from 1. */
  const kth = (k: number) => { let c = 0; for (const [v, f] of pairs) { c += f; if (c >= k) return v; } return pairs[pairs.length - 1][0]; };
  /** The value at a position that may fall between two ranks. */
  const at = (p: number) => { const q = Math.min(n, Math.max(1, p)), k = Math.floor(q), a = kth(k); return q === k ? a : a + (q - k) * (kth(k + 1) - a); };
  const median = at((n + 1) / 2), half = Math.floor(n / 2);
  let q1 = median, q3 = median;
  if (n > 1) {
    if (method === 'inc') { q1 = at(1 + (n - 1) / 4); q3 = at(1 + (3 * (n - 1)) / 4); }
    else if (method === 'exc') { q1 = at((n + 1) / 4); q3 = at((3 * (n + 1)) / 4); }
    else { q1 = at((half + 1) / 2); q3 = at(n - half + (half + 1) / 2); }
  }
  const top = pairs.reduce((a, p) => Math.max(a, p[1]), 0), modes = pairs.filter(p => p[1] === top).map(p => p[0]);
  const min = pairs[0][0], max = pairs[pairs.length - 1][0], iqr = q3 - q1;
  return {
    ...spread(pairs, n), median, q1, q3, iqr, min, max, range: max - min, pairs,
    modes: modes.length === pairs.length && pairs.length > 1 ? [] : modes,
    outliers: pairs.filter(([v]) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr).map(p => p[0]),
  };
}
export type DataStats = NonNullable<ReturnType<typeof describeData>>;

export interface ClassRow extends Row { from: number; to: number; mid: number; cum: number }

/** Grouped data with the school formulas (interpolation inside the class). */
export function describeGrouped(input: Row[]) {
  const rows = input.map(r => ({ ...r })).sort((a, b) => a.lower - b.lower);
  const n = rows.reduce((a, r) => a + r.freq, 0);
  if (!n) return null;
  const gaps = rows.slice(1).map((r, i) => r.lower - rows[i].upper);
  if (gaps.some(g => g < 0)) return 'overlap' as const;
  // 40–49 and 50–59 leave a gap of 1, so the real class edges are 39.5 and 49.5.
  const positive = gaps.filter(g => g > 0), half = gaps.some(g => g === 0) ? 0 : (positive.length ? Math.min(...positive) : Number.isInteger(rows[0].lower) && Number.isInteger(rows[0].upper) ? 1 : 0) / 2;
  let cum = 0;
  const classes: ClassRow[] = rows.map(r => ({ ...r, from: r.lower - half, to: r.upper + half, mid: (r.lower + r.upper) / 2, cum: (cum += r.freq) }));
  const quantile = (p: number) => {
    const c = classes.find(x => x.freq > 0 && x.cum >= p * n)!;
    return c.from + ((p * n - (c.cum - c.freq)) / c.freq) * (c.to - c.from);
  };
  const top = Math.max(...rows.map(r => r.freq)), all = classes.filter(c => c.freq > 0).every(c => c.freq === top);
  const modes = all && classes.length > 1 ? [] : classes.flatMap((c, i) => {
    if (c.freq !== top) return [];
    const d1 = top - (classes[i - 1]?.freq ?? 0), d2 = top - (classes[i + 1]?.freq ?? 0);
    return [c.from + (d1 + d2 ? d1 / (d1 + d2) : 0.5) * (c.to - c.from)];
  });
  const q1 = quantile(0.25), q3 = quantile(0.75), widths = classes.map(c => c.to - c.from);
  return {
    ...spread(classes.map(c => [c.mid, c.freq]), n), classes, median: quantile(0.5), q1, q3, iqr: q3 - q1, modes,
    unequal: Math.max(...widths) - Math.min(...widths) > 1e-9 * Math.max(...widths),
  };
}
export type GroupedStats = Exclude<ReturnType<typeof describeGrouped>, null | 'overlap'>;

export interface Bin { from: number; to: number; count: number }

/** Equal classes. Without `bins`, Sturges' rule picks a number and the edges are round. The last class includes its end. */
export function histogram(data: Weighted[], bins?: number): Bin[] {
  const pairs = merge(data), n = pairs.reduce((a, p) => a + p[1], 0);
  if (!n) return [];
  const min = pairs[0][0], max = pairs[pairs.length - 1][0];
  if (min === max) return [{ from: min - 0.5, to: max + 0.5, count: n }];
  let k = Math.min(50, Math.max(1, Math.floor(bins ?? Math.ceil(1 + Math.log2(n))))), start = min, step = (max - min) / k;
  if (bins === undefined) {
    const p = 10 ** Math.floor(Math.log10(step)), nice = [1, 2, 2.5, 5, 10].find(x => x * p >= step * 0.999)!;
    step = nice * p; start = Math.floor(min / step) * step;
    k = Math.max(1, Math.ceil((max - start) / step - 1e-9));
  }
  const out: Bin[] = Array.from({ length: k }, (_, i) => ({ from: start + i * step, to: start + (i + 1) * step, count: 0 }));
  for (const [v, f] of pairs) out[Math.min(k - 1, Math.max(0, Math.floor((v - start) / step + 1e-9)))].count += f;
  return out;
}
