/**
 * Indonesian yearly vehicle tax: PKB, opsen, SWDKLLJ and late fines. Pure, no I/O.
 *
 * Sources (checked December 2026):
 * - UU 1/2022: opsen PKB is 66% of the PKB; PP 35/2023: late regional tax costs 1% a
 *   month, part of a month counts as a whole one, at most 24 months. Each province has its
 *   own regulation and published examples still use older rules, so the rule can be changed.
 * - PMK 16/PMK.010/2017 Pasal 5–7: SWDKLLJ amounts, the Rp3,000 card and the fine steps.
 */
import { clamp, pos } from './calc-num';
import { parseISODate } from './age.lib';

const DAY = 86_400_000;

/** SWDKLLJ for a year without the Rp3,000 card (PMK 16/2017 Pasal 5). */
export const SWDKLLJ = [
  { id: 'motor', amount: 32_000 }, { id: 'bigmotor', amount: 80_000 }, { id: 'car', amount: 140_000 },
  { id: 'truck', amount: 160_000 }, { id: 'bus', amount: 150_000 }, { id: 'smallmotor', amount: 0 },
] as const;
export type VehicleId = (typeof SWDKLLJ)[number]['id'];
export const SWD_CARD = 3_000;

export interface FineRule { /** % for the first month. */ first: number; /** % for each next month. */ next: number; /** Months counted at most. */ cap: number }
export const FINE_RULES = {
  pp35: { first: 1, next: 1, cap: 24 },
  two: { first: 2, next: 2, cap: 24 },
  year25: { first: 25 / 12, next: 25 / 12, cap: 12 },
  first25: { first: 25, next: 2, cap: 24 },
} satisfies Record<string, FineRule>;

export function finePct(rule: FineRule, months: number): number {
  const m = Math.min(Math.floor(pos(months)), Math.floor(pos(rule.cap)));
  return m < 1 ? 0 : pos(rule.first) + pos(rule.next) * (m - 1);
}

export function daysLate(due: string, pay: string): number {
  const a = parseISODate(due), b = parseISODate(pay);
  return a && b ? Math.max(0, Math.round((b.getTime() - a.getTime()) / DAY)) : 0;
}

export function monthsLate(due: string, pay: string): number {
  const a = parseISODate(due), b = parseISODate(pay);
  if (!a || !b || b <= a) return 0;
  const m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  return m + (b.getUTCDate() > a.getUTCDate() ? 1 : 0);
}

export function swdFine(base: number, days: number): number {
  const pct = days <= 0 ? 0 : days <= 90 ? 25 : days <= 180 ? 50 : days <= 270 ? 75 : 100;
  return Math.min(100_000, Math.round((pos(base) * pct) / 100));
}

/** PKB = selling value (NJKB) × weight × rate; opsen is a share of the PKB. */
export function pkbFromNjkb(njkb: number, weight: number, rate: number, opsenPct: number): { pkb: number; opsen: number } {
  const pkb = Math.round((pos(njkb) * pos(weight) * clamp(rate, 0, 100)) / 100);
  return { pkb, opsen: Math.round((pkb * clamp(opsenPct, 0, 100)) / 100) };
}

export interface VehicleTaxInput { pkb: number; opsen: number; swdBase: number; card: number; /** One-off fees, for example a new STNK and plate. */ extra: number; due: string; pay: string; rule: FineRule }
export interface VehicleTaxRow { due: string; months: number; tax: number; swd: number; fine: number; swdFine: number; total: number }
export const MAX_YEARS = 10;

/** One row for every unpaid year, starting with the first due date that was missed. */
export function calcVehicleTax(i: VehicleTaxInput): { rows: VehicleTaxRow[]; total: number; fines: number; clipped: boolean } {
  const first = parseISODate(i.due), pay = parseISODate(i.pay);
  if (!first || !pay) return { rows: [], total: 0, fines: 0, clipped: false };
  const dues: string[] = [];
  let clipped = false;
  for (let y = 0; ; y++) {
    const year = first.getUTCFullYear() + y, month = first.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const at = new Date(Date.UTC(year, month, Math.min(first.getUTCDate(), lastDay)));
    if (y > 0 && at > pay) break;
    if (y === MAX_YEARS) { clipped = true; break; }
    dues.push(at.toISOString().slice(0, 10));
  }
  const tax = pos(i.pkb) + pos(i.opsen), swd = pos(i.swdBase) + pos(i.card);
  const rows = dues.map(due => {
    const months = monthsLate(due, i.pay);
    const fine = Math.round((tax * finePct(i.rule, months)) / 100);
    const sf = swdFine(i.swdBase, daysLate(due, i.pay));
    return { due, months, tax, swd, fine, swdFine: sf, total: tax + swd + fine + sf };
  });
  return { rows, clipped, fines: rows.reduce((s, r) => s + r.fine + r.swdFine, 0), total: rows.reduce((s, r) => s + r.total, 0) + pos(i.extra) };
}
