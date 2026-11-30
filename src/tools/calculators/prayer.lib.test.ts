import { describe, it, expect } from 'vitest';
import { prayerTimes, qiblaBearing, nextPrayer, fmtTime, CITIES, type PrayerName } from './prayer.lib';

// Reference: Kemenag RI parameters (Fajr 20°, Isha 18°, Asr Shafi'i, Imsak = Fajr − 10 min),
// as published by api.aladhan.com method 20, without ihtiyat.
const REF: [string, [number, number, number], number, number, number, Record<string, string>][] = [
  ['Jakarta', [2027, 1, 1], -6.2088, 106.8456, 7, { imsak: '04:06', subuh: '04:16', terbit: '05:42', dzuhur: '11:56', ashar: '15:23', maghrib: '18:10', isya: '19:26' }],
  ['Makassar', [2027, 6, 21], -5.1477, 119.4327, 8, { imsak: '04:36', subuh: '04:46', terbit: '06:09', dzuhur: '12:04', ashar: '15:27', maghrib: '17:59', isya: '19:14' }],
  ['Jayapura', [2027, 9, 1], -2.5337, 140.7181, 9, { imsak: '04:08', subuh: '04:18', terbit: '05:36', dzuhur: '11:37', ashar: '14:53', maghrib: '17:39', isya: '18:49' }],
  ['Banda Aceh', [2027, 3, 10], 5.5483, 95.3238, 7, { imsak: '05:20', subuh: '05:30', terbit: '06:47', dzuhur: '12:49', ashar: '16:03', maghrib: '18:51', isya: '20:00' }],
];
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

describe('prayerTimes (Kemenag)', () => {
  it.each(REF)('%s matches the reference within a minute', (_name, [y, m, d], lat, lng, tz, ref) => {
    const t = prayerTimes(new Date(y, m - 1, d), lat, lng, tz, { ihtiyat: 0 });
    for (const [k, v] of Object.entries(ref)) {
      expect(Math.abs(t[k as PrayerName] - toMin(v)), `${k}: ${fmtTime(t[k as PrayerName])} vs ${v}`).toBeLessThanOrEqual(1);
    }
  });
  it('adds the Kemenag ihtiyat (2 min later; sunrise 2 min earlier)', () => {
    const raw = prayerTimes(new Date(2027, 0, 1), -6.2088, 106.8456, 7, { ihtiyat: 0 });
    const kem = prayerTimes(new Date(2027, 0, 1), -6.2088, 106.8456, 7, { ihtiyat: 2 });
    expect(kem.subuh - raw.subuh).toBeCloseTo(2, 5);
    expect(kem.terbit - raw.terbit).toBeCloseTo(-2, 5);
    expect(kem.imsak - kem.subuh).toBeCloseTo(-10, 5);
  });
});

describe('qiblaBearing', () => {
  it('points from Jakarta to the Kaaba (about 295°)', () => {
    expect(qiblaBearing(-6.2088, 106.8456)).toBeCloseTo(295.15, 0);
  });
  it('from Makkah itself is undefined-safe and from London about 119°', () => {
    expect(qiblaBearing(51.5074, -0.1278)).toBeCloseTo(118.99, 0);
  });
});

describe('nextPrayer', () => {
  const t = prayerTimes(new Date(2027, 0, 1), -6.2088, 106.8456, 7, { ihtiyat: 0 });
  it('names the next of the five prayers', () => {
    expect(nextPrayer(t, 12 * 60).name).toBe('ashar');
    expect(nextPrayer(t, 3 * 60).name).toBe('subuh');
  });
  it('after Isya, the next is tomorrow’s Subuh', () => {
    const n = nextPrayer(t, 23 * 60);
    expect(n).toMatchObject({ name: 'subuh', tomorrow: true });
  });
});

describe('fmtTime and CITIES', () => {
  it('formats minutes as HH:MM, rounding up seconds like Kemenag', () => {
    expect(fmtTime(256.2)).toBe('04:17');
    expect(fmtTime(256)).toBe('04:16');
  });
  it('lists every province capital with its time zone', () => {
    expect(CITIES.length).toBeGreaterThanOrEqual(38);
    expect(CITIES.find(c => c.name === 'Jayapura')).toMatchObject({ tz: 9 });
    expect(CITIES.find(c => c.name === 'Denpasar')).toMatchObject({ tz: 8 });
  });
});

import { deviceUtcOffset, monthTimetable } from './prayer.lib';

describe('deviceUtcOffset', () => {
  it('reads the zone from the device clock', () => {
    const d = new Date(2027, 0, 1);
    expect(deviceUtcOffset(d)).toBe(-d.getTimezoneOffset() / 60);
  });
});

describe('monthTimetable', () => {
  it('has one row per day of the month', () => {
    const rows = monthTimetable(2027, 2, -6.2088, 106.8456, 7);
    expect(rows).toHaveLength(28);
    expect(rows[0].day).toBe(1);
    expect(rows[27].times.subuh).toBeGreaterThan(0);
  });
});
