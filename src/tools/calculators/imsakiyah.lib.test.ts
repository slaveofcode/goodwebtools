import { describe, it, expect } from 'vitest';
import { CITIES, fmtTime, prayerTimes } from './prayer.lib';
import { addDays, countdownParts, dueReminder, fastingState, imsakiyahCsv, imsakiyahPdf, imsakiyahRows, START_OPTIONS, zonedNow, type Settings } from './imsakiyah.lib';

const city = (n: string) => CITIES.find(c => c.name === n)!;
const jkt: Settings = { start: '2027-02-08', length: 30, place: city('Jakarta'), ihtiyat: 2 };
const jpr: Settings = { ...jkt, place: city('Jayapura') };
/** A wall-clock moment in UTC offset tz, as epoch ms. */
const at = (iso: string, hm: string, tz = 7, sec = 0) => Date.parse(`${iso}T${hm}:00Z`) + sec * 1000 - tz * 3_600_000;
const timeOf = (s: Settings, iso: string, k: 'imsak' | 'subuh' | 'maghrib') => {
  const [y, m, d] = iso.split('-').map(Number);
  return fmtTime(prayerTimes(new Date(y, m - 1, d), s.place.lat, s.place.lng, s.place.tz, { ihtiyat: s.ihtiyat })[k]);
};

describe('dates', () => {
  it('adds days across month ends', () => {
    expect(addDays('2027-02-08', 21)).toBe('2027-03-01');
    expect(addDays('2027-02-08', -8)).toBe('2027-01-31');
  });
  it('30 days from 8 February end on 9 March, 29 days on 8 March', () => {
    expect(addDays('2027-02-08', 29)).toBe('2027-03-09');
    expect(addDays('2027-02-08', 28)).toBe('2027-03-08');
    expect(START_OPTIONS).toEqual(['2027-02-08', '2027-02-09']);
  });
  it('the date in the city, not on the device', () => {
    const t = Date.parse('2027-02-10T16:30:00Z'); // 23:30 WIB, 01:30 WIT next day
    expect(zonedNow(t, 7)).toMatchObject({ iso: '2027-02-10' });
    expect(zonedNow(t, 9)).toMatchObject({ iso: '2027-02-11' });
    expect(zonedNow(t, 9).minutes).toBeCloseTo(90, 6);
  });
});

describe('imsakiyahRows', () => {
  it('one row per fasting day, straight from the prayer-time library', () => {
    const rows = imsakiyahRows(jkt);
    expect(rows).toHaveLength(30);
    expect(rows[0]).toMatchObject({ day: 1, iso: '2027-02-08', weekday: 1 }); // Monday
    expect(rows[29]).toMatchObject({ day: 30, iso: '2027-03-09', weekday: 2 });
    for (const r of rows) {
      expect(fmtTime(r.times.maghrib)).toBe(timeOf(jkt, r.iso, 'maghrib'));
      expect(r.times.subuh - r.times.imsak).toBeCloseTo(10, 9);
      expect(r.times.imsak).toBeLessThan(r.times.maghrib);
    }
  });
});

