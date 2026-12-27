import { describe, it, expect } from 'vitest';
import { parseTime, formatTime, solve, splits, riegel, kmPerHour, KM_PER_MILE, RACES, paceForSpeed } from './pace.lib';

describe('parseTime', () => {
  it('reads minutes:seconds and hours', () => {
    expect(parseTime('5:30')).toBe(330);
    expect(parseTime('1:45:00')).toBe(6300);
    expect(parseTime('1.45.00')).toBe(6300);
    expect(parseTime("5'30\"")).toBe(330);
    expect(parseTime('6')).toBe(360);
    expect(parseTime('90:00')).toBe(5400);
    expect(parseTime('0:45')).toBe(45);
  });
  it('rejects what is not a time', () => {
    for (const bad of ['', 'abc', '5:75', '1:75:00', '0', '0:00', '1:2:3:4', '-5:00', '999999:00']) expect(parseTime(bad), bad).toBeNull();
  });
});

describe('formatTime', () => {
  it('rounds to the second', () => {
    expect(formatTime(330)).toBe('5:30');
    expect(formatTime(3600)).toBe('1:00:00');
    expect(formatTime(3599.7)).toBe('1:00:00');
    expect(formatTime(341.28)).toBe('5:41');
  });
});

describe('solve', () => {
  it('finds the missing one', () => {
    expect(solve({ km: 10, secPerKm: 300 })).toEqual({ km: 10, secPerKm: 300, sec: 3000 });
    const marathon = solve({ km: 42.195, sec: 4 * 3600 })!;
    expect(formatTime(marathon.secPerKm)).toBe('5:41');
    expect(formatTime(marathon.secPerKm * KM_PER_MILE)).toBe('9:09');
    expect(solve({ sec: 1800, secPerKm: 360 })!.km).toBeCloseTo(5, 10);
  });
  it('gives null for nonsense', () => {
    expect(solve({ km: 0, sec: 100 })).toBeNull();
    expect(solve({ km: 10 })).toBeNull();
  });
});

describe('speed', () => {
  it('converts both ways', () => {
    expect(kmPerHour(300)).toBe(12);
    expect(paceForSpeed(10)).toBe(360);
  });
});

describe('splits', () => {
  it('ends with the part that is left', () => {
    const s = splits(21.0975, 300, 5);
    expect(s.map(x => x.at)).toEqual([5, 10, 15, 20, 21.0975]);
    expect(formatTime(s[0].total)).toBe('25:00');
    expect(formatTime(s[4].total)).toBe('1:45:29');
    expect(formatTime(s[4].lap)).toBe('5:29');
  });
  it('has no tiny last split when the distance divides evenly', () => {
    expect(splits(10, 300, 1)).toHaveLength(10);
    expect(splits(5 * KM_PER_MILE, 300, KM_PER_MILE)).toHaveLength(5);
  });
  it('can start slower and finish faster around the same total', () => {
    const s = splits(10, 300, 1, 4);
    expect(s[9].total).toBeCloseTo(3000, 6);
    expect(s[0].lap).toBeGreaterThan(300);
    expect(s[9].lap).toBeLessThan(300);
    expect(s[4].total / (3000 - s[4].total)).toBeCloseTo(1.04, 2);
  });
  it('stops at 500 rows', () => expect(splits(100000, 300, 1)).toHaveLength(500));
});

describe('riegel', () => {
  it('predicts 41:42 for 10 km from a 20-minute 5 km', () => {
    expect(formatTime(riegel(1200, 5, 10))).toBe('41:42');
  });
  it('is the same time for the same distance', () => expect(riegel(1200, 5, 5)).toBe(1200));
});

it('has the official race distances', () => {
  expect(Object.fromEntries(RACES.map(r => [r.id, r.km]))).toMatchObject({ '5k': 5, '10k': 10, half: 21.0975, full: 42.195 });
});
