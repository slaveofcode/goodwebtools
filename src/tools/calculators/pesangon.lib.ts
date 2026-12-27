/**
 * Indonesian severance pay (pesangon), long-service pay (UPMK), compensation
 * for rights (UPH), separation money (uang pisah) and fixed-term contract
 * (PKWT) compensation. Pure, no I/O.
 *
 * Sources, read in full in December 2026:
 * - UU 27/2026 tentang Pelindungan Ketenagakerjaan, in force since 28 October 2026
 *   (Pasal 313): reasons Pasal 231, tables Pasal 232, uang pisah Pasal 233, wage
 *   basis Pasal 234, multipliers Pasal 236–249. It repeals UU 13/2003 and the labour
 *   part of UU 6/2023; older implementing rules stay valid where they do not
 *   conflict (Pasal 310), so the PKWT formula of PP 35/2021 Pasal 15–16 still applies.
 * - PP 35/2021 Pasal 40–57: multipliers for jobs that ended before that date.
 * - PP 68/2009 and PMK 16/PMK.03/2010: final PPh 21 on severance paid at once.
 */
import { ageParts, parseISODate, type AgeParts } from './age.lib';
import { clamp, pos } from './calc-num';

export type Law = 'uu27' | 'pp35';
export const NEW_LAW_DATE = '2026-10-28';
export const lawFor = (endIso: string): Law => (endIso < NEW_LAW_DATE ? 'pp35' : 'uu27');

/** Length of service, or null when the dates are missing or reversed. */
export function tenure(startIso: string, endIso: string): AgeParts | null {
  const a = parseISODate(startIso), b = parseISODate(endIso);
  return a && b && a <= b ? ageParts(a, b) : null;
}

/** Severance in months of wage: one per started year of service, at most nine. */
export const upMonths = (years: number): number => Math.min(9, Math.floor(pos(years)) + 1);

/** Long-service pay in months of wage: from three years, one more every three years, ten from 24 years. */
export function upmkMonths(years: number): number {
  const y = Math.floor(pos(years));
  return y < 3 ? 0 : y >= 24 ? 10 : Math.floor(y / 3) + 1;
}

export interface Reason {
  id: string;
  up: number;
  upmk: number;
  /** The worker gets uang pisah instead of severance. */
  uangPisah?: boolean;
  article: string;
  /** The law does not say clearly what applies. */
  unclear?: boolean;
}

const UU27: Reason[] = [
  { id: 'efficiency', up: 1, upmk: 1, article: '231', unclear: true },
  { id: 'closure-loss', up: 1, upmk: 1, article: '237' },
  { id: 'closure-owner', up: 1, upmk: 1.5, article: '238' },
  { id: 'bankrupt', up: 1, upmk: 1, article: '240' },
  { id: 'force-majeure', up: 1, upmk: 1, article: '239' },
  { id: 'merger-worker', up: 1, upmk: 1, article: '236 (1)' },
  { id: 'merger-employer', up: 2, upmk: 1, article: '236 (2)' },
  { id: 'retirement', up: 2, upmk: 1, article: '247' },
  { id: 'illness', up: 2, upmk: 2, article: '246' },
  { id: 'death', up: 2, upmk: 1, article: '249' },
  { id: 'employer-fault', up: 2, upmk: 1, article: '241 (1)' },
  { id: 'warnings', up: 1, upmk: 1, article: '244' },
  { id: 'resign', up: 0, upmk: 0, uangPisah: true, article: '242' },
  { id: 'absent', up: 0, upmk: 0, uangPisah: true, article: '243' },
  { id: 'employer-cleared', up: 0, upmk: 0, uangPisah: true, article: '241 (2)' },
  { id: 'detained-loss', up: 0, upmk: 0, uangPisah: true, article: '245 (3)' },
  { id: 'detained-noloss', up: 0, upmk: 1, article: '245 (4)' },
];