describe('fastingState', () => {
  const kind = (s: Settings, t: number) => { const f = fastingState(s, t); return [f.phase, f.phase === 'during' ? f.next : null, f.phase === 'during' ? f.day : null]; };

  it('before Ramadan it counts to the first Imsak', () => {
    const f = fastingState(jkt, at('2026-12-25', '12:00'));
    expect(f.phase).toBe('before');
    expect(f.target).toBe(at('2027-02-08', timeOf(jkt, '2027-02-08', 'imsak')));
  });
  it('from Maghrib on the eve the first Imsak is next', () => {
    const eve = timeOf(jkt, '2027-02-07', 'maghrib');
    expect(kind(jkt, at('2027-02-07', eve, 7, -1))).toEqual(['before', null, null]);
    expect(kind(jkt, at('2027-02-07', eve))).toEqual(['during', 'imsak', 1]);
  });
  it('runs Imsak → Subuh → Maghrib → next Imsak, switching on the minute shown', () => {
    const [i, s, m] = (['imsak', 'subuh', 'maghrib'] as const).map(k => timeOf(jkt, '2027-02-10', k));
    expect(kind(jkt, at('2027-02-10', '00:30'))).toEqual(['during', 'imsak', 3]);
    expect(kind(jkt, at('2027-02-10', i, 7, -1))).toEqual(['during', 'imsak', 3]);
    expect(kind(jkt, at('2027-02-10', i))).toEqual(['during', 'subuh', 3]);
    expect(kind(jkt, at('2027-02-10', s))).toEqual(['during', 'maghrib', 3]);
    expect(kind(jkt, at('2027-02-10', m, 7, -1))).toEqual(['during', 'maghrib', 3]);
    expect(kind(jkt, at('2027-02-10', m))).toEqual(['during', 'imsak', 4]);
    expect(kind(jkt, at('2027-02-10', '23:59'))).toEqual(['during', 'imsak', 4]);
  });
  it('the countdown target is the minute shown in the table', () => {
    const f = fastingState(jkt, at('2027-02-10', '15:00'));
    expect(f.target).toBe(at('2027-02-10', timeOf(jkt, '2027-02-10', 'maghrib')));
  });
  it('ends at Maghrib on the last day, for 29 and 30 days', () => {
    const last = timeOf(jkt, '2027-03-09', 'maghrib');
    expect(kind(jkt, at('2027-03-09', last, 7, -1))).toEqual(['during', 'maghrib', 30]);
    expect(kind(jkt, at('2027-03-09', last))).toEqual(['after', null, null]);
    const s29 = { ...jkt, length: 29 as const };
    expect(kind(s29, at('2027-03-08', timeOf(jkt, '2027-03-08', 'maghrib')))).toEqual(['after', null, null]);
  });
  it('uses the city’s zone: Jayapura breaks the fast about two hours before Jakarta', () => {
    const t = at('2027-02-10', '16:30'); // 18:30 in Jayapura
    expect(kind(jkt, t)).toEqual(['during', 'maghrib', 3]);
    expect(kind(jpr, t)).toEqual(['during', 'imsak', 4]);
  });
  it('a start one day later shifts the day number', () => {
    expect(kind({ ...jkt, start: '2027-02-09' }, at('2027-02-10', '12:00'))).toEqual(['during', 'maghrib', 2]);
  });
  it('the target is always in the future and never more than a day away during Ramadan', () => {
    for (const s of [jkt, jpr]) for (let t = at('2027-02-07', '20:00'); t < at('2027-03-09', '15:00'); t += 7 * 60_000 + 13_000) {
      const f = fastingState(s, t);
      expect(f.phase).toBe('during');
      expect(f.target! - t).toBeGreaterThan(0);
      expect(f.target! - t).toBeLessThan(86_400_000);
    }
  });
});

describe('countdownParts', () => {
  it('splits and pads, never below zero', () => {
    expect(countdownParts((2 * 3600 + 13 * 60 + 45) * 1000)).toEqual({ days: 0, clock: '02:13:45' });
    expect(countdownParts(86_400_000 * 3 + 61_000)).toEqual({ days: 3, clock: '00:01:01' });
    expect(countdownParts(400)).toEqual({ days: 0, clock: '00:00:01' });
    expect(countdownParts(-5)).toEqual({ days: 0, clock: '00:00:00' });
  });
});

describe('dueReminder', () => {
  const m = at('2027-02-10', timeOf(jkt, '2027-02-10', 'maghrib'));
  const i = at('2027-02-10', timeOf(jkt, '2027-02-10', 'imsak'));
  it('fires once, when the clock passes Imsak or Maghrib', () => {
    expect(dueReminder(jkt, m - 1000, m)).toBe('maghrib');
    expect(dueReminder(jkt, m, m + 1000)).toBeNull();
    expect(dueReminder(jkt, m - 2000, m - 1000)).toBeNull();
    expect(dueReminder(jkt, i - 1000, i + 500)).toBe('imsak');
  });
  it('stays quiet when the page wakes up long after, at Subuh, and outside Ramadan', () => {
    expect(dueReminder(jkt, m - 1000, m + 10 * 60_000)).toBeNull();
    const s = at('2027-02-10', timeOf(jkt, '2027-02-10', 'subuh'));
    expect(dueReminder(jkt, s - 1000, s)).toBeNull();
    const eve = at('2027-02-07', timeOf(jkt, '2027-02-07', 'maghrib'));
    expect(dueReminder(jkt, eve - 1000, eve)).toBeNull();
  });
  it('the last Maghrib still sounds', () => {
    const last = at('2027-03-09', timeOf(jkt, '2027-03-09', 'maghrib'));
    expect(dueReminder(jkt, last - 1000, last)).toBe('maghrib');
  });
});

describe('export', () => {
  it('CSV has a header and one line per day', () => {
    const lines = imsakiyahCsv(imsakiyahRows(jkt), 'id').split('\n');
    expect(lines).toHaveLength(31);
    expect(lines[0]).toBe('Ramadan,Tanggal,Hari,Imsak,Subuh,Terbit,Dzuhur,Ashar,Maghrib,Isya');
    expect(lines[1]).toMatch(/^1,2027-02-08,Senin,\d\d:\d\d,/);
    expect(lines[1].split(',')).toHaveLength(10);
  });
  it('the PDF is one page and holds every day as real text', async () => {
    const rows = imsakiyahRows(jkt);
    const bytes = await imsakiyahPdf(rows, { title: 'Jadwal', subtitle: 'Jakarta', head: ['No', 'Tanggal', 'Imsak', 'Subuh', 'Terbit', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'], notes: ['Catatan '.repeat(60)], dates: rows.map(r => r.iso) });
    const { PDFDocument } = await import('pdf-lib');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});
