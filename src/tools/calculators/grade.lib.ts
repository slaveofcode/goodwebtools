/** Weighted course grades: current grade, final grade, the score still needed and letter bands. Pure. */

export interface Component {
  name: string;
  /** Points earned; null = not graded yet. */
  score: number | null;
  /** Highest possible points. */
  max: number;
  /** Weight in percent of the final grade. */
  weight: number;
}

export interface Analysis {
  totalWeight: number;
  /** True when the weights add up to 100%. */
  weightsOk: boolean;
  remainingWeight: number;
  /** Grade so far, over the graded components only (0–100). */
  current: number | null;
  /** Final grade, only when everything is graded. */
  final: number | null;
  /** The final grade if everything left scores 100% / 0%. */
  best: number | null;
  worst: number | null;
  /** Indexes of rows left out because their numbers make no sense. */
  invalid: number[];
}

const EPS = 1e-9;

/** "87,5" or "87.5" → 87.5; blank → null; anything else → NaN. */
export function parseNum(s: string): number | null {
  const v = s.trim();
  if (!v) return null;
  return /^-?\d+([.,]\d*)?$|^-?[.,]\d+$/.test(v) ? Number(v.replace(',', '.')) : NaN;
}

const isValid = (c: Component) =>
  Number.isFinite(c.max) && c.max > 0 && Number.isFinite(c.weight) && c.weight >= 0 && (c.score === null || (Number.isFinite(c.score) && c.score >= 0));

function totals(rows: Component[]) {
  let total = 0, graded = 0, earned = 0;
  for (const c of rows.filter(isValid)) {
    total += c.weight;
    if (c.score !== null) { graded += c.weight; earned += (c.score / c.max) * c.weight; }
  }
  return { total, graded, earned, left: total - graded };
}

export function analyse(rows: Component[]): Analysis {
  const { total, graded, earned, left } = totals(rows);
  const has = total > EPS;
  return {
    totalWeight: total,
    weightsOk: Math.abs(total - 100) < 1e-6,
    remainingWeight: left > EPS ? left : 0,
    current: graded > EPS ? (earned / graded) * 100 : null,
    final: has && left <= EPS ? (earned / total) * 100 : null,
    best: has ? ((earned + Math.max(0, left)) / total) * 100 : null,
    worst: has ? (earned / total) * 100 : null,
    invalid: rows.flatMap((c, i) => (isValid(c) ? [] : [i])),
  };
}

export interface Needed {
  status: 'possible' | 'impossible' | 'secured' | 'reached' | 'missed' | 'empty';
  /** Average percentage needed on everything not graded yet. */
  percent: number | null;
  /** The same, rounded UP to two decimals so that scoring it is always enough. */
  rounded: number | null;
}

export function neededFor(rows: Component[], target: number): Needed {
  const { total, earned, left } = totals(rows);
  if (total <= EPS) return { status: 'empty', percent: null, rounded: null };
  if (left <= EPS) return { status: (earned / total) * 100 >= target - EPS ? 'reached' : 'missed', percent: null, rounded: null };
  const percent = (((target / 100) * total - earned) / left) * 100;
  const rounded = Math.ceil(percent * 100 - 1e-7) / 100;
  return { status: percent <= EPS ? 'secured' : percent > 100 + 1e-7 ? 'impossible' : 'possible', percent, rounded };
}

export interface Band { letter: string; min: number }

/** The best band whose minimum is reached; the grade is rounded to two decimals first, as it is shown. */
export function letterFor(percent: number, bands: Band[]): string | null {
  const p = Math.round(percent * 100) / 100;
  let best: Band | null = null;
  for (const b of bands) if (p >= b.min && (!best || b.min > best.min)) best = b;
  return best?.letter ?? null;
}

export function validateScale(bands: Band[]): 'blank' | 'range' | 'duplicate' | null {
  if (!bands.length || bands.some(b => !b.letter.trim())) return 'blank';
  if (bands.some(b => !Number.isFinite(b.min) || b.min < 0 || b.min > 100)) return 'range';
  if (new Set(bands.map(b => b.letter.trim())).size < bands.length || new Set(bands.map(b => b.min)).size < bands.length) return 'duplicate';
  return null;
}

/** Scale weights so they total exactly 100 (two decimals; the first one takes the rounding difference). */
export function scaleWeights(weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return weights;
  const out = weights.map(w => Math.round((w / sum) * 10_000) / 100);
  out[0] = Math.round((out[0] + 100 - out.reduce((a, b) => a + b, 0)) * 100) / 100;
  return out;
}

const bands = (s: string): Band[] => s.split(' ').map(x => { const [letter, min] = x.split(':'); return { letter, min: Number(min) }; });

/** Starting points only: neither Indonesia nor the US has one national scale, every school sets its own. */
export const LETTER_SCALES: { id: string; name: { en: string; id: string }; bands: Band[] }[] = [
  { id: 'id-ab', name: { en: 'Indonesia: A, AB, B, BC…', id: 'Indonesia: A, AB, B, BC…' }, bands: bands('A:80 AB:75 B:70 BC:65 C:60 D:50 E:0') },
  { id: 'id-minus', name: { en: 'Indonesia: A, A-, B+, B…', id: 'Indonesia: A, A-, B+, B…' }, bands: bands('A:85 A-:80 B+:75 B:70 B-:65 C+:60 C:55 D:40 E:0') },
  { id: 'us-plus', name: { en: 'US: A, A-, B+, B…', id: 'AS: A, A-, B+, B…' }, bands: bands('A:93 A-:90 B+:87 B:83 B-:80 C+:77 C:73 C-:70 D+:67 D:63 D-:60 F:0') },
  { id: 'us-simple', name: { en: 'US: A, B, C, D, F', id: 'AS: A, B, C, D, F' }, bands: bands('A:90 B:80 C:70 D:60 F:0') },
];

export const COMPONENT_PRESETS: { id: string; name: { en: string; id: string }; rows: { name: string; weight: number }[] }[] = [
  { id: 'uts-uas', name: { en: 'Tugas 30 / UTS 30 / UAS 40', id: 'Tugas 30 / UTS 30 / UAS 40' }, rows: [{ name: 'Tugas', weight: 30 }, { name: 'UTS', weight: 30 }, { name: 'UAS', weight: 40 }] },
  { id: 'kehadiran', name: { en: 'Kehadiran 10 / Tugas 20 / UTS 30 / UAS 40', id: 'Kehadiran 10 / Tugas 20 / UTS 30 / UAS 40' }, rows: [{ name: 'Kehadiran', weight: 10 }, { name: 'Tugas', weight: 20 }, { name: 'UTS', weight: 30 }, { name: 'UAS', weight: 40 }] },
  { id: 'us', name: { en: 'Homework 20 / Quizzes 20 / Midterm 25 / Final 35', id: 'Homework 20 / Quizzes 20 / Midterm 25 / Final 35' }, rows: [{ name: 'Homework', weight: 20 }, { name: 'Quizzes', weight: 20 }, { name: 'Midterm', weight: 25 }, { name: 'Final exam', weight: 35 }] },
];
