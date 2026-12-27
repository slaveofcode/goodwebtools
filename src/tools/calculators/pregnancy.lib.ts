/**
 * Pregnancy dating. Everything is counted from "day zero": the first day of the
 * last period in a 28-day cycle. Pure; dates are YYYY-MM-DD.
 *
 * Rules: ACOG Committee Opinion 700 (due date = day 280; a day-5 embryo transfer
 * is due 261 days later; when a scan replaces the period date).
 */
import { addDays, daysBetween } from './datedur.lib';

export type DatingMethod = 'lmp' | 'conception' | 'ivf' | 'ultrasound';

export interface Dating {
  method: DatingMethod;
  date: string;
  /** Usual cycle length, only used with the last period. */
  cycle: number;
  /** Age of the embryo at transfer, in days. */
  embryoDay: number;
  /** Gestational age the scan measured. */
  scanWeeks: number;
  scanDays: number;
}

export const TERM = 280;
export const CYCLE_MIN = 20;
export const CYCLE_MAX = 45;

export function dayZero(d: Dating): string {
  switch (d.method) {
    case 'lmp': return addDays(d.date, d.cycle - 28);
    case 'conception': return addDays(d.date, -14);
    case 'ivf': return addDays(d.date, -14 - d.embryoDay);
    case 'ultrasound': return addDays(d.date, -(d.scanWeeks * 7 + d.scanDays));
  }
}

export const dueDate = (zero: string): string => addDays(zero, TERM);

export type DatingError = 'date' | 'range' | 'cycle' | 'scan';

/** What is wrong with the input, or null. Dates may be up to two years back, or a little ahead for planning. */
export function checkDating(d: Dating, today: string): DatingError | null {
  const ago = daysBetween(d.date, today);
  if (Number.isNaN(ago)) return 'date';
  if (ago > 730 || ago < -300) return 'range';
  if (d.method === 'lmp' && !(d.cycle >= CYCLE_MIN && d.cycle <= CYCLE_MAX)) return 'cycle';
  if (d.method === 'ultrasound') {
    const total = d.scanWeeks * 7 + d.scanDays;
    if (!(d.scanDays >= 0 && d.scanDays <= 6 && total >= 28 && total <= 294)) return 'scan';
  }
  return null;
}

export interface Gestation {
  weeks: number; days: number; total: number; trimester: 1 | 2 | 3;
  /** Days to the due date; negative after it. */
  left: number;
  percent: number;
  state: 'before' | 'ongoing' | 'overdue' | 'past';
}

/** Trimesters as ACOG draws them: up to 13w6d, 14w0d to 27w6d, 28w0d on. */
export function gestation(zero: string, on: string): Gestation {
  const total = daysBetween(zero, on);
  return {
    total, weeks: Math.floor(total / 7), days: ((total % 7) + 7) % 7,
    trimester: total < 98 ? 1 : total < 196 ? 2 : 3,
    left: TERM - total,
    percent: Math.min(100, Math.max(0, (total / TERM) * 100)),
    state: total < 0 ? 'before' : total <= TERM ? 'ongoing' : total <= 308 ? 'overdue' : 'past',
  };
}

export type MilestoneId = 'test' | 'heartbeat' | 'dating' | 'second' | 'anatomy' | 'glucose' | 'third' | 'earlyTerm' | 'fullTerm' | 'due' | 'lateTerm' | 'postTerm';

/** Days from day zero; `to` is the last day of a window. */
const MILESTONES: { id: MilestoneId; from: number; to?: number }[] = [
  { id: 'test', from: 28 },
  { id: 'heartbeat', from: 42, to: 55 },
  { id: 'dating', from: 70, to: 98 },
  { id: 'second', from: 98 },
  { id: 'anatomy', from: 126, to: 147 },
  { id: 'glucose', from: 168, to: 202 },
  { id: 'third', from: 196 },
  { id: 'earlyTerm', from: 259 },
  { id: 'fullTerm', from: 273 },
  { id: 'due', from: 280 },
  { id: 'lateTerm', from: 287 },
  { id: 'postTerm', from: 294 },
];

export interface Milestone { id: MilestoneId; from: string; to: string | null; week: number; toWeek: number | null; state: 'past' | 'now' | 'next' }

export function milestones(zero: string, today: string): Milestone[] {
  const now = daysBetween(zero, today);
  return MILESTONES.map(m => ({
    id: m.id, from: addDays(zero, m.from), to: m.to ? addDays(zero, m.to) : null,
    week: Math.floor(m.from / 7), toWeek: m.to ? Math.floor(m.to / 7) : null,
    state: now > (m.to ?? m.from) ? 'past' : now >= m.from ? 'now' : 'next',
  }));
}

/**
 * Does the scan replace the period date? Both arguments are the gestational age
 * in days on the day of the scan, `byPeriod` from the last period.
 */
export function redate(byPeriod: number, byScan: number): { gap: number; limit: number; use: 'lmp' | 'scan' } {
  const limit = byPeriod < 63 ? 5 : byPeriod < 112 ? 7 : byPeriod < 154 ? 10 : byPeriod < 196 ? 14 : 21;
  const gap = Math.abs(byPeriod - byScan);
  return { gap, limit, use: gap > limit ? 'scan' : 'lmp' };
}
