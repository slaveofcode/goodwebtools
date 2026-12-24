/**
 * Consumer-loan instalments (KTA, motor/car loans, cicilan): flat interest, where
 * every month's interest is charged on the original amount, and annuity
 * ("efektif/anuitas") interest on the remaining balance (reusing kpr.lib).
 * Plus the effective yearly rate a flat rate really costs. Pure.
 */
import { buildSchedule, monthlyPayment, type ScheduleRow } from './kpr.lib';

export type RatePer = 'month' | 'year';
export type LoanMethod = 'flat' | 'annuity';

export interface LoanInput {
  /** Price or amount before down payment. */
  amount: number;
  /** Down payment in percent of `amount` (optional). */
  dpPct?: number;
  /** One-off admin/provision fee in rupiah (optional). */
  adminFee?: number;
  months: number;
  rate: number;
  ratePer: RatePer;
  method: LoanMethod;
}

export interface MethodSummary { monthly: number; totalInterest: number; totalPaid: number }

export interface LoanResult extends MethodSummary {
  dp: number;
  principal: number;
  adminFee: number;
  /** DP + admin fee + all instalments. */
  totalCost: number;
  annualRate: number;
  schedule: ScheduleRow[];
  compare: { flat: MethodSummary; annuity: MethodSummary; flatEffectiveRate: number };
}

export function annualRate(rate: number, per: RatePer): number {
  return per === 'month' ? rate * 12 : rate;
}

function flatSchedule(principal: number, yearlyPct: number, months: number): ScheduleRow[] {
  if (principal <= 0 || months <= 0) return [];
  const interest = (principal * yearlyPct) / 100 / 12;
  const part = principal / months;
  return Array.from({ length: months }, (_, i) => ({
    month: i + 1, interest, principal: part, balance: i === months - 1 ? 0 : principal - part * (i + 1),
  }));
}

function summarize(schedule: ScheduleRow[], principal: number): MethodSummary {
  if (!schedule.length) return { monthly: 0, totalInterest: 0, totalPaid: 0 };
  const totalInterest = schedule.reduce((s, r) => s + r.interest, 0);
  return { monthly: schedule[0].interest + schedule[0].principal, totalInterest, totalPaid: principal + totalInterest };
}

/**
 * The yearly annuity rate (percent, nominal, monthly compounding) whose instalment
 * equals the flat instalment — what the flat rate really costs.
 */
export function flatToEffective(flatYearlyPct: number, months: number): number {
  if (flatYearlyPct <= 0 || months <= 0) return 0;
  const target = 1 / months + flatYearlyPct / 100 / 12; // flat instalment per rupiah borrowed
  let lo = 0;
  let hi = 10; // 1000%/month upper bound
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const pay = monthlyPayment(1, mid * 1200, months);
    if (pay > target) hi = mid; else lo = mid;
  }
  return ((lo + hi) / 2) * 1200;
}

export function calcLoan(i: LoanInput): LoanResult {
  const amount = Math.max(0, i.amount || 0);
  const dp = Math.round((amount * Math.min(100, Math.max(0, i.dpPct ?? 0))) / 100);
  const principal = amount - dp;
  const months = Math.max(0, Math.floor(i.months || 0));
  const yearly = Math.max(0, annualRate(i.rate || 0, i.ratePer));
  const adminFee = Math.max(0, i.adminFee ?? 0);

  const flatRows = flatSchedule(principal, yearly, months);
  const annuityRows = buildSchedule(principal, yearly, months);
  const flat = summarize(flatRows, principal);
  const annuity = summarize(annuityRows, principal);
  if (annuityRows.length) annuity.monthly = monthlyPayment(principal, yearly, months);
  const chosen = i.method === 'flat' ? flat : annuity;

  return {
    ...chosen,
    dp, principal, adminFee,
    totalCost: chosen.totalPaid > 0 ? dp + adminFee + chosen.totalPaid : 0,
    annualRate: yearly,
    schedule: i.method === 'flat' ? flatRows : annuityRows,
    compare: { flat, annuity, flatEffectiveRate: flatToEffective(yearly, months) },
  };
}
