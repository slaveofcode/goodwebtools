/**
 * Yearly personal income tax in Indonesia: an employee's return with one or more
 * employers, and the final 0.5% tax for small businesses. Pure, no I/O.
 *
 * Sources (checked December 2026):
 * - UU PPh Pasal 17 (UU 7/2021) and PTKP (PMK 101/2016), shared with salary.lib.
 * - Position cost 5%, at most Rp500,000 for each month worked, per employer (PMK 168/2023).
 * - PP 20/2026 (22 April 2026), changing PP 55/2022 Pasal 56–57: 0.5% final, turnover up to
 *   Rp4.8 billion a year, no time limit for individuals, freelance professions excluded.
 *   The first Rp500 million a year of an individual is not taxed (UU 7/2021).
 */
import { PTKP, pasal17, type Layer, type PtkpStatus } from './salary.lib';
import { clamp, pos } from './calc-num';

export interface Employer {
  id: number;
  /** Gross income for the year on form A1/A2. */
  gross: number;
  months: number;
  /** Pension, JHT and JP contributions paid by the employee. */
  pension: number;
  /** PPh 21 withheld. */
  withheld: number;
}

export const JOINT_WIFE_PTKP = 54_000_000;

export function positionCost(gross: number, months: number): number {
  return Math.min(Math.round(pos(gross) * 0.05), 500_000 * Math.round(clamp(months, 0, 12)));
}

export interface SptInput {
  employers: Employer[];
  /** Other net income taxed at the normal rates (not final). */
  otherNet: number;
  zakat: number;
  status: PtkpStatus;
  /** The wife's income is added to the husband's return (K/I). */
  jointWife: boolean;
  /** Other tax withheld (PPh 22, 23, 24…). */
  otherCredit: number;
  /** PPh 25 instalments. */
  instalments: number;
}

export interface SptResult {
  gross: number; positionCost: number; pension: number; otherNet: number; zakat: number; net: number; ptkp: number; pkp: number;
  tax: number; layers: Layer[]; credits: number;
  /** Positive = still to pay, negative = overpaid. */
  balance: number;
}

export function calcSpt(i: SptInput): SptResult {
  const sum = (f: (e: Employer) => number) => i.employers.reduce((s, e) => s + f(e), 0);
  const gross = sum(e => pos(e.gross)), cost = sum(e => positionCost(e.gross, e.months)), pension = sum(e => pos(e.pension));
  const otherNet = pos(i.otherNet), zakat = pos(i.zakat);
  const net = Math.max(0, gross - cost - pension + otherNet - zakat);
  const ptkp = PTKP[i.status] + (i.jointWife && i.status.startsWith('K/') ? JOINT_WIFE_PTKP : 0);
  const pkp = Math.max(0, Math.floor((net - ptkp) / 1000) * 1000);
  const { tax, layers } = pasal17(pkp);
  const credits = sum(e => pos(e.withheld)) + pos(i.otherCredit) + pos(i.instalments);
  return { gross, positionCost: cost, pension, otherNet, zakat, net, ptkp, pkp, tax, layers, credits, balance: tax - credits };
}

export const UMKM_RATE = 0.5;
export const UMKM_FREE = 500_000_000;
export const UMKM_LIMIT = 4_800_000_000;

export interface UmkmRow { turnover: number; taxable: number; tax: number }

/** Final 0.5% per month; an individual pays only on the part of the year's turnover above Rp500 million. */
export function calcUmkm(months: number[], individual: boolean): { rows: UmkmRow[]; turnover: number; taxable: number; tax: number; overLimit: boolean } {
  let total = 0;
  const free = individual ? UMKM_FREE : 0;
  const rows = Array.from({ length: 12 }, (_, m) => {
    const turnover = pos(months[m]);
    const before = total;
    total += turnover;
    const taxable = Math.max(0, total - Math.max(free, before));
    return { turnover, taxable, tax: Math.floor((taxable * UMKM_RATE) / 100) };
  });
  return { rows, turnover: total, taxable: rows.reduce((s, r) => s + r.taxable, 0), tax: rows.reduce((s, r) => s + r.tax, 0), overLimit: total > UMKM_LIMIT };
}
