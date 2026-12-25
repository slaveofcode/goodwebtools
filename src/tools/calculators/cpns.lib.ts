/**
 * Rules and scoring for the CPNS SKD (CAT) practice test.
 * Rules: KepmenPANRB 674/2026 on the passing grades of the 2026 CPNS selection.
 */
import type { Question, Section } from './cpns-types';
import { TWK_BANK } from './cpns-twk.data';
import { TKP_BANK } from './cpns-tkp.data';
import { makeTiu, shuffled, type Rand } from './cpns-tiu.lib';

export type { Question, Section };

export const SECTIONS: Section[] = ['twk', 'tiu', 'tkp'];

export const SKD = {
  decree: 'KepmenPANRB 674/2026',
  minutes: 100,
  /** Blind applicants on the disability track. */
  minutesBlind: 130,
  count: { twk: 30, tiu: 35, tkp: 45 } as Record<Section, number>,
  max: { twk: 150, tiu: 175, tkp: 225 } as Record<Section, number>,
  maxTotal: 550,
};

export type TrackId = 'umum' | 'cumlaude' | 'disabilitas' | 'papua';
/** Either a minimum in every section, or a minimum total with a minimum TIU. */
export const TRACKS: Record<TrackId, { min: Partial<Record<Section, number>>; total?: number }> = {
  umum: { min: { twk: 65, tiu: 80, tkp: 166 } },
  cumlaude: { min: { tiu: 85 }, total: 311 },
  disabilitas: { min: { tiu: 60 }, total: 286 },
  papua: { min: { tiu: 60 }, total: 286 },
};

/** Raise when the banks or generators change: a saved test is rebuilt from its seed. */
export const BANK_VERSION = 1;
export const PRACTICE_COUNT = 10;

/** Small seeded generator (mulberry32). */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Takes `count` questions spread as evenly as possible over the topics of a bank. */
function spread(bank: Question[], count: number, r: Rand): Question[] {
  const topics = [...new Set(bank.map((q) => q.topic))];
  const piles = shuffled(r, topics).map((t) => shuffled(r, bank.filter((q) => q.topic === t)));
  const out: Question[] = [];
  for (let i = 0; out.length < count && i < bank.length; i++) {
    for (const pile of piles) if (pile[i] && out.length < count) out.push(pile[i]);
  }
  return shuffled(r, out);
}

const mixOptions = (q: Question, r: Rand): Question => {
  const at = shuffled(r, q.options.map((_, i) => i));
  return { ...q, options: at.map((i) => q.options[i]), scores: at.map((i) => q.scores[i]) };
};

/** The same seed always gives the same test, so only the seed has to be saved. */
export function buildExam(seed: number, section?: Section): Question[] {
  const r = rng(seed);
  const parts = (section ? [section] : SECTIONS).flatMap((s) => {
    const n = section ? PRACTICE_COUNT : SKD.count[s];
    if (s === 'tiu') return makeTiu(r, !!section);
    return spread(s === 'twk' ? TWK_BANK : TKP_BANK, n, r);
  });
  return parts.map((q) => mixOptions(q, r));
}

/** Option index per question; missing or null means blank, which scores 0. */
export type Answers = (number | null | undefined)[];

export const pointsFor = (q: Question, a: number | null | undefined) => (a == null ? 0 : q.scores[a] ?? 0);

export interface Result {
  score: Record<Section, number>;
  total: number;
  answered: Record<Section, number>;
  /** Questions answered with the full five points. */
  best: Record<Section, number>;
}

export function scoreExam(exam: Question[], answers: Answers): Result {
  const zero = () => ({ twk: 0, tiu: 0, tkp: 0 });
  const res: Result = { score: zero(), total: 0, answered: zero(), best: zero() };
  exam.forEach((q, i) => {
    const p = pointsFor(q, answers[i]);
    res.score[q.section] += p;
    res.total += p;
    if (answers[i] != null) res.answered[q.section]++;
    if (p === 5) res.best[q.section]++;
  });
  return res;
}

export interface Verdict {
  pass: boolean;
  checks: { part: Section | 'total'; score: number; min: number; ok: boolean }[];
}

export function judge(score: Record<Section, number>, track: TrackId): Verdict {
  const { min, total } = TRACKS[track];
  const checks: Verdict['checks'] = [];
  if (total != null) {
    const sum = score.twk + score.tiu + score.tkp;
    checks.push({ part: 'total', score: sum, min: total, ok: sum >= total });
  }
  for (const s of SECTIONS) {
    const m = min[s];
    if (m != null) checks.push({ part: s, score: score[s], min: m, ok: score[s] >= m });
  }
  return { pass: checks.every((c) => c.ok), checks };
}

export const minutesFor = (track: TrackId, blind: boolean) => (track === 'disabilitas' && blind ? SKD.minutesBlind : SKD.minutes);

/** Whole seconds left before the deadline, never below zero. */
export const secondsLeft = (deadline: number, now: number) => Math.max(0, Math.ceil((deadline - now) / 1000));

export function clock(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(seconds / 3600))}:${two(Math.floor((seconds % 3600) / 60))}:${two(seconds % 60)}`;
}

export interface Saved {
  v: number;
  seed: number;
  /** Set for a short practice, which has no clock. */
  section?: Section;
  track: TrackId;
  blind: boolean;
  deadline: number | null;
  answers: (number | null)[];
  flags: number[];
  at: number;
  done: boolean;
}

/** Reads a saved test, or null when it is missing, damaged or from another bank version. */
export function readSaved(raw: string | null): Saved | null {
  try {
    const s = JSON.parse(raw ?? '') as Saved;
    if (s?.v !== BANK_VERSION || !Number.isInteger(s.seed) || !(s.track in TRACKS)) return null;
    if (s.section !== undefined && !SECTIONS.includes(s.section)) return null;
    if (!s.section && !(typeof s.deadline === 'number' && Number.isFinite(s.deadline))) return null;
    const size = s.section ? PRACTICE_COUNT : SKD.count.twk + SKD.count.tiu + SKD.count.tkp;
    if (!Array.isArray(s.answers) || s.answers.length !== size || !Array.isArray(s.flags)) return null;
    if (!s.answers.every((a) => a === null || (Number.isInteger(a) && a >= 0 && a < 5))) return null;
    const at = Number.isInteger(s.at) && s.at >= 0 && s.at < size ? s.at : 0;
    return { ...s, at, blind: !!s.blind, done: !!s.done, deadline: s.section ? null : s.deadline };
  } catch {
    return null;
  }
}
