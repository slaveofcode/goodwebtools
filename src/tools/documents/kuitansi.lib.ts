/**
 * Kuitansi (Indonesian receipt): amount parsing, terbilang words, receipt
 * numbering, and a renderer-agnostic layout (a list of drawing ops in mm) that
 * both the PDF writer here and the canvas preview / PNG export draw from.
 */
import { PDFDocument, rgb } from 'pdf-lib';
import { terbilangRupiah } from '@/tools/dev/terbilang.lib';
import { formatTanggal, wrapText, mmToPt } from './doc-common.lib';
import {
  A4, PT, embedTimes, pdfMeasure, embedOpImages, drawOpsOnPdf, drawOpsOnCanvas, canvasMeasure,
  type KOp, type Measure, type FontStyle,
} from './doc-draw.lib';

export interface KuitansiData {
  number: string;
  /** ISO date YYYY-MM-DD. */
  date: string;
  city: string;
  from: string;
  amount: number;
  words: string;
  purpose: string;
  receiver: string;
  meterai: boolean;
  /** PNG data URL of the receiver's signature. */
  signature?: string;
}

/** UU No. 10/2020: documents stating an amount above Rp5.000.000 carry Rp10.000 stamp duty. */
export const METERAI_THRESHOLD = 5_000_000;
export const needsMeterai = (amount: number) => amount > METERAI_THRESHOLD;

