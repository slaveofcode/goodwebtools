/**
 * Attendance sheets to print or fill in: a monthly grid for a class or team, with
 * weekends and Indonesian holidays shaded, and a sign-in sheet for an event. Pure.
 */
import { holidaysFor } from '@/tools/calculators/kalender.lib';
import { fitSize, polyPath, rectPath, type ArtFont, type ArtMeasure, type ArtOp, type ArtPage } from './art.lib';
import { formatTanggal } from './doc-common.lib';
import { colName, type XCell, type XSheet } from './xlsx-lite.lib';
import type { Lang } from '@/i18n/config';

export type Weekend = 'satsun' | 'sun' | 'fri' | 'none';
export type Paper = 'a4' | 'f4';
/** F4 (folio) as sold in Indonesia is 215 × 330 mm. */
export const PAPER: Record<Paper, [number, number]> = { a4: [210, 297], f4: [215, 330] };
export const MAX_NAMES = 500;

export interface DayRules { weekend: Weekend; holidays: boolean; leave: boolean; extra: string }
export interface Monthly extends DayRules {
  title: string; org: string; group: string; month: string; names: string[]; blank: number; legend: string; signRole: string; signName: string; paper: Paper;
}
export const COLUMNS = ['org', 'position', 'phone', 'email', 'note'] as const;
export type Column = (typeof COLUMNS)[number];
export interface SignIn { title: string; org: string; date: string; time: string; place: string; names: string[]; rows: number; columns: Column[]; zigzag: boolean; landscape: boolean; paper: Paper }

const id = (l: Lang) => l === 'id';
export const defaultMonthly = (l: Lang, month: string): Monthly => ({
  title: id(l) ? 'DAFTAR HADIR' : 'ATTENDANCE SHEET', org: '', group: '', month, names: [], blank: 25,
  legend: id(l) ? 'H = Hadir, S = Sakit, I = Izin, A = Alpa' : 'P = Present, S = Sick, L = Leave, A = Absent',
  weekend: 'satsun', holidays: true, leave: true, extra: '', signRole: id(l) ? 'Wali Kelas' : 'Supervisor', signName: '', paper: 'a4',
});
export const defaultSignIn = (l: Lang): SignIn => ({ title: id(l) ? 'DAFTAR HADIR ACARA' : 'EVENT SIGN-IN SHEET', org: '', date: '', time: '', place: '', names: [], rows: 25, columns: ['org', 'phone'], zigzag: true, landscape: false, paper: 'a4' });

const INITIAL = { id: ['Mg', 'Sn', 'Sl', 'Rb', 'Km', 'Jm', 'Sb'], en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] };
const MONTH = {
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
export const COLUMN_LABEL: Record<Lang, Record<Column | 'no' | 'name' | 'sign', string>> = {
  en: { no: 'No', name: 'Name', org: 'Organisation', position: 'Position', phone: 'Phone', email: 'Email', note: 'Notes', sign: 'Signature' },
  id: { no: 'No', name: 'Nama', org: 'Instansi / Alamat', position: 'Jabatan', phone: 'No. HP', email: 'Email', note: 'Keterangan', sign: 'Tanda tangan' },
};

/** "3, 5-7" → 3, 5, 6, 7 (days 1–31; reversed ranges are fine). */
export function parseDays(s: string): Set<number> {
  const out = new Set<number>();
  for (const m of s.matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)) {
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    if (Math.max(a, b) > 99) continue;
    for (let d = Math.max(1, Math.min(a, b)); d <= Math.min(31, Math.max(a, b)); d++) out.add(d);
  }
  return out;
}

/** "H = Hadir, S = Sakit" → [["H", "Hadir"], …]; up to 6 codes. */
export const parseLegend = (s: string): [string, string][] => s.split(/[,;\n]/)
  .map(p => /^\s*(\S{1,3})\s*[=:]\s*(.+?)\s*$/.exec(p)).filter((m): m is RegExpExecArray => !!m)
  .map((m): [string, string] => [m[1].toUpperCase(), m[2]]).slice(0, 6);

/** Names from pasted text: numbering is dropped, spreadsheets give the first column with letters. */
export const splitNames = (text: string): string[] => text.replace(/^\uFEFF/, '').split(/\r?\n/)
  .map(l => (l.split('\t').find(c => /\p{L}/u.test(c)) ?? '').replace(/^\s*\d+\s*[.)-]\s*/, '').trim()).filter(Boolean).slice(0, MAX_NAMES);

