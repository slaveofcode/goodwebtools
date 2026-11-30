// Excel (XLSX/XLS/ODS/CSV) → PDF with real, selectable text. Each sheet is laid
// out as a table: columns shrink to fit the page width (down to 60%), and a
// sheet wider than that is split into column groups, page across then down.
// Uses the standard PDF font (Helvetica), which covers Western text; any other
// character is replaced and counted so the page can say so.
import * as XLSX from 'xlsx';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export interface SheetData { name: string; rows: string[][]; colWidths: number[] }
export interface PageSize { w: number; h: number }
export const PAGE_SIZES = { a4: { w: 595.28, h: 841.89 }, letter: { w: 612, h: 792 }, legal: { w: 612, h: 1008 } } as const;

/** Read every non-empty sheet as formatted text (what Excel shows), trimmed to the used area. */
export function readSheets(data: ArrayBuffer | Uint8Array): SheetData[] {
  const wb = XLSX.read(data, { type: 'array', cellDates: true });
  const out: SheetData[] = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const raw = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: true }) as unknown[][];
    let rows = raw.map(r => r.map(c => (c == null ? '' : String(c))));
    while (rows.length && rows[rows.length - 1].every(c => !c.trim())) rows.pop();
    const width = rows.reduce((m, r) => { let n = r.length; while (n && !r[n - 1].trim()) n--; return Math.max(m, n); }, 0);
    if (!rows.length || !width) continue;
    rows = rows.map(r => Array.from({ length: width }, (_, i) => r[i] ?? ''));
    const cols = (ws['!cols'] ?? []) as { wch?: number; wpx?: number }[];
    const colWidths = Array.from({ length: width }, (_, i) => {
      const set = cols[i]?.wch ?? (cols[i]?.wpx ? cols[i].wpx! / 7 : undefined);
      const content = Math.max(...rows.map(r => r[i].length));
      return Math.min(40, Math.max(4, set ?? content + 1));
    });
    out.push({ name, rows, colWidths });
  }
  return out;
}

export interface LayoutOpts { page: PageSize; landscape: boolean; margin: number; fontSize: number; repeatHeader: boolean }
export interface PagePlan { rowStart: number; rowEnd: number; colStart: number; colEnd: number; scale: number; header: boolean }

const MIN_SCALE = 0.6;
const CHAR_W = 0.55; // average Helvetica glyph width, in ems
const PAD = 6;
export const colWidthPt = (chars: number, fontSize: number) => chars * fontSize * CHAR_W + PAD;
const rowHeightPt = (fontSize: number) => fontSize * 1.6;
const TITLE_H = 18;

/** Split a sheet into pages: column groups that fit the width, then as many rows as fit. */
export function planPages(sheet: SheetData, o: LayoutOpts): PagePlan[] {
  const pw = o.landscape ? o.page.h : o.page.w, ph = o.landscape ? o.page.w : o.page.h;
  const availW = pw - 2 * o.margin, availH = ph - 2 * o.margin - TITLE_H;
  const widths = sheet.colWidths.map(c => colWidthPt(c, o.fontSize));
  const total = widths.reduce((a, b) => a + b, 0);
  // Column groups
  const groups: { start: number; end: number; scale: number }[] = [];
  if (total * MIN_SCALE <= availW) {
    groups.push({ start: 0, end: widths.length, scale: Math.min(1, availW / total) });
  } else {
    let start = 0, w = 0;
    for (let i = 0; i < widths.length; i++) {
      if (i > start && (w + widths[i]) * MIN_SCALE > availW) { groups.push({ start, end: i, scale: Math.min(1, availW / w) }); start = i; w = 0; }
      w += widths[i];
    }
    groups.push({ start, end: widths.length, scale: Math.min(1, availW / w) });
  }
  const pages: PagePlan[] = [];
  for (const g of groups) {
    const perPage = Math.max(1, Math.floor(availH / (rowHeightPt(o.fontSize) * g.scale)));
    let row = 0;
    while (row < sheet.rows.length) {
      const header = o.repeatHeader && row > 0;
      const fit = header ? Math.max(1, perPage - 1) : perPage;
      pages.push({ rowStart: row, rowEnd: Math.min(sheet.rows.length, row + fit), colStart: g.start, colEnd: g.end, scale: g.scale, header });
      row += fit;
    }
  }
  return pages;
}