const PP35: Reason[] = [
  { id: 'efficiency-loss', up: 0.5, upmk: 1, article: '43 (1)' },
  { id: 'efficiency-prevent', up: 1, upmk: 1, article: '43 (2)' },
  { id: 'closure-loss', up: 0.5, upmk: 1, article: '44 (1)' },
  { id: 'closure-noloss', up: 1, upmk: 1, article: '44 (2)' },
  { id: 'bankrupt', up: 0.5, upmk: 1, article: '46 (1), 47' },
  { id: 'debt-noloss', up: 1, upmk: 1, article: '46 (2)' },
  { id: 'force-close', up: 0.5, upmk: 1, article: '45 (1)' },
  { id: 'force-open', up: 0.75, upmk: 1, article: '45 (2)' },
  { id: 'merger', up: 1, upmk: 1, article: '41, 42 (1)' },
  { id: 'takeover-terms', up: 0.5, upmk: 1, article: '42 (2)' },
  { id: 'retirement', up: 1.75, upmk: 1, article: '56' },
  { id: 'illness', up: 2, upmk: 1, article: '55' },
  { id: 'death', up: 2, upmk: 1, article: '57' },
  { id: 'employer-fault', up: 1, upmk: 1, article: '48' },
  { id: 'warnings', up: 0.5, upmk: 1, article: '52 (1)' },
  { id: 'resign', up: 0, upmk: 0, uangPisah: true, article: '50' },
  { id: 'absent', up: 0, upmk: 0, uangPisah: true, article: '51' },
  { id: 'employer-cleared', up: 0, upmk: 0, uangPisah: true, article: '49' },
  { id: 'urgent', up: 0, upmk: 0, uangPisah: true, article: '52 (2)' },
  { id: 'detained-loss', up: 0, upmk: 0, uangPisah: true, article: '54 (1)' },
  { id: 'detained-noloss', up: 0, upmk: 1, article: '54 (2)' },
];

export const reasonsFor = (law: Law): Reason[] => (law === 'uu27' ? UU27 : PP35);

export interface SeveranceInput {
  /** Base wage + fixed allowances, per month. */
  wage: number;
  years: number;
  law: Law;
  reason: string;
  leaveDays: number;
  /** Paid days in a month used to value one day of leave (25 or 21). */
  leaveDivisor: number;
  travel: number;
  other: number;
  uangPisah: number;
}

export interface SeveranceResult {
  reason: Reason;
  upMonths: number;
  upmkMonths: number;
  up: number;
  upmk: number;
  leave: number;
  travel: number;
  other: number;
  uangPisah: number;
  total: number;
}

export function calcSeverance(i: SeveranceInput): SeveranceResult {
  const list = reasonsFor(i.law);
  const reason = list.find(r => r.id === i.reason) ?? list[0];
  const wage = pos(i.wage), um = upMonths(i.years), km = upmkMonths(i.years);
  const up = Math.round(wage * um * reason.up);
  const upmk = Math.round(wage * km * reason.upmk);
  const leave = pos(i.leaveDivisor) ? Math.round((wage / i.leaveDivisor) * pos(i.leaveDays)) : 0;
  const travel = pos(i.travel), other = pos(i.other), uangPisah = reason.uangPisah ? pos(i.uangPisah) : 0;
  return { reason, upMonths: um, upmkMonths: km, up, upmk, leave, travel, other, uangPisah, total: up + upmk + leave + travel + other + uangPisah };
}

/** Final PPh 21 on severance paid within two calendar years: 0% to Rp50 million, 5% to 100, 15% to 500, then 25%. */
export function severanceTax(gross: number): number {
  const g = pos(gross);
  let tax = 0, lower = 0;
  for (const [upper, rate] of [[50e6, 0], [100e6, 5], [500e6, 15], [Infinity, 25]]) {
    if (g > lower) tax += ((Math.min(g, upper) - lower) * rate) / 100;
    lower = upper;
  }
  return Math.floor(tax);
}

/** Months of a fixed-term contract from its first to its last day (both worked); days count as 1/30 month. */
export function pkwtMonths(startIso: string, lastIso: string): number | null {
  const last = parseISODate(lastIso), start = parseISODate(startIso);
  if (!last || !start || last < start) return null;
  const t = ageParts(start, new Date(last.getTime() + 86_400_000));
  return t.years * 12 + t.months + t.days / 30;
}

/** PKWT compensation: months ÷ 12 × monthly wage, owed from one month of service. */
export function pkwtCompensation(wage: number, months: number): number {
  const m = clamp(months, 0, 1200);
  return m < 1 ? 0 : Math.round((pos(wage) * m) / 12);
}
