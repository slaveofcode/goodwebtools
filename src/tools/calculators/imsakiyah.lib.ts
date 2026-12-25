/**
 * Ramadan 1448 H / 2027 imsakiyah: the fasting-day table and "what comes next".
 * All prayer times come from prayer.lib (same method as Jadwal Sholat); this file
 * only places them on the Ramadan calendar. Pure: the current time is passed in.
 *
 * Start of Ramadan: 8 February 2027 in both the Kemenag calendar (sihat.kemenag.go.id)
 * and Muhammadiyah's KHGT (muhammadiyah.or.id). Kemenag confirms it at the sidang isbat.
 * Idulfitri: 9 March (Muhammadiyah, 29 days) or 10 March (Kemenag calendar, 30 days).
 */
import { fmtTime, prayerTimes, type PrayerName, type PrayerTimes } from './prayer.lib';
import type { Place } from './prayer-place';
import { WEEKDAYS } from './hijri.lib';

export const RAMADAN_YEAR = 1448;
export const START_OPTIONS = ['2027-02-08', '2027-02-09'];
export type IsoDate = string;

export interface Settings {
  start: IsoDate;
  length: 29 | 30;
  place: Place;
  /** Safety margin in minutes. */
  ihtiyat: number;
}

export const TABLE_COLUMNS: PrayerName[] = ['imsak', 'subuh', 'terbit', 'dzuhur', 'ashar', 'maghrib', 'isya'];

const DAY = 86_400_000;
const HOUR = 3_600_000;

export const addDays = (iso: IsoDate, n: number): IsoDate => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** The calendar day and clock in a fixed UTC offset, whatever zone the device is in. */
export function zonedNow(now: number, tz: number): { iso: IsoDate; minutes: number } {
  const local = now + tz * HOUR;
  return { iso: new Date(local).toISOString().slice(0, 10), minutes: (((local % DAY) + DAY) % DAY) / 60_000 };
}

export function timesOn(iso: IsoDate, s: Settings): PrayerTimes {
  const [y, m, d] = iso.split('-').map(Number);
  return prayerTimes(new Date(y, m - 1, d), s.place.lat, s.place.lng, s.place.tz, { ihtiyat: s.ihtiyat });
}

/** The moment (epoch ms) a time is reached, at the whole minute the schedule shows. */
function momentOf(iso: IsoDate, name: PrayerName, s: Settings): number {
  return Date.parse(`${iso}T00:00:00Z`) - s.place.tz * HOUR + Math.ceil(timesOn(iso, s)[name] - 1e-6) * 60_000;
}

export interface Row { day: number; iso: IsoDate; weekday: number; times: PrayerTimes }

export function imsakiyahRows(s: Settings): Row[] {
  return Array.from({ length: s.length }, (_, i) => {
    const iso = addDays(s.start, i);
    return { day: i + 1, iso, weekday: new Date(`${iso}T00:00:00Z`).getUTCDay(), times: timesOn(iso, s) };
  });
}

export type FastingState =
  | { phase: 'before'; target: number }
  | { phase: 'during'; target: number; next: 'imsak' | 'subuh' | 'maghrib'; day: number }
  | { phase: 'after'; target: null };

/**
 * Where we are in Ramadan and what to count down to. A fasting day belongs to the
 * night before it: from Maghrib on, the next Imsak is that of the following day.
 */
export function fastingState(s: Settings, now: number): FastingState {
  const { iso } = zonedNow(now, s.place.tz);
  const today = Math.round((Date.parse(iso) - Date.parse(s.start)) / DAY) + 1; // 1 = first fasting day
  if (today < 0) return { phase: 'before', target: momentOf(s.start, 'imsak', s) };
  if (today > s.length) return { phase: 'after', target: null };
  if (today >= 1) {
    for (const next of ['imsak', 'subuh', 'maghrib'] as const) {
      const target = momentOf(iso, next, s);
      if (now < target) return { phase: 'during', target, next, day: today };
    }
    if (today === s.length) return { phase: 'after', target: null };
  } else if (now < momentOf(iso, 'maghrib', s)) {
    return { phase: 'before', target: momentOf(s.start, 'imsak', s) };
  }
  return { phase: 'during', target: momentOf(addDays(iso, 1), 'imsak', s), next: 'imsak', day: today + 1 };
}

