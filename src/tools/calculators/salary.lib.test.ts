import { describe, it, expect } from 'vitest';
import {
  PTKP, terCategory, terRate, pasal17, annualTax, reconcileYear, bpjs, calcSalary, BPJS_CAPS,
} from './salary.lib';

describe('PTKP and TER category (PMK 101/2016, PP 58/2023 Pasal 3)', () => {
  it('has the PTKP amounts per status', () => {
    expect(PTKP['TK/0']).toBe(54_000_000);
    expect(PTKP['K/0']).toBe(58_500_000);
    expect(PTKP['TK/3']).toBe(67_500_000);
    expect(PTKP['K/3']).toBe(72_000_000);
  });
  it('maps statuses to TER A/B/C', () => {
    expect(['TK/0', 'TK/1', 'K/0'].map(s => terCategory(s as never))).toEqual(['A', 'A', 'A']);
    expect(['TK/2', 'TK/3', 'K/1', 'K/2'].map(s => terCategory(s as never))).toEqual(['B', 'B', 'B', 'B']);
    expect(terCategory('K/3')).toBe('C');
  });
});

describe('TER monthly rates (Lampiran PP 58/2023)', () => {
  it('category A edges', () => {
    expect(terRate('A', 5_400_000)).toBe(0);
    expect(terRate('A', 5_400_001)).toBe(0.25);
    expect(terRate('A', 30_080_000)).toBe(13);
    expect(terRate('A', 35_080_000)).toBe(14);
    expect(terRate('A', 50_080_000)).toBe(18);
    expect(terRate('A', 1_400_000_000)).toBe(33);
    expect(terRate('A', 1_400_000_001)).toBe(34);
  });
  it('category B edges', () => {
    expect(terRate('B', 6_200_000)).toBe(0);
    expect(terRate('B', 9_200_001)).toBe(1.5);
    expect(terRate('B', 1_405_000_001)).toBe(34);
  });
  it('category C edges', () => {
    expect(terRate('C', 6_600_000)).toBe(0);
    expect(terRate('C', 10_950_001)).toBe(1.75);
    expect(terRate('C', 1_419_000_001)).toBe(34);
  });
});

describe('Pasal 17 rates (UU HPP)', () => {
  it('applies the five layers', () => {
    expect(pasal17(60_000_000).tax).toBe(3_000_000);
    expect(pasal17(382_860_000).tax).toBe(64_715_000);
    expect(pasal17(6_000_000_000).tax).toBe(3_000_000 + 28_500_000 + 62_500_000 + 1_350_000_000 + 350_000_000);
  });
});

// Worked example: Lampiran PMK 168/2023, contoh pegawai tetap "Tuan A" (K/0, PT Z), tahun pajak 2024.
describe('PMK 168/2023 worked example — Tuan A, K/0', () => {
  const monthly = [30_080_000, 35_080_000, 30_080_000, 30_080_000, 35_080_000, 30_080_000, 50_080_000,
    30_080_000, 30_080_000, 30_080_000, 30_080_000, 90_080_000];
  it('annual tax 64.715.000 on PKP 382.860.000', () => {
    const a = annualTax({ annualGross: 450_960_000, pension: 1_200_000, zakat: 2_400_000, status: 'K/0' });
    expect(a.biayaJabatan).toBe(6_000_000);
    expect(a.neto).toBe(441_360_000);
    expect(a.ptkp).toBe(58_500_000);
    expect(a.pkp).toBe(382_860_000);
    expect(a.tax).toBe(64_715_000);
  });
  it('withholds 50.120.000 in Jan–Nov via TER A and 14.595.000 in December', () => {
    const r = reconcileYear({ monthlyGross: monthly, pension: 1_200_000, zakat: 2_400_000, status: 'K/0' });
    expect(r.withheld[0]).toBe(3_910_400);
    expect(r.withheld[6]).toBe(9_014_400);
    expect(r.withheldJanNov).toBe(50_120_000);
    expect(r.december).toBe(14_595_000);
  });
});

