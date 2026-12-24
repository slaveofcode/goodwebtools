/**
 * Kraepelin & Pauli test practice: seeded digits, the timed session engine and
 * the scoring. Pure and clock-free (every step takes `now` in ms), so it is
 * fully unit-tested; the island only renders and feeds key presses and time.
 *
 * Kraepelin: columns of digits, add each adjacent pair and write the last digit
 * of the sum; the column changes every N seconds. Pauli: the same addition on
 * one long sheet, timed in minutes, with a marker every 3 minutes.
 */

export type TestMode = 'kraepelin' | 'pauli';

export interface SessionConfig {
  mode: TestMode;
  seed: number;
  /** Kraepelin: number of columns. */
  columns: number;
  /** Kraepelin: seconds per column. */
  columnSeconds: number;
  /** Kraepelin: digits per column. */
  length: number;
  /** Pauli: total minutes. */
  minutes: number;
  /** Pauli: minutes between markers. */
  markerMinutes: number;
}

export interface Bucket { answered: number; correct: number; wrong: number }

export interface SessionState {
  config: SessionConfig;
  startedAt: number;
  /** Kraepelin: current column; Pauli: current interval. */
  column: number;
  /** Index of the current pair: within the column (Kraepelin) or on the sheet (Pauli). */
  pos: number;
  buckets: Bucket[];
  finished: boolean;
  /** Last answers of the current column / sheet window, for display: [pos, given, correct]. */
  last: { pos: number; given: number; ok: boolean }[];
}

export const KRAEPELIN_PRESETS = [
  { id: 'practice', columns: 10, columnSeconds: 15 },
  { id: 'full', columns: 50, columnSeconds: 15 },
] as const;
export const PAULI_PRESETS = [6, 15, 30, 60];
export const DEFAULT_LENGTH = 60;

/** A deterministic digit 0–9 for (seed, index): random access, no state. */
export function digitAt(seed: number, index: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(index + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return h % 10;
}

/** Sheet index of digit `i` in Kraepelin column `c`. */
const cell = (cfg: Pick<SessionConfig, 'length'>, c: number, i: number) => c * cfg.length + i;

export function columnDigits(seed: number, column: number, length: number): number[] {
  return Array.from({ length }, (_, i) => digitAt(seed, cell({ length }, column, i)));
}

export const lastDigit = (a: number, b: number): number => (a + b) % 10;

export const newSeed = (): number => (Math.random() * 2 ** 31) | 0;

export function totalMs(cfg: SessionConfig): number {
  return cfg.mode === 'kraepelin' ? cfg.columns * cfg.columnSeconds * 1000 : cfg.minutes * 60_000;
}

function bucketCount(cfg: SessionConfig): number {
  return cfg.mode === 'kraepelin' ? cfg.columns : Math.ceil(cfg.minutes / cfg.markerMinutes);
}

function bucketAt(cfg: SessionConfig, elapsed: number): number {
  return Math.floor(elapsed / (cfg.mode === 'kraepelin' ? cfg.columnSeconds * 1000 : cfg.markerMinutes * 60_000));
}

export function startSession(config: SessionConfig, now: number): SessionState {
  return {
    config, startedAt: now, column: 0, pos: 0, finished: false, last: [],
    buckets: Array.from({ length: bucketCount(config) }, () => ({ answered: 0, correct: 0, wrong: 0 })),
  };
}

/** Bring the session up to `now`: switch columns / intervals, finish when time is up. */
export function tick(s: SessionState, now: number): SessionState {
  if (s.finished) return s;
  const elapsed = now - s.startedAt;
  if (elapsed >= totalMs(s.config)) return { ...s, finished: true, column: s.buckets.length - 1 };
  const b = Math.min(bucketAt(s.config, elapsed), s.buckets.length - 1);
  if (b === s.column) return s;
  return s.config.mode === 'kraepelin' ? { ...s, column: b, pos: 0, last: [] } : { ...s, column: b };
}

export function remainingMs(s: SessionState, now: number): number {
  const elapsed = now - s.startedAt;
  if (s.config.mode === 'kraepelin') return Math.max(0, (s.column + 1) * s.config.columnSeconds * 1000 - elapsed);
  return Math.max(0, totalMs(s.config) - elapsed);
}

/** The two digits to add now. */
export function currentPair(s: SessionState): [number, number] {
  const { seed } = s.config;
  if (s.config.mode === 'pauli') return [digitAt(seed, s.pos), digitAt(seed, s.pos + 1)];
  return [digitAt(seed, cell(s.config, s.column, s.pos)), digitAt(seed, cell(s.config, s.column, s.pos + 1))];
}

/** The digit at position `i` of what is on screen now (the current column, or the Pauli sheet). */
export function visibleDigit(s: SessionState, i: number): number {
  return s.config.mode === 'pauli' ? digitAt(s.config.seed, i) : digitAt(s.config.seed, cell(s.config, s.column, i));
}

export function answer(s0: SessionState, digit: number, now: number): SessionState {
  const s = tick(s0, now);
  if (s.finished) return s0.finished ? s0 : s;
  if (s.config.mode === 'kraepelin' && s.pos >= s.config.length - 1) return s; // top of the column reached
  const [a, b] = currentPair(s);
  const ok = lastDigit(a, b) === digit;
  const buckets = s.buckets.map((x, i) => (i === s.column ? { answered: x.answered + 1, correct: x.correct + (ok ? 1 : 0), wrong: x.wrong + (ok ? 0 : 1) } : x));
  return { ...s, buckets, pos: s.pos + 1, last: [...s.last.slice(-11), { pos: s.pos, given: digit, ok }] };
}

export interface Results {
  answered: number;
  correct: number;
  wrong: number;
  /** % of answers that were right. */
  accuracy: number;
  perBucket: number[];
  /** Speed: average answers per column / interval. */
  panker: number;
  /** Accuracy: number of wrong answers. */
  tianker: number;
  /** Stability: highest minus lowest column. */
  janker: number;
  /** Endurance: second-half average minus first-half average. */
  hanker: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function results(buckets: Bucket[]): Results {
  const perBucket = buckets.map(b => b.answered);
  const answered = perBucket.reduce((a, b) => a + b, 0);
  const wrong = buckets.reduce((a, b) => a + b.wrong, 0);
  const correct = answered - wrong;
  const half = Math.floor(perBucket.length / 2);
  return {
    answered, correct, wrong,
    accuracy: answered ? (correct / answered) * 100 : 0,
    perBucket,
    panker: round1(mean(perBucket)),
    tianker: wrong,
    janker: perBucket.length ? Math.max(...perBucket) - Math.min(...perBucket) : 0,
    hanker: half ? round1(mean(perBucket.slice(perBucket.length - half)) - mean(perBucket.slice(0, half))) : 0,
  };
}

export interface Interpretation {
  accuracy: 'high' | 'good' | 'low';
  stability: 'steady' | 'fair' | 'uneven';
  endurance: 'improving' | 'steady' | 'slowing';
}

/** Rough plain-word bands for practice feedback (not norms of any psychological test). */
export function interpret(r: Results): Interpretation {
  const rel = r.panker ? r.janker / r.panker : 0;
  const trend = r.panker ? r.hanker / r.panker : 0;
  return {
    accuracy: r.accuracy >= 95 ? 'high' : r.accuracy >= 85 ? 'good' : 'low',
    stability: rel <= 0.25 ? 'steady' : rel <= 0.6 ? 'fair' : 'uneven',
    endurance: trend > 0.1 ? 'improving' : trend < -0.1 ? 'slowing' : 'steady',
  };
}
