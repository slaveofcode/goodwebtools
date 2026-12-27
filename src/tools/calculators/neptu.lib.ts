/**
 * Javanese weton for the weton tool: neptu of one or two people, the traditional
 * marriage categories, the next weton dates and the selamatan days after a death.
 * Dates are ISO calendar days (UTC). Pure; the pasaran comes from weton.lib.
 */
import { weton } from './weton.lib';
import { parseISODate } from './age.lib';

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface WetonInfo { date: string; /** 0 = Sunday. */ weekday: number; pasaran: string; label: string; dayNeptu: number; pasaranNeptu: number; total: number }

export function wetonOf(date: string): WetonInfo | null {
  const d = parseISODate(date);
  if (!d) return null;
  const w = weton(d);
  return { date, weekday: d.getUTCDay(), pasaran: w.pasaran, label: w.label, dayNeptu: w.neptu.weekday, pasaranNeptu: w.neptu.pasaran, total: w.neptu.total };
}

export function addDays(date: string, n: number): string {
  const d = parseISODate(date);
  return d ? iso(new Date(d.getTime() + n * DAY)) : '';
}

export type Category = 'pegat' | 'ratu' | 'jodoh' | 'topo' | 'tinari' | 'padu' | 'sujanan' | 'pesthi';
const ORDER: Category[] = ['pesthi', 'pegat', 'ratu', 'jodoh', 'topo', 'tinari', 'padu', 'sujanan'];

/**
 * Category of a combined neptu. Two counts are published and they disagree, so both are
 * given: eight categories by the remainder after 8, and the table that repeats every 9
 * (pegat takes the remainders 0 and 1).
 */
export function match(sum: number): { by8: Category; by9: Category } {
  return { by8: ORDER[sum % 8], by9: sum % 9 === 0 ? 'pegat' : sum % 9 === 8 ? 'pesthi' : ORDER[sum % 9] };
}

/** The next `count` days with the same weton as `birth`, on or after `from` (never before the birth). */
export function nextWetons(birth: string, from: string, count: number): string[] {
  const b = parseISODate(birth), f = parseISODate(from);
  if (!b || !f) return [];
  const gap = Math.max(0, Math.ceil((f.getTime() - b.getTime()) / DAY / 35)) * 35;
  return Array.from({ length: count }, (_, i) => addDays(birth, gap + i * 35));
}

export const SELAMATAN_DAYS = [1, 3, 7, 40, 100, 1000] as const;

/** Selamatan days with the day of death as day one; after sunset the Javanese day has already changed. */
export function selamatan(death: string, afterSunset: boolean): { day: number; date: string }[] {
  if (!parseISODate(death)) return [];
  return SELAMATAN_DAYS.map(day => ({ day, date: addDays(death, day - 1 + (afterSunset ? 1 : 0)) }));
}
