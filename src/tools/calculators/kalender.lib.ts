// Indonesian calendar: official national holidays and collective leave (cuti
// bersama) by year, Javanese pasaran, an approximate Hijri date, long breaks
// and an .ics export. Pure; dates are handled as UTC calendar days.
import { weton } from './weton.lib';

export type HolidayType = 'libur' | 'cuti';
export interface Holiday { date: string; nameId: string; nameEn: string; type: HolidayType }

type Row = [string, string, string];
const lib = (rows: Row[]): Holiday[] => rows.map(([date, nameId, nameEn]) => ({ date, nameId, nameEn, type: 'libur' }));
const cuti = (rows: Row[]): Holiday[] => rows.map(([date, nameId, nameEn]) => ({ date, nameId, nameEn, type: 'cuti' }));

/** Official lists — SKB 3 Menteri. Add a year here when its decree is published. */
const DATA: Record<number, Holiday[]> = {
  2027: [
    ...lib([
      ['2027-01-01', 'Tahun Baru 2027 Masehi', 'New Year’s Day'],
      ['2027-01-05', 'Isra Mikraj Nabi Muhammad SAW', 'Isra Mi’raj'],
      ['2027-02-06', 'Tahun Baru Imlek 2578 Kongzili', 'Chinese New Year'],
      ['2027-03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)', 'Nyepi (Balinese New Year)'],
      ['2027-03-10', 'Idulfitri 1448 Hijriah', 'Eid al-Fitr'],
      ['2027-03-11', 'Idulfitri 1448 Hijriah', 'Eid al-Fitr'],
      ['2027-03-26', 'Wafat Yesus Kristus', 'Good Friday'],
      ['2027-03-28', 'Hari Kebangkitan Yesus Kristus (Paskah)', 'Easter Sunday'],
      ['2027-05-01', 'Hari Buruh Internasional', 'Labour Day'],
      ['2027-05-06', 'Kenaikan Yesus Kristus', 'Ascension Day'],
      ['2027-05-17', 'Iduladha 1448 Hijriah', 'Eid al-Adha'],
      ['2027-05-20', 'Hari Raya Waisak 2571 BE', 'Vesak'],
      ['2027-06-01', 'Hari Lahir Pancasila', 'Pancasila Day'],
      ['2027-06-06', '1 Muharam Tahun Baru Islam 1449 Hijriah', 'Islamic New Year'],
      ['2027-08-15', 'Maulid Nabi Muhammad SAW', 'Prophet Muhammad’s Birthday'],
      ['2027-08-17', 'Proklamasi Kemerdekaan', 'Independence Day'],
      ['2027-12-25', 'Kelahiran Yesus Kristus (Natal)', 'Christmas Day'],
      ['2027-12-26', 'Isra Mikraj Nabi Muhammad SAW', 'Isra Mi’raj'],
    ]),
    ...cuti([
      ['2027-02-05', 'Cuti bersama Tahun Baru Imlek', 'Collective leave: Chinese New Year'],
      ['2027-03-09', 'Cuti bersama Idulfitri', 'Collective leave: Eid al-Fitr'],
      ['2027-03-12', 'Cuti bersama Idulfitri', 'Collective leave: Eid al-Fitr'],
      ['2027-03-15', 'Cuti bersama Idulfitri', 'Collective leave: Eid al-Fitr'],
      ['2027-03-25', 'Cuti bersama Wafat Yesus Kristus', 'Collective leave: Good Friday'],
      ['2027-05-18', 'Cuti bersama Iduladha', 'Collective leave: Eid al-Adha'],
      ['2027-05-19', 'Cuti bersama Waisak', 'Collective leave: Vesak'],
      ['2027-12-24', 'Cuti bersama Natal', 'Collective leave: Christmas'],
    ]),
  ].sort((a, b) => a.date.localeCompare(b.date)),
};

/** Where each year's list comes from. */
export const HOLIDAY_SOURCE: Record<number, string> = {
  2027: 'SKB Menteri Agama, Menteri Ketenagakerjaan, dan Menteri PANRB No. 1205, 3, dan 2 Tahun 2026 (15 September 2026)',
};

export const YEARS_WITH_HOLIDAYS = Object.keys(DATA).map(Number);

export function holidaysFor(year: number): Holiday[] {
  return DATA[year] ?? [];
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Weeks of a month (month 0–11), Monday first; null pads before the 1st and after the last day. */
export function monthGrid(year: number, month: number): (number | null)[][] {
  const first = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export interface DayInfo { date: string; weekday: number; pasaran: string; hijri: string; holidays: Holiday[]; off: boolean }

/** Approximate Hijri date (tabular calendar — official dates may differ by a day). */
export function hijriDate(year: number, month: number, day: number, lang: 'en' | 'id'): string {
  try {
    return new Intl.DateTimeFormat(`${lang}-u-ca-islamic-civil`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(year, month, day, 12)));
  } catch {
    return '';
  }
}

/** Everything about one day (month 0–11). Sundays and holidays/cuti bersama are days off. */
export function dayInfo(year: number, month: number, day: number, lang: 'en' | 'id'): DayInfo {
  const date = iso(year, month, day);
  const at = new Date(Date.UTC(year, month, day));
  const holidays = holidaysFor(year).filter(h => h.date === date);
  return {
    date,
    weekday: at.getUTCDay(),
    pasaran: weton(at).pasaran,
    hijri: hijriDate(year, month, day, lang),
    holidays,
    off: at.getUTCDay() === 0 || holidays.length > 0,
  };
}

/**
 * Runs of 3+ days off in a row (Saturday, Sunday, holidays and cuti bersama)
 * that include at least one holiday — the "long weekends" people plan around.
 */
export function longBreaks(year: number): { start: string; end: string; days: number }[] {
  const special = new Set(holidaysFor(year).map(h => h.date));
  if (!special.size) return [];
  const out: { start: string; end: string; days: number }[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length >= 3 && run.some(d => special.has(d))) out.push({ start: run[0], end: run[run.length - 1], days: run.length });
    run = [];
  };
  for (let t = Date.UTC(year, 0, 1); t <= Date.UTC(year, 11, 31); t += 86_400_000) {
    const d = new Date(t);
    const key = iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6 || special.has(key)) run.push(key);
    else flush();
  }
  flush();
  return out;
}

const icsText = (s: string) => s.replace(/[\\;,]/g, m => `\\${m}`);

/** The year's holidays and cuti bersama as an iCalendar file (all-day events). */
export function holidaysIcs(year: number, lang: 'en' | 'id'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//GoodWebTools//Kalender Indonesia//EN', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${lang === 'id' ? `Libur Nasional ${year}` : `Indonesian Holidays ${year}`}`];
  for (const h of holidaysFor(year)) {
    const start = h.date.replace(/-/g, '');
    const [y, m, d] = h.date.split('-').map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const end = iso(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate()).replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${start}-${h.type}@goodwebtools.com`, `DTSTAMP:${year - 1}0915T000000Z`,
      `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${icsText(lang === 'id' ? h.nameId : h.nameEn)}`,
      'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
