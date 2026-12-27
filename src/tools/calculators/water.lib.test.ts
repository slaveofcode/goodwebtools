import { describe, it, expect } from 'vitest';
import { akgWater, waterNeed, drinkTimes, checkWater, type WaterInput } from './water.lib';

const base: WaterInput = { sex: 'male', age: 30, kg: 70, perKg: 35, exercise: 0, climate: 'mild', state: 'none' };

describe('akgWater (Permenkes 28/2019)', () => {
  it('reads the table', () => {
    expect(akgWater('male', 19)).toBe(2500);
    expect(akgWater('male', 64)).toBe(2500);
    expect(akgWater('male', 65)).toBe(1800);
    expect(akgWater('male', 81)).toBe(1600);
    expect(akgWater('female', 25)).toBe(2350);
    expect(akgWater('female', 16)).toBe(2150);
    expect(akgWater('female', 70)).toBe(1550);
    expect(akgWater('female', 90)).toBe(1400);
    expect(akgWater('male', 5)).toBe(1450);
    expect(akgWater('female', 5)).toBe(1450);
  });
  it('adds for pregnancy and breastfeeding', () => {
    expect(akgWater('female', 25, 'pregnant')).toBe(2650);
    expect(akgWater('female', 25, 'nursing6')).toBe(3150);
    expect(akgWater('female', 25, 'nursing12')).toBe(3000);
    expect(akgWater('male', 25, 'pregnant')).toBe(2500);
  });
});

describe('waterNeed', () => {
  it('is weight times ml per kg, of which 80% to drink', () => {
    expect(waterNeed(base)).toMatchObject({ base: 2450, extra: 0, exercise: 0, total: 2450, drink: 1960 });
  });
  it('adds exercise fluid by climate (0.4, 0.6, 0.8 litre an hour)', () => {
    expect(waterNeed({ ...base, exercise: 60 }).exercise).toBe(600);
    expect(waterNeed({ ...base, exercise: 30, climate: 'cool' }).exercise).toBe(200);
    const hot = waterNeed({ ...base, exercise: 60, climate: 'hot' });
    expect(hot).toMatchObject({ exercise: 800, heat: 500, total: 3750, drink: 3260 });
  });
  it('uses the AKG figure for children, whatever the weight', () => {
    expect(waterNeed({ ...base, age: 8, kg: 27 }).base).toBe(1650);
  });
  it('adds pregnancy only for women', () => {
    expect(waterNeed({ ...base, sex: 'female', state: 'pregnant' }).extra).toBe(300);
    expect(waterNeed({ ...base, state: 'pregnant' }).extra).toBe(0);
  });
});

describe('drinkTimes', () => {
  it('spreads the glasses from waking to two hours before bed', () => {
    expect(drinkTimes(5, 6 * 60, 22 * 60)).toEqual([360, 570, 780, 990, 1200]);
    expect(drinkTimes(1, 360, 1320)).toEqual([360]);
  });
  it('handles a bedtime after midnight', () => {
    expect(drinkTimes(3, 10 * 60, 2 * 60)).toEqual([600, 1020, 0]);
  });
  it('gives nothing for zero or a day too short to plan', () => {
    expect(drinkTimes(0, 360, 1320)).toEqual([]);
    expect(drinkTimes(5, 360, 400)).toEqual([]);
  });
});

describe('checkWater', () => {
  it('finds bad values', () => {
    expect(checkWater(base)).toBeNull();
    expect(checkWater({ ...base, age: 0 })).toBe('age');
    expect(checkWater({ ...base, age: 200 })).toBe('age');
    expect(checkWater({ ...base, kg: 0 })).toBe('weight');
    expect(checkWater({ ...base, kg: 1000 })).toBe('weight');
    expect(checkWater({ ...base, perKg: 5 })).toBe('perKg');
    expect(checkWater({ ...base, exercise: 2000 })).toBe('exercise');
  });
});
