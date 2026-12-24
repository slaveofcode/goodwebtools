/**
 * Indonesian net-salary maths: BPJS contributions, PPh 21 withholding with the
 * monthly effective rates (TER) for January–November and the December
 * reconciliation with the Pasal 17 progressive rates. Pure, no I/O.
 *
 * Sources (valid as of December 2026; check again when rules change):
 * - PP 58/2023 Lampiran — TER bulanan categories A, B, C (in force since 1 Jan 2024).
 * - PMK 168/2023 — PPh 21 rules: what counts as bruto (employer JKK, JKM and BPJS
 *   Kesehatan premiums), deductions (biaya jabatan 5% max Rp6.000.000/yr, employee
 *   pension and JHT/JP contributions, zakat via employer), December = annual tax − TER withheld.
 * - UU 7/2021 (HPP) Pasal 17 ayat 1a — 5/15/25/30/35% layers; PMK 101/2016 — PTKP.
 * - BPJS Kesehatan (Perpres 82/2018 jo. 64/2020 and 59/2024): 5% of wage, employer 4% /
 *   employee 1%, wage cap Rp12.000.000.
 * - BPJS Ketenagakerjaan (PP 44/2015, PP 46/2015, PP 45/2015): JHT 5.7% (employer 3.7%,
 *   employee 2%), JKK 0.24–1.74% by risk tier and JKM 0.30% employer-paid, JP 3% (employer
 *   2%, employee 1%) with the wage cap Rp11.086.300 from March 2026 (BPJS Ketenagakerjaan
 *   letter B/1226/022026; it changes every March).
 */

export type PtkpStatus = 'TK/0' | 'TK/1' | 'TK/2' | 'TK/3' | 'K/0' | 'K/1' | 'K/2' | 'K/3';
export type TerCategory = 'A' | 'B' | 'C';

export const PTKP_STATUSES: PtkpStatus[] = ['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'];

/** Annual PTKP: Rp54 jt for the taxpayer, +4,5 jt when married, +4,5 jt per dependant (max 3). */
export const PTKP: Record<PtkpStatus, number> = {
  'TK/0': 54_000_000, 'TK/1': 58_500_000, 'TK/2': 63_000_000, 'TK/3': 67_500_000,
  'K/0': 58_500_000, 'K/1': 63_000_000, 'K/2': 67_500_000, 'K/3': 72_000_000,
};

export function terCategory(status: PtkpStatus): TerCategory {
  if (status === 'TK/0' || status === 'TK/1' || status === 'K/0') return 'A';
  if (status === 'K/3') return 'C';
  return 'B';
}

// [upper bound of the monthly gross (inclusive), rate %]; the last row has no upper bound.
type Row = [number, number];
const TER: Record<TerCategory, Row[]> = {
  A: [
    [5_400_000, 0], [5_650_000, 0.25], [5_950_000, 0.5], [6_300_000, 0.75], [6_750_000, 1], [7_500_000, 1.25],
    [8_550_000, 1.5], [9_650_000, 1.75], [10_050_000, 2], [10_350_000, 2.25], [10_700_000, 2.5], [11_050_000, 3],
    [11_600_000, 3.5], [12_500_000, 4], [13_750_000, 5], [15_100_000, 6], [16_950_000, 7], [19_750_000, 8],
    [24_150_000, 9], [26_450_000, 10], [28_000_000, 11], [30_050_000, 12], [32_400_000, 13], [35_400_000, 14],
    [39_100_000, 15], [43_850_000, 16], [47_800_000, 17], [51_400_000, 18], [56_300_000, 19], [62_200_000, 20],
    [68_600_000, 21], [77_500_000, 22], [89_000_000, 23], [103_000_000, 24], [125_000_000, 25], [157_000_000, 26],
    [206_000_000, 27], [337_000_000, 28], [454_000_000, 29], [550_000_000, 30], [695_000_000, 31], [910_000_000, 32],
    [1_400_000_000, 33], [Infinity, 34],
  ],
  B: [
    [6_200_000, 0], [6_500_000, 0.25], [6_850_000, 0.5], [7_300_000, 0.75], [9_200_000, 1], [10_750_000, 1.5],
    [11_250_000, 2], [11_600_000, 2.5], [12_600_000, 3], [13_600_000, 4], [14_950_000, 5], [16_400_000, 6],
    [18_450_000, 7], [21_850_000, 8], [26_000_000, 9], [27_700_000, 10], [29_350_000, 11], [31_450_000, 12],
    [33_950_000, 13], [37_100_000, 14], [41_100_000, 15], [45_800_000, 16], [49_500_000, 17], [53_800_000, 18],
    [58_500_000, 19], [64_000_000, 20], [71_000_000, 21], [80_000_000, 22], [93_000_000, 23], [109_000_000, 24],
    [129_000_000, 25], [163_000_000, 26], [211_000_000, 27], [374_000_000, 28], [459_000_000, 29], [555_000_000, 30],
    [704_000_000, 31], [957_000_000, 32], [1_405_000_000, 33], [Infinity, 34],
  ],
  C: [
    [6_600_000, 0], [6_950_000, 0.25], [7_350_000, 0.5], [7_800_000, 0.75], [8_850_000, 1], [9_800_000, 1.25],
    [10_950_000, 1.5], [11_200_000, 1.75], [12_050_000, 2], [12_950_000, 3], [14_150_000, 4], [15_550_000, 5],
    [17_050_000, 6], [19_500_000, 7], [22_700_000, 8], [26_600_000, 9], [28_100_000, 10], [30_100_000, 11],
    [32_600_000, 12], [35_400_000, 13], [38_900_000, 14], [43_000_000, 15], [47_400_000, 16], [51_200_000, 17],
    [55_800_000, 18], [60_400_000, 19], [66_700_000, 20], [74_500_000, 21], [83_200_000, 22], [95_600_000, 23],
    [110_000_000, 24], [134_000_000, 25], [169_000_000, 26], [221_000_000, 27], [390_000_000, 28], [463_000_000, 29],
    [561_000_000, 30], [709_000_000, 31], [965_000_000, 32], [1_419_000_000, 33], [Infinity, 34],
  ],
};