export interface MonthDay { day: number; initial: string; off: boolean; reason: string }
export function monthDays(month: string, o: DayRules, lang: Lang): MonthDay[] {
  const [y, m] = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month.split('-').map(Number) : [0, 0];
  if (!m) return [];
  const list = holidaysFor(y).filter(h => (h.type === 'libur' ? o.holidays : o.leave)), extra = parseDays(o.extra);
  return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => {
    const day = i + 1, wd = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
    const h = list.find(x => x.date === `${month}-${String(day).padStart(2, '0')}`);
    const weekend = o.weekend === 'satsun' ? wd === 0 || wd === 6 : o.weekend === 'sun' ? wd === 0 : o.weekend === 'fri' && wd === 5;
    return { day, initial: INITIAL[lang][wd], off: weekend || !!h || extra.has(day), reason: h ? (id(lang) ? h.nameId : h.nameEn) : '' };
  });
}
export const monthLabel = (month: string, lang: Lang) => { const [y, m] = month.split('-'); return MONTH[lang][Number(m) - 1] ? `${MONTH[lang][Number(m) - 1]} ${y}` : ''; };

const rowsOf = (names: string[], blank: number) => {
  const n = Math.min(MAX_NAMES, Math.max(names.length, Math.floor(blank) || 0, 1));
  return Array.from({ length: n }, (_, i) => names[i] ?? '');
};
const holidayNotes = (days: MonthDay[]) => days.filter(d => d.reason).map(d => `${d.day}: ${d.reason}`);

// ---------------------------------------------------------------- pages

const INK = '#111111', GREY = '#e5e7eb', OFF = '#f6cdcd', LINE = '#444444';
const M = 10;
const text = (t: string, x: number, y: number, size: number, font: ArtFont = 'sans', align: 'left' | 'center' | 'right' = 'left', color = INK): ArtOp => ({ kind: 'text', x, y, text: t, size, font, align, color });

/** Rule lines of a table as one path. */
const gridPath = (xs: number[], ys: number[]) => [...ys.map(y => polyPath([[xs[0], y], [xs[xs.length - 1], y]], false)), ...xs.map(x => polyPath([[x, ys[0]], [x, ys[ys.length - 1]]], false))].join('');

function shorten(s: string, width: number, size: number, min: number, m: ArtMeasure, font: ArtFont = 'sans'): { text: string; size: number } {
  const z = fitSize(s, width, size, min, font, m);
  if (m(s, z, font) <= width) return { text: s, size: z };
  const chars = [...s];
  while (chars.length && m(`${chars.join('')}…`, z, font) > width) chars.pop();
  return { text: `${chars.join('').trimEnd()}…`, size: z };
}