/** "Rp 1.500.000,-" / "1,500,000" / "1500000" → 1500000. Decimals after a comma are dropped. */
export function parseRupiah(input: string): number {
  let s = (input ?? '').replace(/[^\d.,]/g, '');
  // "12.500,50" (Indonesian decimals) → drop the ",50"; "1,500,000" (US grouping) stays digits.
  const m = /,(\d{1,2})$/.exec(s);
  if (m && s.includes('.')) s = s.slice(0, m.index);
  else if (/,-?$/.test(input.trim())) s = s.replace(/,$/, '');
  const digits = s.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

export function formatThousands(n: number): string {
  if (!n) return '';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export const formatRupiahKuitansi = (n: number) => `Rp ${formatThousands(n) || '0'},-`;

/** 1500000 → "Satu Juta Lima Ratus Ribu Rupiah". */
export function amountWords(n: number): string {
  if (!n) return '';
  return terbilangRupiah(n).split(' ').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
}

/** Suggest the next receipt number: increments the last run of digits, keeping its padding. */
export function nextReceiptNumber(prev: string): string {
  const s = (prev ?? '').trim();
  if (!s) return '001';
  const m = /(\d+)(?!.*\d)/.exec(s);
  if (!m) return `${s}-001`;
  const next = String(Number(m[1]) + 1).padStart(m[1].length, '0');
  return s.slice(0, m.index) + next + s.slice(m.index + m[1].length);
}

// ---- Layout -------------------------------------------------------------

export const KUITANSI_W = 190;
export const KUITANSI_H = 92;
export { A4 };

export type PerPage = 1 | 2 | 3;

/** Top-left corners (mm) of each receipt on an A4 portrait page. */
export function slotOrigins(perPage: PerPage): { x: number; y: number }[] {
  const slotH = A4.h / perPage;
  const x = (A4.w - KUITANSI_W) / 2;
  return Array.from({ length: perPage }, (_, i) => ({
    x,
    y: perPage === 1 ? 10 : i * slotH + (slotH - KUITANSI_H) / 2,
  }));
}

export type { KOp, Measure, FontStyle };

/** Fit text into at most `maxLines` lines, shrinking the font a little before clipping. */
function fitLines(text: string, maxW: number, sizes: number[], maxLines: number, style: FontStyle, measure: Measure) {
  for (const size of sizes) {
    const lines = wrapText(text, maxW, s => measure(s, size, style)).filter((l, i, a) => l || i < a.length - 1);
    if (!lines.length) return { size, lines: [''] };
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  const lines = wrapText(text, maxW, s => measure(s, size, style)).slice(0, maxLines);
  lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s*\S{0,3}$/, '')}…`;
  return { size, lines };
}

/** The receipt as drawing ops, in mm from its top-left corner. Text y is the baseline. */
export function layoutKuitansi(d: KuitansiData, measure: Measure): KOp[] {
  const ops: KOp[] = [];
  const L = 8, R = KUITANSI_W - 8, labelX = L, colonX = 47, valueX = 50, valueW = R - valueX;
  const text = (x: number, y: number, t: string, size: number, style: FontStyle = 'regular', align: 'left' | 'center' | 'right' = 'left') =>
    ops.push({ kind: 'text', x, y, text: t, size, style, align });

  ops.push({ kind: 'rect', x: 0, y: 0, w: KUITANSI_W, h: KUITANSI_H, stroke: '#111111', lineWidth: 0.6 });
  ops.push({ kind: 'rect', x: 1.5, y: 1.5, w: KUITANSI_W - 3, h: KUITANSI_H - 3, stroke: '#111111', lineWidth: 0.2 });
  text(L, 13, 'KUITANSI', 18, 'bold');
  text(R, 12.5, `No. ${d.number || '-'}`, 10.5, 'regular', 'right');
  ops.push({ kind: 'line', x1: L, y1: 17, x2: R, y2: 17, lineWidth: 0.4 });

  const row = (y: number, label: string) => { text(labelX, y, label, 10.5); text(colonX, y, ':', 10.5); };

  // Sudah terima dari
  row(26, 'Sudah terima dari');
  const from = fitLines(d.from || ' ', valueW, [11, 10, 9], 1, 'bold', measure);
  text(valueX, 26, from.lines[0].trim(), from.size, 'bold');

  // Banyaknya uang — the shaded words box
  row(35, 'Banyaknya uang');
  const words = fitLines(d.words || ' ', valueW - 4, [10.5, 9.5, 8.5], 2, 'boldItalic', measure);
  const lineH = words.size * PT * 1.35;
  const boxH = words.lines.length * lineH + 3;
  ops.push({ kind: 'rect', x: valueX - 1, y: 30.5, w: valueW + 1, h: boxH, fill: '#e6e6e6' });
  words.lines.forEach((l, i) => text(valueX + 1, 35 + i * lineH, l, words.size, 'boldItalic'));

  // Untuk pembayaran
  const py = 30.5 + boxH + 6;
  row(py, 'Untuk pembayaran');
  const purpose = fitLines(d.purpose || ' ', valueW, [10.5, 9.5, 8.5], 2, 'regular', measure);
  purpose.lines.forEach((l, i) => text(valueX, py + i * purpose.size * PT * 1.35, l, purpose.size));

  // Amount box (bottom left)
  const amountY = 68;
  ops.push({ kind: 'rect', x: L, y: amountY, w: 66, h: 12, stroke: '#111111', lineWidth: 0.8 });
  ops.push({ kind: 'rect', x: L + 1, y: amountY + 1, w: 64, h: 10, fill: '#e6e6e6' });
  const amt = formatRupiahKuitansi(d.amount);
  const amtSize = measure(amt, 15, 'bold') > 60 ? 12 : 15;
  text(L + 3, amountY + 8.2, amt, amtSize, 'bold');

  // Place, date and signature (bottom right)
  const cx = 150;
  const place = [d.city, formatTanggal(d.date)].filter(Boolean).join(', ');
  text(cx, 64, place, 10.5, 'regular', 'center');
  text(cx, 69, 'Penerima,', 10.5, 'regular', 'center');
  if (d.meterai) {
    ops.push({ kind: 'rect', x: 108, y: 70.5, w: 22, h: 14, stroke: '#666666', lineWidth: 0.3, dash: true });
    text(119, 76.5, 'METERAI', 7, 'bold', 'center');
    text(119, 80.5, '10.000', 7, 'regular', 'center');
  }
  if (d.signature) ops.push({ kind: 'image', x: cx - 20, y: 70.5, w: 40, h: 14, src: d.signature });
  const name = fitLines(d.receiver || ' ', 50, [10.5, 9.5, 8.5], 1, 'bold', measure).lines[0].trim();
  if (name) text(cx, 88, name, 10.5, 'bold', 'center');
  const half = Math.max(18, (name ? measure(name, 10.5, 'bold') : 0) / 2 + 2);
  ops.push({ kind: 'line', x1: cx - half, y1: 89, x2: cx + half, y2: 89, lineWidth: 0.3 });
  return ops;
}

// ---- PDF ----------------------------------------------------------------

/** A4 PDF with `perPage` copies of the receipt; text stays selectable (standard Times font). */
export async function kuitansiPdf(d: KuitansiData, perPage: PerPage): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Kuitansi ${d.number}`.trim());
  doc.setCreator('GoodWebTools');
  const fonts = await embedTimes(doc);
  const ops = layoutKuitansi(d, pdfMeasure(fonts));
  const images = await embedOpImages(doc, ops);
  const page = doc.addPage([mmToPt(A4.w), mmToPt(A4.h)]);
  for (const s of slotOrigins(perPage)) drawOpsOnPdf(page, ops, fonts, images, s.x, s.y);
  // Dashed cut lines between receipts.
  const H = page.getHeight();
  for (let i = 1; i < perPage; i++) {
    const y = H - mmToPt((A4.h / perPage) * i);
    page.drawLine({ start: { x: mmToPt(5), y }, end: { x: mmToPt(A4.w - 5), y }, thickness: 0.4, color: rgb(0.6, 0.6, 0.6), dashArray: [4, 3] });
  }
  return doc.save();
}

/** Draw the receipt on a canvas (preview and PNG export). */
export function drawKuitansi(ctx: CanvasRenderingContext2D, d: KuitansiData, pxPerMm: number, images: Map<string, HTMLImageElement>) {
  drawOpsOnCanvas(ctx, layoutKuitansi(d, canvasMeasure(ctx)), pxPerMm, images, KUITANSI_W, KUITANSI_H);
}
