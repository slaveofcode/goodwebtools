/**
 * PLN electricity: prepaid token ⇄ kWh, a month's bill and appliance use. Pure, no I/O.
 *
 * Tariffs for October–December 2026 (unchanged from the quarter before), as published by
 * CNBC Indonesia on 24 December 2026 and Kompas on 2 November 2026; subsidised rates from
 * Metro TV News. PPN: PP 49/2022 exempts electricity except for homes above 6,600 VA; the
 * 12% rate on 11/12 of the price (PMK 131/2024) makes 11%. Local tax (PBJT, formerly PPJ)
 * differs per region; the Jakarta rates come from Kompas TV, July 2026.
 */
import { clamp, pos } from './calc-num';

export interface TariffGroup { id: string; code: string; power: string; tariff: number; /** Local tax in Jakarta, %; null = not known. */ ppjJakarta: number | null; ppn?: boolean; subsidised?: boolean }

export const GROUPS: TariffGroup[] = [
  { id: 'r1-450', code: 'R-1/TR', power: '450 VA', tariff: 415, ppjJakarta: null, subsidised: true },
  { id: 'r1-900s', code: 'R-1/TR', power: '900 VA', tariff: 605, ppjJakarta: null, subsidised: true },
  { id: 'r1-900', code: 'R-1/TR', power: '900 VA', tariff: 1352, ppjJakarta: 2.4 },
  { id: 'r1-1300', code: 'R-1/TR', power: '1.300 VA', tariff: 1444.7, ppjJakarta: 2.4 },
  { id: 'r1-2200', code: 'R-1/TR', power: '2.200 VA', tariff: 1444.7, ppjJakarta: 2.4 },
  { id: 'r2', code: 'R-2/TR', power: '3.500–5.500 VA', tariff: 1699.53, ppjJakarta: 3 },
  { id: 'r3', code: 'R-3/TR', power: '≥ 6.600 VA', tariff: 1699.53, ppjJakarta: 4, ppn: true },
  { id: 'b2', code: 'B-2/TR', power: '6.600 VA–200 kVA', tariff: 1444.7, ppjJakarta: null },
  { id: 'p1', code: 'P-1/TR', power: '6.600 VA–200 kVA', tariff: 1699.53, ppjJakarta: null },
];
export const group = (id: string): TariffGroup => GROUPS.find(g => g.id === id) ?? GROUPS[3];

export const PPN_PCT = 11;
const STAMP_FROM = 5_000_000, STAMP = 10_000;

export interface TokenInput { /** The token amount chosen, Rp. */ amount: number; admin: number; /** The seller adds the admin fee to the amount (usual) instead of taking it out. */ adminOnTop: boolean; tariff: number; /** % */ ppj: number; /** % */ ppn: number }
export interface TokenResult { pay: number; admin: number; stamp: number; ppj: number; ppn: number; energy: number; kwh: number }

export function tokenToKwh(i: TokenInput): TokenResult {
  const amount = pos(i.amount), admin = pos(i.admin), ppj = clamp(i.ppj, 0, 100), ppn = clamp(i.ppn, 0, 100);
  const stamp = amount > STAMP_FROM ? STAMP : 0;
  const rest = Math.max(0, amount - stamp - (i.adminOnTop ? 0 : admin));
  // Both taxes are a percentage of the energy price, so they are divided out, not subtracted.
  const energy = rest / (1 + (ppj + ppn) / 100);
  return { pay: amount + (i.adminOnTop && amount ? admin : 0), admin, stamp, ppj: (energy * ppj) / 100, ppn: (energy * ppn) / 100, energy, kwh: pos(i.tariff) ? energy / i.tariff : 0 };
}

export function kwhToCost(i: { kwh: number; admin: number; tariff: number; ppj: number; ppn: number }): { energy: number; ppj: number; ppn: number; admin: number; stamp: number; total: number } {
  const energy = pos(i.kwh) * pos(i.tariff);
  const ppj = (energy * clamp(i.ppj, 0, 100)) / 100, ppn = (energy * clamp(i.ppn, 0, 100)) / 100;
  const admin = energy ? pos(i.admin) : 0;
  const stamp = energy + ppj + ppn > STAMP_FROM ? STAMP : 0;
  return { energy, ppj, ppn, admin, stamp, total: energy + ppj + ppn + admin + stamp };
}

export interface Appliance { watts: number; hours: number; days: number; qty: number }
/** kWh a month per appliance and together. */
export function applianceUse(list: Appliance[]): { rows: number[]; total: number } {
  const rows = list.map(a => (pos(a.watts) * clamp(a.hours, 0, 24) * clamp(a.days, 0, 31) * Math.floor(pos(a.qty))) / 1000);
  return { rows, total: rows.reduce((s, k) => s + k, 0) };
}