// Worked example: IAI / SF Consulting slides on PP 58/2023 (Jan 2024), Skenario 1 — TK/0, gaji 5.950.000.
describe('IAI example — TK/0 on Rp5.950.000 a month', () => {
  it('0.5% TER in Jan–Nov, 364.250 in December, 691.500 a year', () => {
    const r = calcSalary({ base: 5_950_000, allowance: 0, status: 'TK/0', month: 12,
      kesehatan: false, jht: false, jp: false, jkk: null, jkm: false });
    expect(r.year.withheld[0]).toBe(29_750);
    expect(r.year.withheldJanNov).toBe(327_250);
    expect(r.year.annual.tax).toBe(691_500);
    expect(r.pph).toBe(364_250);
  });
});

describe('BPJS contributions', () => {
  it('caps Kesehatan at 12 jt and JP at the 2026 cap', () => {
    expect(BPJS_CAPS.kesehatan).toBe(12_000_000);
    expect(BPJS_CAPS.jp).toBe(11_086_300);
    const b = bpjs(15_000_000, { kesehatan: true, jht: true, jp: true, jkk: 0.24, jkm: true });
    expect(b.employee).toEqual({ kesehatan: 120_000, jht: 300_000, jp: 110_863, total: 530_863 });
    expect(b.employer).toEqual({ kesehatan: 480_000, jht: 555_000, jp: 221_726, jkk: 36_000, jkm: 45_000, total: 1_337_726 });
    expect(b.taxableBenefit).toBe(561_000);
  });
  it('below the caps uses the full wage', () => {
    const b = bpjs(5_000_000, { kesehatan: true, jht: true, jp: true, jkk: 0.54, jkm: true });
    expect(b.employee.total).toBe(50_000 + 100_000 + 50_000);
    expect(b.employer.jkk).toBe(27_000);
  });
  it('switched off programmes cost nothing', () => {
    const b = bpjs(8_000_000, { kesehatan: false, jht: false, jp: false, jkk: null, jkm: false });
    expect(b.employee.total).toBe(0);
    expect(b.employer.total).toBe(0);
    expect(b.taxableBenefit).toBe(0);
  });
});

describe('calcSalary — Rp15 jt, TK/0, all BPJS', () => {
  const input = { base: 12_000_000, allowance: 3_000_000, status: 'TK/0' as const, month: 1,
    kesehatan: true, jht: true, jp: true, jkk: 0.24, jkm: true };
  it('January: TER A 7% on bruto incl. employer JKK/JKM/Kesehatan', () => {
    const r = calcSalary(input);
    expect(r.taxableGross).toBe(15_561_000);
    expect(r.terCategory).toBe('A');
    expect(r.terRate).toBe(7);
    expect(r.pph).toBe(1_089_270);
    expect(r.takeHome).toBe(15_000_000 - 530_863 - 1_089_270);
  });
  it('December reconciles with Pasal 17', () => {
    const r = calcSalary({ ...input, month: 12 });
    expect(r.year.annual.pension).toBe(4_930_356);
    expect(r.year.annual.pkp).toBe(121_801_000);
    expect(r.year.annual.tax).toBe(12_270_150);
    expect(r.year.withheldJanNov).toBe(11_981_970);
    expect(r.pph).toBe(288_180);
  });
  it('a one-off bonus in March raises that month’s TER and lowers December', () => {
    const r = calcSalary({ ...input, month: 3, nonFixed: 10_000_000 });
    expect(r.taxableGross).toBe(25_561_000);
    expect(r.terRate).toBe(10);
    expect(r.pph).toBe(2_556_100);
    expect(r.year.december).toBeLessThan(r.year.annual.tax);
  });
  it('December can be a refund when Jan–Nov over-withheld', () => {
    const r = calcSalary({ ...input, month: 12, nonFixed: 0, base: 0, allowance: 0 });
    expect(r.pph).toBe(0);
    const big = calcSalary({ ...input, month: 6, nonFixed: 200_000_000 });
    expect(big.year.december).toBeLessThan(0);
  });
});
