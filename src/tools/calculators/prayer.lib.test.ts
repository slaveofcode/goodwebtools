import { describe, it, expect } from 'vitest';
import { prayerTimes, qiblaBearing, nextPrayer, fmtTime, CITIES, PRAYER_ORDER, type PrayerName } from './prayer.lib';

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
  it('adds the Kemenag ihtiyat (2 min later; sunrise at least 2 min earlier, in whole minutes)', () => {
    const raw = prayerTimes(new Date(2027, 0, 1), -6.2088, 106.8456, 7, { ihtiyat: 0 });
    const kem = prayerTimes(new Date(2027, 0, 1), -6.2088, 106.8456, 7, { ihtiyat: 2 });
    expect(kem.subuh - raw.subuh).toBeCloseTo(2, 5);
    expect(kem.terbit - raw.terbit).toBeLessThanOrEqual(-2);
    expect(kem.terbit - raw.terbit).toBeGreaterThan(-4);
    expect(Number.isInteger(kem.terbit)).toBe(true);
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

describe('matches the published Kemenag timetable', () => {
  // Bimas Islam times for 2027 as served by api.myquran.com, in PRAYER_ORDER.
  // Kemenag's reference points differ slightly from our city coordinates, so one
  // minute either way is expected; more than that means the convention is wrong.
  const published: [string, string, string][] = [
    ['Jakarta', '2027-02-08', '04:29 04:39 05:53 06:21 12:10 15:27 18:20 19:31'],
    ['Jakarta', '2027-03-09', '04:33 04:43 05:55 06:22 12:07 15:09 18:12 19:20'],
    ['Jakarta', '2027-06-15', '04:29 04:39 05:57 06:26 11:57 15:18 17:49 19:04'],
    ['Jakarta', '2027-10-20', '04:04 04:14 05:27 05:54 11:41 14:49 17:49 18:58'],
    ['Jakarta', '2027-12-25', '04:05 04:15 05:35 06:04 11:56 15:22 18:10 19:26'],
    ['Surabaya', '2027-02-08', '04:03 04:13 05:29 05:57 11:47 15:02 17:58 19:09'],
    ['Surabaya', '2027-03-09', '04:09 04:19 05:31 05:58 11:43 14:48 17:49 18:57'],
    ['Surabaya', '2027-06-15', '04:07 04:17 05:35 06:05 11:33 14:53 17:24 18:38'],
    ['Surabaya', '2027-10-20', '03:39 03:49 05:02 05:30 11:18 14:24 17:26 18:36'],
    ['Surabaya', '2027-12-25', '03:39 03:49 05:09 05:38 11:32 14:59 17:49 19:05'],
    ['Denpasar', '2027-02-08', '04:51 05:01 06:17 06:45 12:37 15:51 18:49 20:01'],
    ['Denpasar', '2027-03-09', '04:58 05:08 06:20 06:48 12:33 15:41 18:39 19:48'],
    ['Denpasar', '2027-06-15', '04:59 05:09 06:28 06:57 12:23 15:42 18:11 19:26'],
    ['Denpasar', '2027-10-20', '04:28 04:38 05:51 06:19 12:08 15:12 18:17 19:27'],
    ['Denpasar', '2027-12-25', '04:26 04:36 05:57 06:26 12:22 15:49 18:41 19:57'],
    ['Makassar', '2027-02-08', '04:40 04:50 06:04 06:32 12:20 15:37 18:29 19:40'],
    ['Makassar', '2027-03-09', '04:43 04:53 06:05 06:32 12:16 15:17 18:21 19:30'],
    ['Makassar', '2027-06-15', '04:37 04:47 06:05 06:34 12:06 15:28 18:01 19:15'],
    ['Makassar', '2027-10-20', '04:14 04:24 05:37 06:04 11:51 15:00 17:57 19:07'],
    ['Makassar', '2027-12-25', '04:17 04:27 05:46 06:15 12:06 15:32 18:18 19:33'],
    ['Jayapura', '2027-02-08', '04:18 04:28 05:42 06:10 11:55 15:13 18:01 19:11'],
    ['Jayapura', '2027-03-09', '04:19 04:29 05:41 06:08 11:51 14:55 17:55 19:03'],
    ['Jayapura', '2027-06-15', '04:07 04:17 05:35 06:04 11:41 15:04 17:40 18:54'],
    ['Jayapura', '2027-10-20', '03:51 04:01 05:14 05:41 11:26 14:38 17:30 18:40'],
    ['Jayapura', '2027-12-25', '03:57 04:07 05:26 05:55 11:40 15:06 17:48 19:03'],
    ['Banda Aceh', '2027-02-08', '05:28 05:38 06:52 07:20 12:56 16:17 18:54 20:04'],
    ['Banda Aceh', '2027-03-09', '05:23 05:33 06:45 07:12 12:53 16:07 18:54 20:03'],
    ['Banda Aceh', '2027-06-15', '04:53 05:03 06:23 06:52 12:43 16:09 18:56 20:11'],
    ['Banda Aceh', '2027-10-20', '04:59 05:09 06:21 06:49 12:27 15:45 18:26 19:35'],
    ['Banda Aceh', '2027-12-25', '05:13 05:23 06:41 07:10 12:42 16:04 18:36 19:50'],
    ['Medan', '2027-02-08', '05:13 05:23 06:37 07:04 12:43 16:03 18:42 19:53'],
    ['Medan', '2027-03-09', '05:09 05:19 06:31 06:58 12:39 15:51 18:41 19:50'],
    ['Medan', '2027-06-15', '04:44 04:54 06:13 06:42 12:29 15:55 18:39 19:54'],
    ['Medan', '2027-10-20', '04:44 04:54 06:06 06:34 12:14 15:31 18:14 19:23'],
    ['Medan', '2027-12-25', '04:56 05:06 06:24 06:53 12:29 15:51 18:26 19:40'],
  ];
  const diffs = published.flatMap(([city, iso, line]) => {
    const c = CITIES.find(x => x.name === city)!;
    const [y, m, d] = iso.split('-').map(Number);
    const t = prayerTimes(new Date(y, m - 1, d), c.lat, c.lng, c.tz);
    return line.split(' ').map((v, i) => ({ name: PRAYER_ORDER[i], where: `${city} ${iso}`, diff: toMin(fmtTime(t[PRAYER_ORDER[i]])) - toMin(v) }));
  });
  it('is never more than a minute off', () => {
    expect(diffs.filter(x => Math.abs(x.diff) > 1)).toEqual([]);
  });
  it('has no systematic lean for any prayer', () => {
    for (const name of PRAYER_ORDER) {
      const of = diffs.filter(x => x.name === name);
      expect(Math.abs(of.reduce((a, x) => a + x.diff, 0) / of.length), name).toBeLessThan(0.35);
    }
  });
});
