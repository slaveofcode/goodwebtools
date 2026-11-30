import { describe, it, expect } from 'vitest';
import { holidaysFor, monthGrid, dayInfo, longBreaks, holidaysIcs, HOLIDAY_SOURCE } from './kalender.lib';

describe('holidaysFor (SKB 3 Menteri 2027)', () => {
  const h = holidaysFor(2027);
  it('has 18 national holidays and 8 collective leave days', () => {
    expect(h.filter(x => x.type === 'libur')).toHaveLength(18);
    expect(h.filter(x => x.type === 'cuti')).toHaveLength(8);
  });
  it('includes both Isra Mikraj dates of 2027 and Idulfitri on 10–11 March', () => {
    expect(h.filter(x => x.nameId.startsWith('Isra Mikraj')).map(x => x.date)).toEqual(['2027-01-05', '2027-12-26']);
    expect(h.filter(x => x.nameId.startsWith('Idulfitri')).map(x => x.date)).toEqual(['2027-03-10', '2027-03-11']);
  });
  it('is sorted by date and cites the decree', () => {
    expect(h.map(x => x.date)).toEqual([...h.map(x => x.date)].sort());
    expect(HOLIDAY_SOURCE[2027]).toContain('1205');
  });
  it('has nothing for a year without an official list', () => {
    expect(holidaysFor(2031)).toEqual([]);
  });
});

describe('monthGrid', () => {
  it('lays out a month Monday-first with blanks before the 1st', () => {
    const g = monthGrid(2027, 0); // January 2027 starts on a Friday
    expect(g[0].slice(0, 4)).toEqual([null, null, null, null]);
    expect(g[0][4]).toBe(1);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every(w => w.length === 7)).toBe(true);
  });
});

describe('dayInfo', () => {
  it('gives the Javanese pasaran, Hijri date and holiday', () => {
    const d = dayInfo(2027, 7, 17, 'id'); // 17 August 2027
    expect(d.pasaran).toBe('Legi');
    expect(d.holidays.map(x => x.nameId)).toEqual(['Proklamasi Kemerdekaan']);
    expect(d.off).toBe(true);
    expect(dayInfo(2027, 2, 10, 'id').hijri).toBe('1 Syawal 1448 H');
  });
  it('marks Sundays as days off', () => {
    expect(dayInfo(2027, 0, 3, 'en')).toMatchObject({ off: true, holidays: [] });
    expect(dayInfo(2027, 0, 4, 'en').off).toBe(false);
  });
});

describe('longBreaks', () => {
  it('finds the 10-day Idulfitri break (6–15 March 2027)', () => {
    expect(longBreaks(2027)).toContainEqual({ start: '2027-03-06', end: '2027-03-15', days: 10 });
  });
  it('only lists breaks of 3+ days that include a holiday', () => {
    const b = longBreaks(2027);
    expect(b.every(x => x.days >= 3)).toBe(true);
    expect(b).toContainEqual({ start: '2027-01-01', end: '2027-01-03', days: 3 });
  });
});

describe('holidaysIcs', () => {
  it('makes an all-day event per day off', () => {
    const ics = holidaysIcs(2027, 'en');
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(26);
    expect(ics).toContain('DTSTART;VALUE=DATE:20270817');
    expect(ics).toContain('DTEND;VALUE=DATE:20270818');
    expect(ics).toContain('SUMMARY:Independence Day');
  });
});

