import { describe, it, expect } from 'vitest';
import {
  toSeconds, sumRows, parts, hms, between, decimalHours, readDuration, sheetTotals, payFor, sheetCsv, type DayRow,
} from './worktime.lib';

describe('adding and subtracting', () => {
  it('adds mixed rows and carries over', () => {
    expect(hms(sumRows([{ sign: 1, h: 2, m: 45, s: 30 }, { sign: 1, h: 1, m: 30, s: 45 }]))).toBe('4:16:15');
    expect(hms(sumRows([{ sign: 1, h: 0, m: 90, s: 0 }, { sign: -1, h: 0, m: 30, s: 0 }]))).toBe('1:00:00');
  });
  it('can go below zero', () => {
    expect(hms(sumRows([{ sign: 1, h: 1, m: 0, s: 0 }, { sign: -1, h: 2, m: 15, s: 0 }]))).toBe('-1:15:00');
  });
  it('splits into days', () => {
    expect(parts(toSeconds(49, 5, 7))).toEqual({ negative: false, days: 2, hours: 1, minutes: 5, seconds: 7 });
    expect(hms(0)).toBe('0:00:00');
  });
});

describe('between', () => {
  it('counts across midnight and takes the break off', () => {
    expect(between('09:00', '17:30', 60)).toEqual({ minutes: 450, overnight: false, breakTooLong: false });
    expect(between('22:00', '06:00', 30)).toEqual({ minutes: 450, overnight: true, breakTooLong: false });
    expect(between('08:00', '08:00', 0)).toEqual({ minutes: 0, overnight: false, breakTooLong: false });
    expect(between('08:00', '09:00', 90)).toEqual({ minutes: 0, overnight: false, breakTooLong: true });
  });
  it('is null until both times are there', () => {
    expect(between('', '17:00', 0)).toBeNull();
    expect(between('08:00', '99:00', 0)).toBeNull();
  });
});

describe('decimal hours', () => {
  it('converts both ways', () => {
    expect(decimalHours(465)).toBe(7.75);
    expect(readDuration('7,75')).toBe(465);
    expect(readDuration('7.75')).toBe(465);
    expect(readDuration('7:45')).toBe(465);
    expect(readDuration('0:05')).toBe(5);
    expect(readDuration('8')).toBe(480);
  });
  it('rejects the rest', () => {
    for (const bad of ['', 'abc', '7:75', '1:2:3', '-3', '9999999']) expect(readDuration(bad), bad).toBeNull();
  });
});

const week = (hours: [string, string, number][]): DayRow[] => hours.map(([start, end, rest]) => ({ start, end, rest }));
const nineToFive = week(Array(5).fill(['08:00', '17:00', 60]));

describe('timesheet', () => {
  it('adds the days', () => {
    const t = sheetTotals([...nineToFive, { start: '', end: '', rest: 0 }]);
    expect(t.minutes).toBe(2400);
    expect(t.days).toBe(5);
    expect(t.rows[5]).toBeNull();
  });
  it('pays plain hours', () => {
    expect(payFor([480, 465], { rate: 20_000, per: 'none', limit: 0, factor: 1.5 })).toEqual({ regular: 945, overtime: 0, pay: 315_000 });
  });
  it('pays more above a weekly or a daily limit', () => {
    const nine = [540, 540, 540, 540, 540];
    // 40 hours at 10 plus 5 hours at 15.
    expect(payFor(nine, { rate: 10, per: 'week', limit: 40, factor: 1.5 })).toEqual({ regular: 2400, overtime: 300, pay: 475 });
    // 8 hours at 10 plus 2 at 20; the short day does not make up for it.
    expect(payFor([600, 360], { rate: 10, per: 'day', limit: 8, factor: 2 })).toEqual({ regular: 840, overtime: 120, pay: 180 });
  });
});

describe('sheetCsv', () => {
  it('writes one line a day and a total', () => {
    const csv = sheetCsv(week([['08:00', '17:00', 60], ['', '', 0]]), ['Mon', 'Tue'], ['Day', 'Start', 'End', 'Break', 'Hours', 'Decimal'], 'Total');
    expect(csv).toBe('Day,Start,End,Break,Hours,Decimal\r\nMon,08:00,17:00,60,8:00,8\r\nTue,,,,,\r\nTotal,,,,8:00,8\r\n');
  });
});
