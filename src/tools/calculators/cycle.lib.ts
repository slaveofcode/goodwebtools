/**
 * Calendar estimate of periods, ovulation and fertile days. Pure; YYYY-MM-DD.
 *
 * Ovulation is placed a fixed number of days (14 by default) before the next
 * period. The fertile window is the six days ending on ovulation day (Wilcox et
 * al., NEJM 1995). When cycles vary, the window covers the shortest to longest.
 */
import { addDays, daysBetween } from './datedur.lib';

export interface CycleInput {
  lastPeriod: string;
  shortest: number;
  longest: number;
  /** Days of bleeding. */
  period: number;
  /** Days from ovulation to the next period. */
  luteal: number;
}

export interface Cycle {
  start: string; periodEnd: string;
  ovulation: string; ovulationTo: string;
  fertileFrom: string; fertileTo: string;
  next: string; nextTo: string;
}

export const CYCLE_RANGE = [20, 45] as const;
export const PERIOD_RANGE = [1, 10] as const;

export type CycleError = 'date' | 'future' | 'old' | 'cycle' | 'order' | 'period';

export function checkCycle(c: CycleInput, today: string): CycleError | null {
  const ago = daysBetween(c.lastPeriod, today);
  const inside = (n: number, [lo, hi]: readonly [number, number]) => Number.isInteger(n) && n >= lo && n <= hi;
  if (Number.isNaN(ago)) return 'date';
  if (ago < 0) return 'future';
  if (ago > 366) return 'old';
  if (!inside(c.shortest, CYCLE_RANGE) || !inside(c.longest, CYCLE_RANGE)) return 'cycle';
  if (c.shortest > c.longest) return 'order';
  if (!inside(c.period, PERIOD_RANGE)) return 'period';
  return null;
}

export function predictCycles(c: CycleInput, today: string, count = 6): Cycle[] {
  const usual = Math.round((c.shortest + c.longest) / 2);
  const gone = Math.max(0, Math.floor(daysBetween(c.lastPeriod, today) / usual));
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(c.lastPeriod, (gone + i) * usual);
    const ovulation = addDays(start, c.shortest - c.luteal);
    const ovulationTo = addDays(start, c.longest - c.luteal);
    return {
      start, periodEnd: addDays(start, c.period - 1), ovulation, ovulationTo,
      fertileFrom: addDays(ovulation, -5), fertileTo: ovulationTo,
      next: addDays(start, c.shortest), nextTo: addDays(start, c.longest),
    };
  });
}

export function dayMarks(iso: string, cycles: Cycle[]): { period: boolean; fertile: boolean; ovulation: boolean } {
  const within = (a: string, b: string) => iso >= a && iso <= b;
  return {
    period: cycles.some(c => within(c.start, c.periodEnd)),
    fertile: cycles.some(c => within(c.fertileFrom, c.fertileTo)),
    ovulation: cycles.some(c => within(c.ovulation, c.ovulationTo)),
  };
}

/** Day of the cycle, the first day of the period being day 1. */
export const cycleDay = (c: Cycle, iso: string): number => daysBetween(c.start, iso) + 1;

/** The days of a month (YYYY-MM) in weeks from Sunday, padded with nulls. */
export function monthGrid(month: string): (string | null)[] {
  const first = `${month}-01`;
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const out: (string | null)[] = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => addDays(first, i))];
  while (out.length % 7) out.push(null);
  return out;
}