/** Whole days plus "HH:MM:SS", rounding part seconds up so it reaches 00:00:00 exactly on time. */
export function countdownParts(ms: number): { days: number; clock: string } {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return { days: Math.floor(s / 86_400), clock: `${pad(Math.floor((s % 86_400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` };
}

const LATE = 2 * 60_000;

/** Imsak or Maghrib reached between two clock readings; null if the page only woke up long after. */
export function dueReminder(s: Settings, prev: number, now: number): 'imsak' | 'maghrib' | null {
  const st = fastingState(s, prev);
  if (st.phase !== 'during' || st.next === 'subuh') return null;
  return now >= st.target && now - st.target < LATE ? st.next : null;
}

const CSV_HEAD = {
  en: ['Ramadan', 'Date', 'Day', 'Imsak', 'Subuh', 'Sunrise', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'],
  id: ['Ramadan', 'Tanggal', 'Hari', 'Imsak', 'Subuh', 'Terbit', 'Dzuhur', 'Ashar', 'Maghrib', 'Isya'],
};

export function imsakiyahCsv(rows: Row[], lang: 'en' | 'id'): string {
  return [CSV_HEAD[lang].join(','), ...rows.map(r => [r.day, r.iso, WEEKDAYS[lang][r.weekday], ...TABLE_COLUMNS.map(c => fmtTime(r.times[c]))].join(','))].join('\n');
}

export interface PdfText { title: string; subtitle: string; head: string[]; notes: string[]; dates: string[] }

/** The whole table on one A4 page, with selectable text. */
export async function imsakiyahPdf(rows: Row[], text: PdfText): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const { wrapText, A4 } = await import('@/tools/documents/doc-pdf.lib');
  const doc = await PDFDocument.create();
  doc.setTitle(text.title);
  doc.setProducer('GoodWebTools');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage(A4);
  const margin = 40, width = A4[0] - margin * 2;
  let y = A4[1] - margin - 16;
  page.drawText(text.title, { x: margin, y, size: 16, font: bold });
  y -= 17;
  page.drawText(text.subtitle, { x: margin, y, size: 10, font });
  y -= 14;

  const cols = [26, 132, ...TABLE_COLUMNS.map(() => (width - 158) / TABLE_COLUMNS.length)];
  const rowH = 19.5;
  const line = (cells: string[], i: number) => {
    const top = y, isHead = i < 0;
    if (isHead || i % 2) page.drawRectangle({ x: margin, y: top - rowH, width, height: rowH, color: isHead ? rgb(0.12, 0.12, 0.12) : rgb(0.95, 0.95, 0.95) });
    let x = margin;
    cells.forEach((c, k) => {
      const strong = isHead || k === 0 || TABLE_COLUMNS[k - 2] === 'imsak' || TABLE_COLUMNS[k - 2] === 'maghrib';
      page.drawText(c, { x: x + 5, y: top - rowH + 6, size: 9.5, font: strong ? bold : font, color: isHead ? rgb(1, 1, 1) : rgb(0, 0, 0) });
      x += cols[k];
    });
    y -= rowH;
  };
  line(text.head, -1);
  rows.forEach((r, i) => line([String(r.day), text.dates[i], ...TABLE_COLUMNS.map(c => fmtTime(r.times[c]))], i));
  page.drawRectangle({ x: margin, y, width, height: rowH * (rows.length + 1), borderColor: rgb(0, 0, 0), borderWidth: 1 });
  y -= 6;
  for (const n of text.notes) for (const l of wrapText(n, width, s => font.widthOfTextAtSize(s, 8))) {
    y -= 10.5;
    page.drawText(l, { x: margin, y, size: 8, font, color: rgb(0.3, 0.3, 0.3) });
  }
  return doc.save();
}
