/**
 * Small helpers shared by the document generators (kuitansi, surat): Indonesian
 * dates, word wrapping against any measuring function, and text the standard
 * PDF fonts can draw. Pure.
 */
import { toWinAnsi } from '@/tools/pdf/xlsx-pdf.lib';

const MONTHS = {
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

/** "2026-12-24" → "24 Desember 2026" (or "24 December 2026" in English). */
export function formatTanggal(iso: string, lang: 'id' | 'en' = 'id'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return '';
  const month = Number(m[2]);
  if (month < 1 || month > 12) return '';
  return `${Number(m[3])} ${MONTHS[lang][month - 1]} ${m[1]}`;
}

const DAYS = {
  id: ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};
/** "2027-08-05" → "Kamis, 5 Agustus 2027". */
export function formatHariTanggal(iso: string, lang: 'id' | 'en' = 'id'): string {
  const date = formatTanggal(iso, lang), day = DAYS[lang][new Date(`${iso}T00:00:00Z`).getUTCDay()];
  return date && day ? `${day}, ${date}` : date;
}

/** Today's date as YYYY-MM-DD in local time. */
export function todayIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Wrap text to `maxWidth`, keeping hard line breaks. `measure` returns a width in the same unit. */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(/ +/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (let word of words) {
      // A word longer than the line is split by characters.
      while (measure(word) > maxWidth && word.length > 1) {
        if (line) { out.push(line); line = ''; }
        let n = word.length - 1;
        while (n > 1 && measure(word.slice(0, n)) > maxWidth) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > maxWidth) { out.push(line); line = word; } else line = next;
    }
    out.push(line);
  }
  return out;
}

export const mmToPt = (mm: number) => (mm * 72) / 25.4;

/** Text the standard PDF fonts (WinAnsi) can draw; anything else becomes "?". */
export function pdfText(s: string): string {
  return toWinAnsi(s).text;
}

/** Bytes of a data: URL (e.g. a signature PNG from a canvas). */
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Read a localStorage JSON value, never throwing (private mode, quota, bad JSON). */
export function loadJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

export function saveJson(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}
