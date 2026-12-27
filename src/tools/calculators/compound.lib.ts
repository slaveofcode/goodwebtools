/**
 * Compound growth with monthly deposits, the reverse question (what does it take to reach a
 * goal), and Indonesian time deposits with final tax. Pure.
 */
export interface Plan {
  initial: number; monthly: number;
  /** % per year, compounded `perYear` times a year. */
  rate: number; perYear: number;
  years: number;
  /** Monthly deposits go in at the start of the month instead of the end. */
  atStart: boolean;
  /** % the monthly deposit goes up every year. */
  raise: number;
  /** % per year. */
  inflation: number;
}
export interface GrowthRow { months: number; paid: number; interest: number; balance: number; real: number }
export type PlanError = 'money' | 'years' | 'rate' | 'large';
export type GoalKind = 'monthly' | 'initial' | 'years' | 'rate';

export const MAX_YEARS = 100, MAX_RATE = 100, MAX_MONEY = 1e15;

/** Growth in one month that matches the stated compounding over a year. */
const monthFactor = (rate: number, perYear: number) => (1 + rate / 100 / perYear) ** (perYear / 12);
const priceFactor = (inflation: number, months: number) => (1 + inflation / 100) ** (months / 12);
export const effectiveRate = (rate: number, perYear: number) => ((1 + rate / 100 / perYear) ** perYear - 1) * 100;
export const doublingYears = (rate: number, perYear: number) => (rate > 0 ? Math.log(2) / (perYear * Math.log(1 + rate / 100 / perYear)) : Infinity);

export function checkPlan(p: Plan): PlanError | null {
  if (!(p.initial > 0 || p.monthly > 0)) return 'money';
  if (p.initial > MAX_MONEY || p.monthly > MAX_MONEY) return 'large';
  if (!(Math.round(p.years * 12) >= 1 && p.years <= MAX_YEARS)) return 'years';
  if (![p.rate, p.raise, p.inflation].every(x => x >= 0 && x <= MAX_RATE)) return 'rate';
  return null;
}

/** Runs month by month; `each` may stop the run by returning true. */
function run(p: Plan, months: number, each: (m: number, balance: number, paid: number) => boolean | void) {
  const f = monthFactor(p.rate, p.perYear);
  let balance = p.initial, paid = p.initial;
  for (let m = 1; m <= months; m++) {
    const put = p.monthly * (1 + p.raise / 100) ** Math.floor((m - 1) / 12);
    balance = p.atStart ? (balance + put) * f : balance * f + put;
    paid += put;
    if (each(m, balance, paid)) return;
  }
}
const endOf = (p: Plan, months: number) => { let b = p.initial; run(p, months, (_, x) => { b = x; }); return b; };

/** One row for the start, one per full year and one for the end. */
export function grow(p: Plan): GrowthRow[] {
  const months = Math.round(p.years * 12), row = (m: number, balance: number, paid: number): GrowthRow => ({ months: m, paid, balance, interest: p.rate === 0 ? 0 : balance - paid, real: balance / priceFactor(p.inflation, m) });
  const out = [row(0, p.initial, p.initial)];
  run(p, months, (m, b, paid) => { if (m % 12 === 0 || m === months) out.push(row(m, b, paid)); });
  return out;
}

/**
 * The missing piece of a plan that ends at `goal`. 'reached' when nothing (more) is needed,
 * 'never' when no answer within 100 years or 100% a year exists. With `todayMoney` the goal grows with inflation.
 */
export function solveGoal(p: Plan, goal: number, kind: GoalKind, todayMoney: boolean): number | 'reached' | 'never' {
  const months = Math.round(p.years * 12), at = (m: number) => goal * (todayMoney ? priceFactor(p.inflation, m) : 1);
  if (kind === 'years') {
    if (p.initial >= goal) return 'reached';
    let found: number | 'never' = 'never';
    // A tiny tolerance, so a goal hit exactly is not missed by a rounding error.
    run(p, MAX_YEARS * 12, (m, b) => { if (b >= at(m) * (1 - 1e-12)) { found = m / 12; return true; } });
    return found;
  }
  const target = at(months);
  if (kind === 'rate') {
    if (endOf({ ...p, rate: 0 }, months) >= target) return 'reached';
    if (endOf({ ...p, rate: MAX_RATE }, months) < target) return 'never';
    let lo = 0, hi = MAX_RATE;
    for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (endOf({ ...p, rate: mid }, months) < target) lo = mid; else hi = mid; }
    return hi;
  }
  // The final balance is a straight line in either amount.
  const base = endOf({ ...p, [kind]: 0 }, months), slope = endOf({ ...p, initial: 0, monthly: 0, [kind]: 1 }, months);
  return base >= target ? 'reached' : (target - base) / slope;
}

/** Final income tax on deposit interest, PP 131/2000 as amended by PP 123/2015: 20%, none up to a balance of Rp7.5 million. */
export const DEPOSIT_TAX = { rate: 20, free: 7_500_000 };
export interface Deposit {
  principal: number; rate: number;
  /** Months per term, and how many terms in a row. */
  tenor: number; rolls: number;
  /** Interest joins the principal at each roll-over. */
  compound: boolean;
  tax: number; taxFree: number;
  /** The customer's savings and deposits at this bank are above the tax-free limit in total. */
  other: boolean;
}
export interface DepositRow { term: number; start: number; gross: number; tax: number; net: number }
export function deposito(d: Deposit) {
  const rows: DepositRow[] = [];
  let balance = d.principal, gross = 0, tax = 0;
  for (let term = 1; term <= d.rolls; term++) {
    const g = (balance * d.rate * d.tenor) / 1200, x = d.other || balance > d.taxFree ? (g * d.tax) / 100 : 0;
    rows.push({ term, start: balance, gross: g, tax: x, net: g - x });
    gross += g; tax += x;
    if (d.compound) balance += g - x;
  }
  const net = gross - tax;
  return { rows, gross, tax, net, end: d.principal + net };
}
