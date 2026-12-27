import { describe, it, expect } from 'vitest';
import { burned, minutesFor, searchActivities, ACTIVITIES, GROUPS, checkEntry } from './met.lib';

describe('burned', () => {
  it('is MET × kg × hours', () => {
    // 70 kg, running at 6 mph (MET 9.3) for 30 minutes: 9.3 × 70 × 0.5.
    expect(burned(9.3, 70, 30)).toEqual({ total: 325.5, extra: 290.5 });
    expect(burned(1, 60, 60)).toEqual({ total: 60, extra: 0 });
  });
  it('never gives a negative extra', () => expect(burned(0.9, 60, 60).extra).toBe(0));
});

describe('minutesFor', () => {
  it('turns a calorie goal into time', () => {
    expect(minutesFor(325.5, 9.3, 70)).toBeCloseTo(30, 10);
  });
});

describe('ACTIVITIES (2024 Adult Compendium)', () => {
  const met = (code: string) => ACTIVITIES.find(a => a.code === code)?.met;
  it('has the published values', () => {
    expect(met('12050')).toBe(9.3);  // running 6-6.3 mph
    expect(met('17190')).toBe(3.8);  // walking 2.8-3.4 mph
    expect(met('17200')).toBe(4.8);  // walking 3.5-3.9 mph
    expect(met('15030')).toBe(5.5);  // badminton, social
    expect(met('15195')).toBe(7.8);  // futsal
    expect(met('02310')).toBe(6.5);  // zumba
    expect(met('01030')).toBe(8);    // cycling 12-13.9 mph
    expect(met('15551')).toBe(11.8); // rope jumping
    expect(met('07030')).toBe(1);    // sleeping
  });
  it('is complete: unique codes, both languages, a known group', () => {
    expect(new Set(ACTIVITIES.map(a => a.code)).size).toBe(ACTIVITIES.length);
    for (const a of ACTIVITIES) {
      expect(a.code).toMatch(/^\d{5}$/);
      expect(a.en && a.id, a.code).toBeTruthy();
      expect(GROUPS.map(g => g.id), a.code).toContain(a.group);
      expect(a.met).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('searchActivities', () => {
  it('finds in either language', () => {
    expect(searchActivities('badminton').map(a => a.code)).toContain('15030');
    expect(searchActivities('bulu tangkis').map(a => a.code)).toContain('15030');
    expect(searchActivities('MENYAPU').length).toBeGreaterThan(0);
    expect(searchActivities('  ')).toHaveLength(ACTIVITIES.length);
    expect(searchActivities('zzz')).toEqual([]);
  });
});

describe('checkEntry', () => {
  it('finds bad values', () => {
    expect(checkEntry(70, [30])).toBeNull();
    expect(checkEntry(0, [30])).toBe('weight');
    expect(checkEntry(900, [30])).toBe('weight');
    expect(checkEntry(70, [1441])).toBe('minutes');
  });
});
