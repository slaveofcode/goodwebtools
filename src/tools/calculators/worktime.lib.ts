/**
 * Adding times, time between two clock times, and a weekly timesheet. Pure.
 */
import { parseClock } from './sleep.lib';

export interface TimeRow { sign: 1 | -1; h: number; m: number; s: number }

export const toSeconds = (h: number, m: number, s: number): number => h * 3600 + m * 60 + s;
export const sumRows = (rows: TimeRow[]): number => rows.reduce((a, r) => a + r.sign * toSeconds(r.h, r.m, r.s), 0);

export function parts(sec: number): { negative: boolean; days: number; hours: number; minutes: number; seconds: number } {
  const t = Math.abs(Math.round(sec));
  return { negative: sec < 0 && t > 0, days: Math.floor(t / 86400), hours: Math.floor((t % 86400) / 3600), minutes: Math.floor((t % 3600) / 60), seconds: t % 60 };
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Seconds → "-1:15:00", hours not capped at 24. */
export function hms(sec: number): string {
  const { negative, days, hours, minutes, seconds } = parts(sec);
  return `${negative ? '-' : ''}${days * 24 + hours}:${p2(minutes)}:${p2(seconds)}`;
}

/** Minutes → "7:45". */
export const hm = (min: number): string => `${Math.floor(min / 60)}:${p2(Math.round(min % 60))}`;
export const decimalHours = (min: number): number => Math.round((min / 60) * 100) / 100;

/** "7:45", "7,75" or "8" → minutes. Null when it is neither. */
export function readDuration(input: string): number | null {
  const s = input.trim();
  const clock = /^(\d{1,5}):(\d{1,2})$/.exec(s);
  if (clock) return Number(clock[2]) < 60 ? Number(clock[1]) * 60 + Number(clock[2]) : null;
  if (!/^\d{1,5}([.,]\d+)?$/.test(s)) return null;
  return Math.round(Number(s.replace(',', '.')) * 60);
}

/** Minutes from `start` to `end` ("HH:MM") less a break; an earlier end is the next day. */
export function between(start: string, end: string, rest: number): { minutes: number; overnight: boolean; breakTooLong: boolean } | null {
  const a = parseClock(start), b = parseClock(end);
  if (a === null || b === null) return null;
  const overnight = b < a, span = b - a + (overnight ? 1440 : 0);
  return { minutes: Math.max(0, span - rest), overnight, breakTooLong: rest > span };
}

export interface DayRow { start: string; end: string; rest: number }

export function sheetTotals(rows: DayRow[]): { rows: ReturnType<typeof between>[]; minutes: number; days: number } {
  const out = rows.map(r => between(r.start, r.end, r.rest));
  return { rows: out, minutes: out.reduce((a, r) => a + (r?.minutes ?? 0), 0), days: out.filter(r => r && r.minutes > 0).length };
}

/** Hours above `limit` a day or a week are paid `factor` times the rate. */
export interface PayRule { rate: number; per: 'none' | 'day' | 'week'; limit: number; factor: number }

/** Pay for the minutes worked each day. */
export function payFor(days: number[], { rate, per, limit, factor }: PayRule): { regular: number; overtime: number; pay: number } {
  const total = days.reduce((a, b) => a + b, 0), max = limit * 60;
  const overtime = per === 'week' ? Math.max(0, total - max) : per === 'day' ? days.reduce((a, d) => a + Math.max(0, d - max), 0) : 0;
  const regular = total - overtime;
  return { regular, overtime, pay: Math.round(((regular + overtime * factor) / 60) * rate * 100) / 100 };
}

export function sheetCsv(rows: DayRow[], names: string[], head: string[], totalLabel: string): string {
  const t = sheetTotals(rows);
  const lines = [
    head,
    ...rows.map((r, i) => { const d = t.rows[i]; return [names[i], ...(d ? [r.start, r.end, String(r.rest), hm(d.minutes), String(decimalHours(d.minutes))] : ['', '', '', '', ''])]; }),
    [totalLabel, '', '', '', hm(t.minutes), String(decimalHours(t.minutes))],
  ];
  return lines.map(l => l.join(',') + '\r\n').join('');
}
