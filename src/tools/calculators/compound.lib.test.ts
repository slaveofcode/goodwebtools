import { describe, it, expect } from 'vitest';
import { grow, solveGoal, deposito, effectiveRate, doublingYears, checkPlan, type Plan } from './compound.lib';

const plan = (p: Partial<Plan>): Plan => ({ initial: 0, monthly: 0, rate: 0, years: 10, perYear: 12, atStart: false, raise: 0, inflation: 0, ...p });
const last = (p: Plan) => grow(p).at(-1)!;

describe('growth', () => {
  it('matches the compound interest formula', () => {
    expect(last(plan({ initial: 1000, rate: 5, perYear: 1 })).balance).toBeCloseTo(1628.894627, 5);
    expect(last(plan({ initial: 10000, rate: 5 })).balance).toBeCloseTo(16470.094977, 5);
  });
  it('adds monthly deposits at the end or the start of the month', () => {
    expect(last(plan({ monthly: 100, rate: 6 })).balance).toBeCloseTo(16387.934681, 5);
    expect(last(plan({ monthly: 100, rate: 6, atStart: true })).balance).toBeCloseTo(16469.874354, 5);
  });
  it('raises the deposit each year and handles 0% and part years', () => {
    expect(last(plan({ monthly: 100, years: 2, raise: 10 }))).toMatchObject({ paid: 2520, balance: 2520, interest: 0 });
    const rows = grow(plan({ initial: 500, monthly: 10, years: 1.5 }));
    expect(rows.map(r => r.months)).toEqual([0, 12, 18]);
    expect(rows[2].paid).toBe(680);
  });
  it('shows the value in today’s money', () => {
    expect(last(plan({ initial: 1000, inflation: 3 })).real).toBeCloseTo(744.093915, 5);
  });
  it('gives the effective rate and the doubling time', () => {
    expect(effectiveRate(12, 12)).toBeCloseTo(12.6825030, 6);
    expect(doublingYears(7.2, 1)).toBeCloseTo(9.9696, 3);
    expect(doublingYears(0, 1)).toBe(Infinity);
  });
  it('says what is wrong with the input', () => {
    expect(checkPlan(plan({ initial: 1 }))).toBeNull();
    expect(checkPlan(plan({}))).toBe('money');
    expect(checkPlan(plan({ initial: 1, years: 0 }))).toBe('years');
    expect(checkPlan(plan({ initial: 1, years: 101 }))).toBe('years');
    expect(checkPlan(plan({ initial: 1, rate: 101 }))).toBe('rate');
    expect(checkPlan(plan({ initial: 1e16 }))).toBe('large');
  });
});

describe('goal', () => {
  const p = plan({ initial: 10000, rate: 6 });
  it('finds the monthly deposit', () => expect(solveGoal(p, 1e6, 'monthly', false)).toBeCloseTo(5991.029692, 4));
  it('finds the starting amount', () => expect(solveGoal(plan({ rate: 5, perYear: 1 }), 1628.894627, 'initial', false)).toBeCloseTo(1000, 4));
  it('finds the time in whole months', () => {
    expect(solveGoal(plan({ monthly: 100 }), 1200, 'years', false)).toBe(1);
    expect(solveGoal(plan({ initial: 1000, rate: 7.2, perYear: 1 }), 2000, 'years', false)).toBeCloseTo(10, 5);
    expect(solveGoal(plan({ initial: 1000 }), 2000, 'years', false)).toBe('never');
    expect(solveGoal(plan({ initial: 3000 }), 2000, 'years', false)).toBe('reached');
  });
  it('finds the rate', () => {
    expect(solveGoal(plan({ initial: 1000, perYear: 1 }), 1628.894627, 'rate', false)).toBeCloseTo(5, 5);
    expect(solveGoal(plan({ initial: 1, years: 1 }), 1e9, 'rate', false)).toBe('never');
  });
  it('says when the goal is reached without more', () => {
    expect(solveGoal(plan({ initial: 3000 }), 2000, 'monthly', false)).toBe('reached');
    expect(solveGoal(plan({ monthly: 100 }), 2000, 'initial', false)).toBe('reached');
    expect(solveGoal(plan({ monthly: 100 }), 2000, 'rate', false)).toBe('reached');
  });
  it('can treat the goal as today’s money', () => {
    expect(solveGoal(plan({ years: 10, inflation: 3 }), 744.0939149, 'initial', true)).toBeCloseTo(1000, 4);
  });
});

describe('deposito', () => {
  const d = { principal: 10_000_000, rate: 4, tenor: 1, rolls: 1, compound: false, tax: 20, taxFree: 7_500_000, other: false };
  it('takes 20% tax from the interest', () => {
    const r = deposito(d);
    expect(r.gross).toBeCloseTo(33333.333, 2); expect(r.tax).toBeCloseTo(6666.667, 2); expect(r.net).toBeCloseTo(26666.667, 2); expect(r.end).toBeCloseTo(10026666.667, 2);
  });
  it('rolls over with and without the interest', () => {
    expect(deposito({ ...d, rolls: 12, compound: true }).end).toBeCloseTo(10324735.303, 2);
    expect(deposito({ ...d, rolls: 12 }).end).toBeCloseTo(10_320_000, 2);
    expect(deposito({ ...d, tenor: 12 }).net).toBeCloseTo(320_000, 2);
  });
  it('has no tax up to Rp7.5 million unless the customer holds more at the bank', () => {
    expect(deposito({ ...d, principal: 7_500_000 }).tax).toBe(0);
    expect(deposito({ ...d, principal: 7_500_001 }).tax).toBeGreaterThan(0);
    expect(deposito({ ...d, principal: 7_500_000, other: true }).tax).toBeCloseTo(5000, 6);
  });
  it('starts the tax when the balance grows past the limit', () => {
    const r = deposito({ ...d, principal: 7_400_000, rate: 12, rolls: 3, compound: true });
    expect(r.rows.map(x => x.tax)).toEqual([0, 0, expect.closeTo(15097.48, 4)]);
    expect(r.end).toBeCloseTo(7609129.92, 4);
  });
});
