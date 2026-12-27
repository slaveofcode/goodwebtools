/**
 * Indonesian overtime pay. Pure, no I/O.
 *
 * Sources, read in December 2026: UU 27/2026 Pasal 115–116 and 125 (in force since
 * 28 October 2026): 1/173 of base wage + fixed allowances per hour, the hour steps and
 * the 4 hours a day / 18 hours a week limit. PP 35/2021 Pasal 32–33 still fills in
 * what the law leaves open (Pasal 310): the 75% rule and daily pay × 25 or × 21.
 */
import { clamp, pos } from './calc-num';
import { parseISODate } from './age.lib';

/** workday; rest day or holiday in a 6-day / 5-day week; holiday on the shortest day of a 6-day week. */
export type DayType = 'workday' | 'rest6' | 'short6' | 'rest5';
export const DAY_TYPES: DayType[] = ['workday', 'rest5', 'rest6', 'short6'];

/** [number of hours at this rate, multiple of the hourly wage]; the last step continues. */
const STEPS: Record<DayType, [number, number][]> = {
  workday: [[1, 1.5], [Infinity, 2]],
  rest6: [[7, 2], [1, 3], [Infinity, 4]],
  short6: [[5, 2], [1, 3], [Infinity, 4]],
  rest5: [[8, 2], [1, 3], [Infinity, 4]],
};
/** Hours the law provides for on one day. */
export const DAY_LIMIT: Record<DayType, number> = { workday: 4, rest6: 11, short6: 9, rest5: 12 };
export const WEEK_LIMIT = 18;

export function splitHours(day: DayType, hours: number): { hours: number; rate: number }[] {
  let left = clamp(hours, 0, 24);
  const out: { hours: number; rate: number }[] = [];
  for (const [size, rate] of STEPS[day]) {
    if (left <= 0) break;
    const h = Math.min(left, size);
    out.push({ hours: h, rate });
    left -= h;
  }
  return out;
}

export interface PayBasis { kind: 'monthly' | 'daily'; /** Base + fixed allowances per month, or pay per day. */ fixed: number; /** Non-fixed allowances per month. */ variable: number; /** Working days a week. */ days: 5 | 6 }

export function monthlyBase(p: PayBasis): number {
  if (p.kind === 'daily') return pos(p.fixed) * (p.days === 6 ? 25 : 21);
  return Math.max(pos(p.fixed), 0.75 * (pos(p.fixed) + pos(p.variable)));
}

export const hourlyWage = (monthly: number): number => pos(monthly) / 173;

export interface OvertimeEntry { id: number; date: string; day: DayType; hours: number }
export interface OvertimeRow { id: number; hours: number; units: number; pay: number; parts: { hours: number; rate: number }[]; over: boolean }

export function calcOvertime(monthly: number, entries: OvertimeEntry[]): { rows: OvertimeRow[]; hours: number; total: number } {
  const hourly = hourlyWage(monthly);
  const rows = entries.map(e => {
    const parts = splitHours(e.day, e.hours);
    const units = parts.reduce((s, p) => s + p.hours * p.rate, 0);
    const hours = clamp(e.hours, 0, 24);
    return { id: e.id, hours, units, pay: Math.round(units * hourly), parts, over: hours > DAY_LIMIT[e.day] };
  });
  return { rows, hours: rows.reduce((s, r) => s + r.hours, 0), total: rows.reduce((s, r) => s + r.pay, 0) };
}

/** Weeks (from Monday) with more than 18 overtime hours on working days, for entries that have a date. */
export function busyWeeks(entries: OvertimeEntry[]): { start: string; hours: number }[] {
  const weeks = new Map<string, number>();
  for (const e of entries) {
    const d = parseISODate(e.date);
    if (!d || e.day !== 'workday') continue;
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const key = d.toISOString().slice(0, 10);
    weeks.set(key, (weeks.get(key) ?? 0) + clamp(e.hours, 0, 24));
  }
  return [...weeks].filter(([, h]) => h > WEEK_LIMIT).map(([start, hours]) => ({ start, hours })).sort((a, b) => a.start.localeCompare(b.start));
}