/** TER rate in percent for a month's gross income. */
export function terRate(category: TerCategory, monthlyGross: number): number {
  const g = Math.max(0, monthlyGross);
  for (const [upper, rate] of TER[category]) if (g <= upper) return rate;
  return 34;
}

/** TER withholding for one month (Jan–Nov), whole rupiah. */
export function terTax(status: PtkpStatus, monthlyGross: number): number {
  if (monthlyGross <= 0) return 0;
  return Math.floor((monthlyGross * terRate(terCategory(status), monthlyGross)) / 100);
}

export interface Layer { rate: number; amount: number; tax: number }

const PASAL17: Row[] = [[60_000_000, 5], [250_000_000, 15], [500_000_000, 25], [5_000_000_000, 30], [Infinity, 35]];

/** Pasal 17 ayat (1) huruf a (UU HPP) on a yearly taxable income (PKP). */
export function pasal17(pkp: number): { tax: number; layers: Layer[] } {
  let rest = Math.max(0, pkp);
  let lower = 0;
  const layers: Layer[] = [];
  for (const [upper, rate] of PASAL17) {
    if (rest <= 0) break;
    const amount = Math.min(rest, upper - lower);
    layers.push({ rate, amount, tax: Math.floor((amount * rate) / 100) });
    rest -= amount;
    lower = upper;
  }
  return { tax: layers.reduce((s, l) => s + l.tax, 0), layers };
}

export const BIAYA_JABATAN_RATE = 0.05;
export const BIAYA_JABATAN_MAX_YEAR = 6_000_000;

export interface AnnualTax {
  gross: number;
  biayaJabatan: number;
  pension: number;
  zakat: number;
  neto: number;
  ptkp: number;
  pkp: number;
  tax: number;
  layers: Layer[];
}

/** Yearly PPh 21 for a permanent employee who worked the whole year. */
export function annualTax(o: { annualGross: number; pension: number; zakat?: number; status: PtkpStatus }): AnnualTax {
  const gross = Math.max(0, o.annualGross);
  const biayaJabatan = Math.min(Math.round(gross * BIAYA_JABATAN_RATE), BIAYA_JABATAN_MAX_YEAR);
  const pension = Math.max(0, o.pension);
  const zakat = Math.max(0, o.zakat ?? 0);
  const neto = Math.max(0, gross - biayaJabatan - pension - zakat);
  const ptkp = PTKP[o.status];
  const pkp = Math.max(0, Math.floor((neto - ptkp) / 1000) * 1000); // PKP is rounded down to whole thousands
  const p = pasal17(pkp);
  return { gross, biayaJabatan, pension, zakat, neto, ptkp, pkp, tax: p.tax, layers: p.layers };
}

export interface YearReconciliation {
  monthlyGross: number[];
  terRates: number[];
  /** TER withheld per month; index 11 (December) holds the December amount. */
  withheld: number[];
  withheldJanNov: number;
  annual: AnnualTax;
  /** December withholding = annual tax − Jan–Nov TER; negative means a refund to the employee. */
  december: number;
}

export function reconcileYear(o: { monthlyGross: number[]; pension: number; zakat?: number; status: PtkpStatus }): YearReconciliation {
  const monthlyGross = Array.from({ length: 12 }, (_, i) => Math.max(0, o.monthlyGross[i] ?? 0));
  const cat = terCategory(o.status);
  const terRates = monthlyGross.map(g => terRate(cat, g));
  const janNov = monthlyGross.slice(0, 11).map(g => terTax(o.status, g));
  const withheldJanNov = janNov.reduce((s, v) => s + v, 0);
  const annual = annualTax({ annualGross: monthlyGross.reduce((s, v) => s + v, 0), pension: o.pension, zakat: o.zakat, status: o.status });
  const december = annual.tax - withheldJanNov;
  return { monthlyGross, terRates, withheld: [...janNov, december], withheldJanNov, annual, december };
}

