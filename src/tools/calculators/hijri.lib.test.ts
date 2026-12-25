import { describe, it, expect } from 'vitest';
import { hijriFromGregorian, gregorianFromHijri, hijriMonthLength, isHijriLeapYear, hijriMonthTable, dayDetails, HIJRI_MONTHS, formatHijri } from './hijri.lib';
import { hijriDate } from './kalender.lib';

/** What the browser's islamic-civil calendar (used by kalender-indonesia) says for a Gregorian day. */
function intlCivil(y: number, m: number, d: number) {
  const parts = new Intl.DateTimeFormat('en-u-ca-islamic-civil-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
    .formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
  const n = (t: string) => Number(parts.find(p => p.type === t)!.value.replace(/\D/g, ''));
  return { year: n('year'), month: n('month'), day: n('day') };
}

describe('hijriFromGregorian', () => {
  it('matches well-known dates (tabular civil calendar)', () => {
    // 1 Muharram 1 AH = 16 July 622 (Julian) = 19 July 622 proleptic Gregorian, the civil epoch.
    expect(hijriFromGregorian(622, 7, 19)).toEqual({ year: 1, month: 1, day: 1 });
    // 17 Aug 1945 (Proclamation) = 8 Ramadan 1364 in the tabular calendar (9 Ramadan by sighting).
    expect(hijriFromGregorian(1945, 8, 17)).toEqual({ year: 1364, month: 9, day: 8 });
    expect(hijriFromGregorian(2027, 6, 6)).toEqual({ year: 1449, month: 1, day: 1 });
  });

  it('agrees with the islamic-civil calendar kalender-indonesia uses, day by day', () => {
    for (let t = Date.UTC(1900, 0, 1); t <= Date.UTC(2100, 11, 31); t += 86_400_000 * 13) {
      const d = new Date(t);
      const g = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()] as const;
      expect(hijriFromGregorian(...g), g.join('-')).toEqual(intlCivil(...g));
    }
  });

  it('formats the same day name kalender-indonesia shows', () => {
    const k = hijriDate(2027, 2, 10, 'en'); // 10 March 2027
    expect(k).toMatch(/Shawwal 1, 1448/);
    expect(formatHijri(hijriFromGregorian(2027, 3, 10), 'id')).toBe('1 Syawal 1448 H') // Idulfitri 1448 in the 2027 SKB;
  });
});

describe('gregorianFromHijri', () => {
  it('round-trips every day of several Hijri years', () => {
    for (const y of [1, 1364, 1446, 1447, 1448, 1500]) {
      for (let m = 1; m <= 12; m++) {
        for (let d = 1; d <= hijriMonthLength(y, m); d++) {
          const g = gregorianFromHijri(y, m, d)!;
          expect(hijriFromGregorian(g.year, g.month, g.day)).toEqual({ year: y, month: m, day: d });
        }
      }
    }
  });
  it('1 Ramadan 1448 falls on 8 February 2027 (tabular)', () => {
    expect(gregorianFromHijri(1448, 9, 1)).toEqual({ year: 2027, month: 2, day: 8 });
  });
  it('rejects days that do not exist', () => {
    expect(gregorianFromHijri(1448, 2, 30)).toBeNull(); // Safar has 29 days
    expect(gregorianFromHijri(1448, 13, 1)).toBeNull();
    expect(gregorianFromHijri(0, 1, 1)).toBeNull();
    expect(gregorianFromHijri(1448, 1, 0)).toBeNull();
  });
});

describe('month lengths and leap years', () => {
  it('odd months have 30 days, even 29, Zulhijah 30 in a leap year', () => {
    expect(hijriMonthLength(1447, 1)).toBe(30);
    expect(hijriMonthLength(1447, 2)).toBe(29);
    // Leap years in the 30-year cycle: 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29.
    const leaps = Array.from({ length: 30 }, (_, i) => i + 1).filter(isHijriLeapYear);
    expect(leaps).toEqual([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29]);
    expect(hijriMonthLength(1445, 12)).toBe(isHijriLeapYear(1445) ? 30 : 29);
  });
});

describe('names and details', () => {
  it('uses Indonesian spellings', () => {
    expect(HIJRI_MONTHS.id).toEqual(['Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir', 'Rajab', 'Syakban', 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah']);
  });
  it('gives the weekday and Javanese pasaran', () => {
    const d = dayDetails(1945, 8, 17, 'id');
    expect(d.weekday).toBe('Jumat');
    expect(d.pasaran).toBe('Legi');
    expect(d.hijriLabel).toBe('8 Ramadan 1364 H');
    expect(dayDetails(1945, 8, 17, 'en').weekday).toBe('Friday');
  });
  it('builds a month table from day 1 to the last day', () => {
    const rows = hijriMonthTable(1448, 9);
    expect(rows).toHaveLength(hijriMonthLength(1448, 9));
    expect(rows[0]).toMatchObject({ hijriDay: 1, date: '2027-02-08' });
    expect(rows.at(-1)!.hijriDay).toBe(30);
  });
});