export function monthlyPages(o: Monthly, m: ArtMeasure, lang: Lang): ArtPage[] {
  const [short, long] = PAPER[o.paper], w = long, h = short;
  const days = monthDays(o.month, o, lang), codes = parseLegend(o.legend), rows = rowsOf(o.names, o.names.length ? 0 : o.blank), L = COLUMN_LABEL[lang];
  if (!days.length) return [];
  const noW = 8, sumW = 7, rest = w - 2 * M - noW - codes.length * sumW;
  const longest = Math.max(...rows.map(n => m(n, 9, 'sans')), 40) + 4;
  const nameW = Math.min(70, Math.max(38, longest)), dayW = Math.min(7.5, (rest - nameW) / days.length);
  const xs = [M, M + noW, M + noW + nameW];
  days.forEach(() => xs.push(xs[xs.length - 1] + dayW));
  codes.forEach(() => xs.push(xs[xs.length - 1] + sumW));
  const right = xs[xs.length - 1], headH = 9, notes = holidayNotes(days), signs = o.signRole.trim() || o.signName.trim();
  const foot = 6 + Math.ceil(notes.length / 3) * 4 + (signs ? 26 : 0);
  // Squeeze the rows a little when that keeps the whole class on one page.
  const onePage = (h - 2 * M - 13.5 - (o.org.trim() ? 6 : 0) - headH - foot) / rows.length;
  const rowH = onePage >= 4.6 ? Math.min(7, onePage) : 6.2;
  const pages: ArtPage[] = [];
  let at = 0;
  while (at < rows.length) {
    const ops: ArtOp[] = [];
    let y = M + 5;
    if (!at) {
      const t = shorten(o.title, w - 2 * M, 15, 8, m, 'sansBold');
      ops.push(text(t.text, w / 2, y, t.size, 'sansBold', 'center')); y += 6;
      if (o.org.trim()) { const s = shorten(o.org.trim(), w - 2 * M, 11, 7, m); ops.push(text(s.text, w / 2, y, s.size, 'sans', 'center')); y += 6; }
      const g = shorten(o.group.trim(), (w - 2 * M) * 0.6, 10, 7, m, 'sansBold');
      ops.push(text(g.text, M, y, g.size, 'sansBold'), text(monthLabel(o.month, lang), right, y, 10, 'sansBold', 'right')); y += 2.5;
    } else { ops.push(text(`${o.title} · ${monthLabel(o.month, lang)}`.slice(0, 120), M, y, 8)); y += 2; }
    let n = Math.min(rows.length - at, Math.floor((h - M - y - headH - 5) / rowH));
    // The last page also carries the legend, the holiday names and the signature.
    if (at + n >= rows.length) { const fit = Math.floor((h - M - y - headH - foot) / rowH + 1e-6); if (fit < n) n = Math.max(1, Math.min(n - 1, fit)); }
    const last = at + n >= rows.length, bottom = y + headH + n * rowH;
    days.forEach((d, i) => { if (d.off) ops.push({ kind: 'path', d: rectPath(xs[i + 2], y, dayW, bottom - y), fill: OFF }); });
    ops.push({ kind: 'path', d: rectPath(M, y, noW + nameW, headH), fill: GREY });
    if (codes.length) ops.push({ kind: 'path', d: rectPath(xs[2 + days.length], y, codes.length * sumW, headH), fill: GREY });
    ops.push({ kind: 'path', d: gridPath(xs, [y, y + headH, ...Array.from({ length: n }, (_, i) => y + headH + (i + 1) * rowH)]), stroke: LINE, lineWidth: 0.18 });
    ops.push(text(L.no, M + noW / 2, y + 5.6, 8, 'sansBold', 'center'), text(L.name, M + noW + nameW / 2, y + 5.6, 9, 'sansBold', 'center'));
    days.forEach((d, i) => {
      const cx = xs[i + 2] + dayW / 2, color = d.off ? '#b91c1c' : INK;
      ops.push(text(d.initial, cx, y + 3.6, 6, 'sans', 'center', color), text(String(d.day), cx, y + 7.4, 8, 'sansBold', 'center', color));
    });
    codes.forEach(([c], i) => ops.push(text(c, xs[2 + days.length + i] + sumW / 2, y + 5.6, 8, 'sansBold', 'center')));
    for (let i = 0; i < n; i++) {
      const base = y + headH + (i + 0.5) * rowH + 1.2, name = rows[at + i];
      ops.push(text(String(at + i + 1), M + noW / 2, base, 8, 'sans', 'center'));
      if (name) { const s = shorten(name, nameW - 3, 9, 5.5, m); ops.push(text(s.text, M + noW + 1.5, base, s.size)); }
    }
    if (last) {
      let fy = bottom + 4.5;
      if (codes.length) ops.push(text(codes.map(([c, l]) => `${c} = ${l}`).join(' · '), M, fy, 8));
      notes.forEach((s, i) => { const f = shorten(s, (w - 2 * M) / 3 - 3, 7, 5, m); ops.push(text(f.text, M + (i % 3) * ((w - 2 * M) / 3), fy + 4.5 + Math.floor(i / 3) * 4, f.size, 'sans', 'left', '#b91c1c')); });
      if (signs) {
        fy += 4 + Math.ceil(notes.length / 3) * 4;
        const cx = right - 32;
        if (o.signRole.trim()) ops.push(text(o.signRole.trim().slice(0, 60), cx, fy + 2, 9, 'sans', 'center'));
        ops.push(text(o.signName.trim() ? o.signName.trim().slice(0, 60) : '(………………………………)', cx, fy + 21, 9, o.signName.trim() ? 'sansBold' : 'sans', 'center'));
      }
    }
    pages.push({ w, h, ops });
    at += n;
  }
  if (pages.length > 1) pages.forEach((p, i) => p.ops.push(text(`${i + 1}/${pages.length}`, w - M, h - 5.5, 7, 'sans', 'right')));
  return pages;
}