/** JKK rates by work-risk tier (PP 44/2015), percent of wage, employer-paid. */
export const JKK_TIERS = [0.24, 0.54, 0.89, 1.27, 1.74] as const;

export const BPJS_CAPS = {
  /** BPJS Kesehatan wage cap (Perpres 64/2020). */
  kesehatan: 12_000_000,
  /** Jaminan Pensiun wage cap from March 2026 (BPJS Ketenagakerjaan B/1226/022026). */
  jp: 11_086_300,
};

export interface BpjsOptions { kesehatan: boolean; jht: boolean; jp: boolean; jkk: number | null; jkm: boolean }

export interface BpjsResult {
  employee: { kesehatan: number; jht: number; jp: number; total: number };
  employer: { kesehatan: number; jht: number; jp: number; jkk: number; jkm: number; total: number };
  /** Employer-paid premiums that count as the employee's gross for PPh 21 (JKK, JKM, BPJS Kesehatan). */
  taxableBenefit: number;
  /** Employee JHT + JP, deductible from gross in the annual calculation. */
  deductiblePension: number;
}

const pct = (base: number, rate: number) => Math.round((base * rate) / 100);

/** Monthly BPJS contributions on a wage (base salary + fixed allowances). */
export function bpjs(wage: number, o: BpjsOptions): BpjsResult {
  const w = Math.max(0, wage);
  const kesBase = Math.min(w, BPJS_CAPS.kesehatan);
  const jpBase = Math.min(w, BPJS_CAPS.jp);
  const employee = {
    kesehatan: o.kesehatan ? pct(kesBase, 1) : 0,
    jht: o.jht ? pct(w, 2) : 0,
    jp: o.jp ? pct(jpBase, 1) : 0,
    total: 0,
  };
  employee.total = employee.kesehatan + employee.jht + employee.jp;
  const employer = {
    kesehatan: o.kesehatan ? pct(kesBase, 4) : 0,
    jht: o.jht ? pct(w, 3.7) : 0,
    jp: o.jp ? pct(jpBase, 2) : 0,
    jkk: o.jkk != null ? pct(w, o.jkk) : 0,
    jkm: o.jkm ? pct(w, 0.3) : 0,
    total: 0,
  };
  employer.total = employer.kesehatan + employer.jht + employer.jp + employer.jkk + employer.jkm;
  return {
    employee, employer,
    taxableBenefit: employer.kesehatan + employer.jkk + employer.jkm,
    deductiblePension: employee.jht + employee.jp,
  };
}

export interface SalaryInput extends BpjsOptions {
  base: number;
  allowance: number;
  status: PtkpStatus;
  /** 1 = January … 12 = December. */
  month: number;
  /** One-off income paid in `month` only (bonus, overtime, THR). */
  nonFixed?: number;
  /** Monthly zakat paid through the employer (optional). */
  zakat?: number;
}

export interface SalaryResult {
  wage: number;
  cash: number;
  bpjs: BpjsResult;
  taxableGross: number;
  terCategory: TerCategory;
  /** TER % for the month (Jan–Nov); null in December. */
  terRate: number | null;
  /** PPh 21 withheld this month (December may be negative = refund). */
  pph: number;
  takeHome: number;
  /** Total cost to the employer this month (cash + employer contributions). */
  employerCost: number;
  year: YearReconciliation;
}

/**
 * One month's payslip plus the year view. Assumes the same fixed pay every month
 * of the year and the non-fixed income only in the chosen month.
 */
export function calcSalary(i: SalaryInput): SalaryResult {
  const month = Math.min(12, Math.max(1, Math.round(i.month) || 1));
  const wage = Math.max(0, i.base) + Math.max(0, i.allowance);
  const nonFixed = Math.max(0, i.nonFixed ?? 0);
  const b = bpjs(wage, i);
  const regular = wage + b.taxableBenefit;
  const monthlyGross = Array.from({ length: 12 }, (_, k) => regular + (k === month - 1 ? nonFixed : 0));
  const zakatMonthly = Math.max(0, i.zakat ?? 0);
  const year = reconcileYear({ monthlyGross, pension: b.deductiblePension * 12, zakat: zakatMonthly * 12, status: i.status });
  const taxableGross = monthlyGross[month - 1];
  const pph = year.withheld[month - 1];
  const cash = wage + nonFixed;
  return {
    wage,
    cash,
    bpjs: b,
    taxableGross,
    terCategory: terCategory(i.status),
    terRate: month === 12 ? null : year.terRates[month - 1],
    pph,
    takeHome: cash - b.employee.total - zakatMonthly - pph,
    employerCost: cash + b.employer.total,
    year,
  };
}
