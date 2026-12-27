/**
 * How much water a day. Pure; millilitres and kilograms.
 *
 * - Reference: AKG, Permenkes 28/2019 (table "Air", ml per person per day).
 * - Adults by weight: a rule of thumb in ml per kg, which the user can change.
 * - Exercise: 0.4 to 0.8 litre an hour, the starting range in the ACSM 2007
 *   position stand, lower when cool and higher when hot.
 * - Food covers about a fifth of the total (EFSA 2010: 20 to 30%).
 */
import type { Sex } from './tdee.lib';

export type Climate = 'cool' | 'mild' | 'hot';
export type BodyState = 'none' | 'pregnant' | 'nursing6' | 'nursing12';

export interface WaterInput {
  sex: Sex; age: number; kg: number;
  perKg: number;
  /** Minutes of exercise a day. */
  exercise: number;
  climate: Climate;
  state: BodyState;
}

// [first age, ml]
const CHILD: [number, number][] = [[1, 1150], [4, 1450], [7, 1650]];
const AKG: Record<Sex, [number, number][]> = {
  male: [...CHILD, [10, 1850], [13, 2100], [16, 2300], [19, 2500], [65, 1800], [81, 1600]],
  female: [...CHILD, [10, 1850], [13, 2100], [16, 2150], [19, 2350], [65, 1550], [81, 1400]],
};
const STATE_EXTRA: Record<BodyState, number> = { none: 0, pregnant: 300, nursing6: 800, nursing12: 650 };

export const stateExtra = (sex: Sex, state: BodyState): number => (sex === 'female' ? STATE_EXTRA[state] : 0);

export function akgWater(sex: Sex, age: number, state: BodyState = 'none'): number {
  const row = AKG[sex].filter(([from]) => age >= from).pop() ?? AKG[sex][0];
  return row[1] + stateExtra(sex, state);
}

export const FOOD_SHARE = 0.2;
export const PER_HOUR: Record<Climate, number> = { cool: 400, mild: 600, hot: 800 };
/** Extra for a day in the heat: a rule of thumb, no guideline gives one figure. */
export const HEAT_EXTRA = 500;

export interface WaterNeed { base: number; extra: number; heat: number; exercise: number; total: number; drink: number }

export function waterNeed(i: WaterInput): WaterNeed {
  const base = i.age < 19 ? akgWater(i.sex, i.age) : i.kg * i.perKg;
  const extra = stateExtra(i.sex, i.state);
  const heat = i.climate === 'hot' ? HEAT_EXTRA : 0;
  const exercise = (i.exercise / 60) * PER_HOUR[i.climate];
  // Food supplies part of the everyday need; what is sweated out has to be drunk.
  const drink = Math.round((base + extra) * (1 - FOOD_SHARE) + heat + exercise);
  return { base: Math.round(base), extra, heat, exercise: Math.round(exercise), total: Math.round(base + extra + heat + exercise), drink };
}

export type WaterError = 'age' | 'weight' | 'perKg' | 'exercise';

export function checkWater(i: WaterInput): WaterError | null {
  if (!(i.age >= 1 && i.age <= 120)) return 'age';
  if (i.age >= 19 && !(i.kg >= 25 && i.kg <= 300)) return 'weight';
  if (i.age >= 19 && !(i.perKg >= 20 && i.perKg <= 50)) return 'perKg';
  if (!(i.exercise >= 0 && i.exercise <= 600)) return 'exercise';
  return null;
}

/** Times (minutes after midnight) for n glasses, from waking until two hours before bed. */
export function drinkTimes(n: number, wake: number, bed: number): number[] {
  const awake = (bed - wake + 1440) % 1440 - 120;
  if (n <= 0 || awake < 60) return [];
  if (n === 1) return [wake];
  return Array.from({ length: n }, (_, i) => Math.round(wake + (awake * i) / (n - 1)) % 1440);
}