const SHARE: Record<Column | 'name' | 'sign', number> = { name: 50, org: 40, position: 30, phone: 28, email: 40, note: 28, sign: 44 };

export function signInPages(o: SignIn, m: ArtMeasure, lang: Lang): ArtPage[] {
  const [a, b] = PAPER[o.paper], [w, h] = o.landscape ? [b, a] : [a, b], L = COLUMN_LABEL[lang];
  const cols = ['name', ...COLUMNS.filter(c => o.columns.includes(c)), 'sign'] as (Column | 'name' | 'sign')[];
  const noW = 9, total = cols.reduce((s, c) => s + SHARE[c], 0), xs = [M, M + noW];
  cols.forEach(c => xs.push(xs[xs.length - 1] + (SHARE[c] / total) * (w - 2 * M - noW)));
  const rows = rowsOf(o.names, o.rows), rowH = 9, headH = 8, right = xs[xs.length - 1], signX = xs[xs.length - 2];
  const info = [[id(lang) ? 'Hari/tanggal' : 'Date', formatTanggal(o.date, lang)], [id(lang) ? 'Waktu' : 'Time', o.time.trim()], [id(lang) ? 'Tempat' : 'Place', o.place.trim()]].filter(([, v]) => v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(o.date) && info[0]?.[1]) {
    const wd = new Date(`${o.date}T00:00:00Z`).getUTCDay();
    info[0][1] = `${(id(lang) ? ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'])[wd]}, ${info[0][1]}`;
  }
  const pages: ArtPage[] = [];
  let at = 0;
  while (at < rows.length) {
    const ops: ArtOp[] = [];
    let y = M + 6;
    if (!at) {
      const t = shorten(o.title, w - 2 * M, 16, 8, m, 'sansBold');
      ops.push(text(t.text, w / 2, y, t.size, 'sansBold', 'center')); y += 6.5;
      if (o.org.trim()) { const s = shorten(o.org.trim(), w - 2 * M, 12, 7, m); ops.push(text(s.text, w / 2, y, s.size, 'sans', 'center')); y += 6.5; }
      for (const [k, v] of info) { const s = shorten(v, w - 2 * M - 30, 10, 7, m); ops.push(text(k, M, y, 10), text(`: ${s.text}`, M + 26, y, s.size)); y += 5.2; }
      y += info.length ? -1.5 : -2;
    } else { ops.push(text(o.title.slice(0, 120), M, y - 1, 8)); y += 1; }
    const n = Math.max(1, Math.min(rows.length - at, Math.floor((h - M - y - headH - 2) / rowH)));
    ops.push({ kind: 'path', d: rectPath(M, y, right - M, headH), fill: GREY });
    ops.push({ kind: 'path', d: gridPath(xs, [y, y + headH, ...Array.from({ length: n }, (_, i) => y + headH + (i + 1) * rowH)]), stroke: LINE, lineWidth: 0.2 });
    ops.push(text(L.no, M + noW / 2, y + 5.3, 9, 'sansBold', 'center'));
    cols.forEach((c, i) => { const cw = xs[i + 2] - xs[i + 1], s = shorten(L[c], cw - 2, 9.5, 6, m, 'sansBold'); ops.push(text(s.text, xs[i + 1] + cw / 2, y + 5.3, s.size, 'sansBold', 'center')); });
    for (let i = 0; i < n; i++) {
      const top = y + headH + i * rowH, no = at + i + 1, name = rows[at + i];
      ops.push(text(String(no), M + noW / 2, top + 5.8, 9, 'sans', 'center'));
      if (name) { const s = shorten(name, xs[2] - xs[1] - 3, 10, 6, m); ops.push(text(s.text, xs[1] + 1.5, top + 5.8, s.size)); }
      // Signature numbers alternate left and right so neighbouring signatures don't collide.
      if (o.zigzag) ops.push(text(`${no}.`, no % 2 ? signX + 1.5 : (signX + right) / 2 + 1, top + 3.4, 7, 'sans', 'left', '#555555'));
    }
    pages.push({ w, h, ops });
    at += n;
  }
  if (pages.length > 1) pages.forEach((p, i) => p.ops.push(text(`${i + 1}/${pages.length}`, w - M, h - 5, 7, 'sans', 'right')));
  return pages;
}