// Characters the standard PDF fonts (WinAnsi) can draw: printable Latin-1 plus the cp1252 extras.
const CP1252 = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const drawable = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || CP1252.includes(ch);
};

/** Text the standard PDF font can draw: anything else becomes "?", counted in `replaced`. */
export function toWinAnsi(s: string): { text: string; replaced: number } {
  let replaced = 0, text = '';
  for (const ch of s.replace(/[\t\r\n]+/g, ' ')) {
    if (drawable(ch)) text += ch; else { text += '?'; replaced++; }
  }
  return { text, replaced };
}

function fit(font: PDFFont, text: string, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (font.widthOfTextAtSize(text.slice(0, mid) + '…', size) <= maxW) lo = mid; else hi = mid - 1; }
  return lo ? text.slice(0, lo) + '…' : '';
}

export interface PdfOpts { page: PageSize; landscape: boolean; gridlines: boolean; repeatHeader: boolean; fontSize?: number }

/** Build the PDF. `replaced` counts characters the PDF font couldn't draw. */
export async function sheetsToPdf(sheets: SheetData[], o: PdfOpts): Promise<{ bytes: Uint8Array; replaced: number; pages: number }> {
  const fontSize = o.fontSize ?? 9;
  const margin = 36;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pw = o.landscape ? o.page.h : o.page.w, ph = o.landscape ? o.page.w : o.page.h;
  let replaced = 0;
  const clean = (s: string) => { const r = toWinAnsi(s); replaced += r.replaced; return r.text; };
  for (const sheet of sheets) {
    const plans = planPages(sheet, { page: o.page, landscape: o.landscape, margin, fontSize, repeatHeader: o.repeatHeader });
    const widths = sheet.colWidths.map(c => colWidthPt(c, fontSize));
    plans.forEach((plan, pi) => {
      const page: PDFPage = doc.addPage([pw, ph]);
      const s = plan.scale, size = fontSize * s, rowH = rowHeightPt(fontSize) * s;
      page.drawText(fit(bold, clean(`${sheet.name}${plans.length > 1 ? `  (${pi + 1}/${plans.length})` : ''}`), 10, pw - 2 * margin), { x: margin, y: ph - margin - 10, size: 10, font: bold });
      let y = ph - margin - TITLE_H;
      const rows = [...(plan.header ? [0] : []), ...Array.from({ length: plan.rowEnd - plan.rowStart }, (_, i) => plan.rowStart + i)];
      const tableW = widths.slice(plan.colStart, plan.colEnd).reduce((a, b) => a + b, 0) * s;
      for (const r of rows) {
        let x = margin;
        const isHeader = r === 0 && o.repeatHeader;
        for (let c = plan.colStart; c < plan.colEnd; c++) {
          const w = widths[c] * s;
          const text = fit(isHeader ? bold : font, clean(sheet.rows[r][c]), size, w - (PAD * s));
          if (text) page.drawText(text, { x: x + (PAD / 2) * s, y: y - rowH + rowH * 0.32, size, font: isHeader ? bold : font, color: rgb(0, 0, 0) });
          if (o.gridlines) page.drawLine({ start: { x, y }, end: { x, y: y - rowH }, thickness: 0.4, color: rgb(0.7, 0.7, 0.7) });
          x += w;
        }
        if (o.gridlines) {
          page.drawLine({ start: { x, y }, end: { x, y: y - rowH }, thickness: 0.4, color: rgb(0.7, 0.7, 0.7) });
          page.drawLine({ start: { x: margin, y }, end: { x: margin + tableW, y }, thickness: 0.4, color: rgb(0.7, 0.7, 0.7) });
        }
        y -= rowH;
      }
      if (o.gridlines) page.drawLine({ start: { x: margin, y }, end: { x: margin + tableW, y }, thickness: 0.4, color: rgb(0.7, 0.7, 0.7) });
    });
  }
  if (!doc.getPageCount()) doc.addPage([pw, ph]);
  return { bytes: await doc.save(), replaced, pages: doc.getPageCount() };
}
