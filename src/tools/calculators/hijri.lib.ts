/**
 * Hijri ⇄ Gregorian conversion with the arithmetic (tabular, "islamic-civil")
 * Islamic calendar: 30-year cycle with 11 leap years (2, 5, 7, 10, 13, 16, 18,
 * 21, 24, 26, 29), odd months 30 days, even months 29, Zulhijah 30 in a leap
 * year, epoch 1 Muharram 1 AH = Friday 16 July 622 (Julian). This is exactly
 * what Intl's `islamic-civil` calendar computes, which kalender-indonesia uses
 * (kalender.lib.ts hijriDate), so both tools agree. Official dates in Indonesia
 * (Ramadan, Idulfitri, Iduladha) follow Kemenag's sidang isbat (rukyat/hisab)
 * and can differ from this by a day or two. Pure; dates are UTC calendar days.
 */
import { weton } from './weton.lib';

export interface HijriDate { year: number; month: number; day: number }
export interface GregorianDate { year: number; month: number; day: number }

export const HIJRI_MONTHS = {
  en: ['Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani', 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', 'Sha’ban', 'Ramadan', 'Shawwal', 'Dhu al-Qa’dah', 'Dhu al-Hijjah'],
  id: ['Muharram', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir', 'Rajab', 'Syakban', 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah'],
};
export const WEEKDAYS = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  id: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
};
export const GREGORIAN_MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
};

const DAY_MS = 86_400_000;
// Day number (days since 1970-01-01) of 1 Muharram 1 AH: Julian day 1948439.5 − 2440587.5.
const EPOCH = 1948439.5 - 2440587.5; // = -492148

export const isHijriLeapYear = (y: number) => ((14 + 11 * y) % 30 + 30) % 30 < 11;

export function hijriMonthLength(year: number, month: number): number {
  if (month === 12 && isHijriLeapYear(year)) return 30;
  return month % 2 === 1 ? 30 : 29;
}

/** Day number of a Hijri date (days since 1970-01-01). */
function hijriToDays(y: number, m: number, d: number): number {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + EPOCH - 1;
}

const daysOf = (y: number, m: number, d: number) => {
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d); // setUTCFullYear keeps years < 100 as written
  dt.setUTCHours(0, 0, 0, 0);
  return Math.round(dt.getTime() / DAY_MS);
};

export function hijriFromGregorian(year: number, month: number, day: number): HijriDate {
  const n = daysOf(year, month, day);
  const hy = Math.floor((30 * (n - EPOCH) + 10646) / 10631);
  const hm = Math.min(12, Math.ceil((n - (29 + hijriToDays(hy, 1, 1))) / 29.5) + 1);
  const hd = n - hijriToDays(hy, hm, 1) + 1;
  return { year: hy, month: hm, day: hd };
}

/** Null when the Hijri date does not exist (e.g. 30 Safar). */
export function gregorianFromHijri(year: number, month: number, day: number): GregorianDate | null {
  if (![year, month, day].every(Number.isInteger) || year < 1 || year > 9000 || month < 1 || month > 12 || day < 1 || day > hijriMonthLength(year, month)) return null;
  const dt = new Date(hijriToDays(year, month, day) * DAY_MS);
  return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1, day: dt.getUTCDate() };
}

export const formatHijri = (h: HijriDate, lang: 'en' | 'id') =>
  lang === 'id' ? `${h.day} ${HIJRI_MONTHS.id[h.month - 1]} ${h.year} H` : `${h.day} ${HIJRI_MONTHS.en[h.month - 1]} ${h.year} AH`;

export const formatGregorian = (g: GregorianDate, lang: 'en' | 'id') =>
  `${g.day} ${GREGORIAN_MONTHS[lang][g.month - 1]} ${g.year}`;

export const isoDate = (g: GregorianDate) =>
  `${String(g.year).padStart(4, '0')}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`;

export interface DayDetails { date: string; weekday: string; pasaran: string; hijri: HijriDate; hijriLabel: string; gregorianLabel: string }

export function dayDetails(year: number, month: number, day: number, lang: 'en' | 'id'): DayDetails {
  const at = new Date(daysOf(year, month, day) * DAY_MS);
  const hijri = hijriFromGregorian(year, month, day);
  return {
    date: isoDate({ year, month, day }),
    weekday: WEEKDAYS[lang][at.getUTCDay()],
    pasaran: weton(at).pasaran,
    hijri,
    hijriLabel: formatHijri(hijri, lang),
    gregorianLabel: formatGregorian({ year, month, day }, lang),
  };
}

export interface MonthRow { hijriDay: number; date: string; weekdayIndex: number; pasaran: string }

/** Every day of a Hijri month with its Gregorian date, weekday (0 = Sunday) and pasaran. */
export function hijriMonthTable(year: number, month: number): MonthRow[] {
  const rows: MonthRow[] = [];
  for (let d = 1; d <= hijriMonthLength(year, month); d++) {
    const g = gregorianFromHijri(year, month, d)!;
    const at = new Date(Date.UTC(2000, 0, 1));
    at.setUTCFullYear(g.year, g.month - 1, g.day);
    rows.push({ hijriDay: d, date: isoDate(g), weekdayIndex: at.getUTCDay(), pasaran: weton(at).pasaran });
  }
  return rows;
}
