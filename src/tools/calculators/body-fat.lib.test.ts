import { describe, it, expect } from 'vitest';
import { navyBodyFat, fatCategory, idealWeights, bmiRanges, waistHeight, waistOverLimit, KEMENKES_2014, bmiBand } from './body-fat.lib';

describe('navyBodyFat', () => {
  it('matches published worked examples', () => {
    // Women, 165 cm tall, neck 33, waist 75, hip 100: 29.4 %.
    expect(navyBodyFat({ sex: 'female', height: 165, neck: 33, waist: 75, hip: 100 })).toBeCloseTo(29.4, 1);
    // Men, 178 cm tall, neck 38, waist 85: worked by hand with the log10 equation, 16.4 %.
    expect(navyBodyFat({ sex: 'male', height: 178, neck: 38, waist: 85, hip: 0 })).toBeCloseTo(16.4, 1);
  });
  it('returns null when the measurements cannot be right', () => {
    expect(navyBodyFat({ sex: 'male', height: 178, neck: 90, waist: 85, hip: 0 })).toBeNull();
    expect(navyBodyFat({ sex: 'male', height: 0, neck: 38, waist: 85, hip: 0 })).toBeNull();
    expect(navyBodyFat({ sex: 'female', height: 165, neck: 33, waist: 75, hip: 0 })).toBeNull();
    expect(navyBodyFat({ sex: 'male', height: 178, neck: 84, waist: 85, hip: 0 })).toBeNull();
    expect(navyBodyFat({ sex: 'male', height: 178, neck: 38, waist: 9999, hip: 0 })).toBeNull();
  });
});

describe('fatCategory', () => {
  it('uses the ACE bands without gaps', () => {
    expect(fatCategory('male', 5.9)).toBe('essential');
    expect(fatCategory('male', 6)).toBe('athlete');
    expect(fatCategory('male', 14)).toBe('fitness');
    expect(fatCategory('male', 17.9)).toBe('fitness');
    expect(fatCategory('male', 18)).toBe('average');
    expect(fatCategory('male', 25)).toBe('high');
    expect(fatCategory('female', 13.9)).toBe('essential');
    expect(fatCategory('female', 21)).toBe('fitness');
    expect(fatCategory('female', 29.4)).toBe('average');
    expect(fatCategory('female', 32)).toBe('high');
  });
});

describe('idealWeights', () => {
  it('gives Broca, Devine and Robinson', () => {
    const m = idealWeights('male', 170);
    expect(m.broca).toBeCloseTo(63, 5);
    expect(m.devine).toBeCloseTo(65.94, 1);
    expect(m.robinson).toBeCloseTo(65.17, 1);
    const f = idealWeights('female', 160);
    expect(f.broca).toBeCloseTo(51, 5);
    expect(f.devine).toBeCloseTo(52.38, 1);
    expect(f.robinson).toBeCloseTo(54.09, 1);
  });
  it('leaves Devine and Robinson out below 5 feet, where they are not defined', () => {
    expect(idealWeights('female', 150)).toEqual({ broca: 42.5, devine: null, robinson: null });
  });
});

describe('BMI and waist', () => {
  it('gives healthy ranges by cut-off', () => {
    const r = bmiRanges(170);
    expect(r.who.min).toBeCloseTo(53.5, 1);
    expect(r.who.max).toBeCloseTo(72.0, 1);
    expect(r.kemenkes.max).toBeCloseTo(72.25, 2);
    expect(r.asia.max).toBeCloseTo(66.2, 1);
  });
  it('names the Kemenkes 2014 band', () => {
    expect(bmiBand(18.4, KEMENKES_2014)).toBe('thin');
    expect(bmiBand(18.5, KEMENKES_2014)).toBe('normal');
    expect(bmiBand(25, KEMENKES_2014)).toBe('normal');
    expect(bmiBand(25.1, KEMENKES_2014)).toBe('over');
    expect(bmiBand(27.1, KEMENKES_2014)).toBe('obese');
  });
  it('rates waist to height as NICE does', () => {
    expect(waistHeight(85, 170)).toEqual({ ratio: 0.5, level: 'raised' });
    expect(waistHeight(84, 170).level).toBe('healthy');
    expect(waistHeight(102, 170).level).toBe('high');
    expect(waistHeight(60, 170).level).toBe('low');
  });
  it('checks the waist limit of Kemenkes', () => {
    expect(waistOverLimit('male', 90)).toBe(false);
    expect(waistOverLimit('male', 91)).toBe(true);
    expect(waistOverLimit('female', 80.5)).toBe(true);
  });
});