// ---------------------------------------------------------------- Excel

export function monthlySheet(o: Monthly, lang: Lang): XSheet {
  const days = monthDays(o.month, o, lang), codes = parseLegend(o.legend), rows = rowsOf(o.names, o.names.length ? 0 : o.blank), L = COLUMN_LABEL[lang];
  const width = 2 + days.length + codes.length, out: (XCell | null)[][] = [
    [{ v: o.title, s: 'title' }], [{ v: [o.org.trim(), o.group.trim()].filter(Boolean).join(' · '), s: 'bold' }], [{ v: monthLabel(o.month, lang), s: 'bold' }],
    [{ v: '', s: 'head' }, { v: '', s: 'head' }, ...days.map((d): XCell => ({ v: d.initial, s: d.off ? 'headOff' : 'head' })), ...codes.map((): XCell => ({ v: '', s: 'head' }))],
    [{ v: L.no, s: 'head' }, { v: L.name, s: 'head' }, ...days.map((d): XCell => ({ v: d.day, s: d.off ? 'headOff' : 'head' })), ...codes.map(([c]): XCell => ({ v: c, s: 'head' }))],
  ];
  const first = 'C', lastCol = colName(1 + days.length);
  rows.forEach((name, i) => {
    const r = out.length + 1;
    out.push([{ v: i + 1, s: 'center' }, { v: name, s: 'cell' }, ...days.map((d): XCell => ({ v: '', s: d.off ? 'off' : 'center' })),
      ...codes.map(([c]): XCell => ({ f: `COUNTIF($${first}${r}:$${lastCol}${r},"${c.replace(/"/g, '""').replace(/[*?~]/g, '~$&')}")`, s: 'center' }))]);
  });
  out.push([], [{ v: codes.map(([c, l]) => `${c} = ${l}`).join(' · '), s: 'small' }], ...holidayNotes(days).map((s): XCell[] => [{ v: s, s: 'small' }]));
  if (o.signRole.trim() || o.signName.trim()) {
    const pad = (c: XCell): (XCell | null)[] => [...Array<null>(Math.max(0, width - 8)).fill(null), c];
    out.push([], pad({ v: o.signRole.trim() }), [], [], [], pad({ v: o.signName.trim() || '(…………………………)' }));
  }
  return {
    name: monthLabel(o.month, lang) || 'Attendance', rows: out, landscape: true, paper: o.paper === 'f4' ? 14 : 9, freeze: { col: 2, row: 5 }, titleRows: [4, 5],
    widths: [5, Math.min(40, Math.max(20, ...rows.map(n => n.length + 2))), ...days.map(() => 3.6), ...codes.map(() => 4.5)],
    heights: out.map((_, i) => (i === 0 ? 24 : i > 4 && i < 5 + rows.length ? 18 : undefined)), merges: [`A1:${colName(width - 1)}1`],
  };
}

export function signInSheet(o: SignIn, lang: Lang): XSheet {
  const L = COLUMN_LABEL[lang], cols = ['name', ...COLUMNS.filter(c => o.columns.includes(c)), 'sign'] as (Column | 'name' | 'sign')[];
  const out: (XCell | null)[][] = [[{ v: o.title, s: 'title' }], [{ v: o.org.trim(), s: 'bold' }],
    [{ v: [formatTanggal(o.date, lang), o.time.trim(), o.place.trim()].filter(Boolean).join(' · ') }],
    [{ v: L.no, s: 'head' }, ...cols.map((c): XCell => ({ v: L[c], s: 'head' }))]];
  const rows = rowsOf(o.names, o.rows);
  rows.forEach((n, i) => out.push([{ v: i + 1, s: 'center' }, ...cols.map((c): XCell => ({ v: c === 'name' ? n : '', s: 'cell' }))]));
  return {
    name: lang === 'id' ? 'Daftar Hadir' : 'Sign-in', rows: out, landscape: o.landscape, paper: o.paper === 'f4' ? 14 : 9, freeze: { col: 0, row: 4 }, titleRows: [4, 4],
    widths: [5, ...cols.map(c => SHARE[c] * 0.55)], heights: out.map((_, i) => (i === 0 ? 24 : i > 3 ? 26 : undefined)), merges: [`A1:${colName(cols.length)}1`],
  };
}
