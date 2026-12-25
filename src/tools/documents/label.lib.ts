/**
 * Label maker: shipping, price and name labels laid out in millimetres, one per
 * page (thermal rolls) or in a grid on A4. The same drawing ops feed the PDF
 * (Helvetica, selectable text) and the SVG used for the preview and for printing.
 */
import { PDFDocument, StandardFonts, type PDFFont } from 'pdf-lib';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { parseCsv } from '@/tools/dev/csv.lib';
import { toWinAnsi } from '@/tools/pdf/xlsx-pdf.lib';
import { mmToPt, wrapText } from './doc-common.lib';
import { drawOpsOnPdf, A4, PT, type FontStyle, type KOp, type Measure, type PdfFonts } from './doc-draw.lib';
import type { Lang } from '@/i18n/config';

export type LabelType = 'shipping' | 'price' | 'name';
export type CodeType = 'none' | 'code128' | 'ean13' | 'qr';
export type Field = 'name' | 'phone' | 'address' | 'courier' | 'cod' | 'note' | 'price' | 'oldPrice' | 'code' | 'copies';

export interface LabelData {
  /** Recipient, product or person, depending on the label type. */
  name: string;
  phone: string; address: string; courier: string; cod: string; note: string;
  price: string; oldPrice: string; code: string;
  copies: number;
}
export interface Sender { name: string; phone: string; address: string }
export interface Grid { cols: number; rows: number; marginX: number; marginY: number; gapX: number; gapY: number }
export type PageSpec = { kind: 'single'; w: number; h: number } | { kind: 'sheet'; grid: Grid };
export interface LabelJob {
  type: LabelType;
  labels: LabelData[];
  sender: Sender;
  codeType: CodeType;
  lang: Lang;
  page: PageSpec;
  /** First label position to use on the first sheet, from 1. */
  start: number;
  cutLines: boolean;
}

export const emptyLabel = (): LabelData => ({ name: '', phone: '', address: '', courier: '', cod: '', note: '', price: '', oldPrice: '', code: '', copies: 1 });
export const isBlank = (l: LabelData) => (Object.keys(l) as Field[]).every(k => k === 'copies' || !String(l[k]).trim());

export const FIELDS: Record<LabelType, Field[]> = {
  shipping: ['name', 'phone', 'address', 'courier', 'cod', 'note', 'code', 'copies'],
  price: ['name', 'price', 'oldPrice', 'code', 'copies'],
  name: ['name', 'phone', 'address', 'code', 'copies'],
};

export const MAX_LABELS = 500;
export const MAX_COPIES = 100;
/** Custom sizes and sheets are kept in this range (mm). */
export const MIN_MM = 10, MAX_MM = 300;

export const SIZES = ([[100, 150], [100, 100], [78, 100], [58, 40], [40, 30], [33, 15]] as const).map(([w, h]) => ({ id: `${w}x${h}`, w, h }));

const grid = (cols: number, rows: number, marginX: number, marginY: number, gapX: number, gapY = 0) => ({ id: `${cols}x${rows}`, cols, rows, marginX, marginY, gapX, gapY });
/** Common A4 label sheets. The label size follows from the margins and gaps. */
export const SHEETS: ({ id: string } & Grid)[] = [
  grid(2, 2, 0, 0, 0),
  grid(2, 4, 4.65, 13.1, 2.5),
  grid(2, 5, 4.65, 6, 2.5),
  grid(3, 7, 7.25, 15.15, 2.5),
  grid(3, 8, 7.25, 12.9, 2.5),
  grid(4, 10, 8, 21.5, 0),
];

export interface Sheet { w: number; h: number; slots: { x: number; y: number }[] }

/** Label size and positions on A4, or null when the grid leaves labels under 5 mm. */
export function sheetLayout(g: Grid): Sheet | null {
  const { cols, rows } = g;
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 1 || rows < 1 || cols > 20 || rows > 40) return null;
  const w = (A4.w - 2 * g.marginX - (cols - 1) * g.gapX) / cols;
  const h = (A4.h - 2 * g.marginY - (rows - 1) * g.gapY) / rows;
  if (!(w >= 5 && h >= 5)) return null;
  const slots = Array.from({ length: cols * rows }, (_, i) => ({
    x: g.marginX + (i % cols) * (w + g.gapX), y: g.marginY + Math.floor(i / cols) * (h + g.gapY),
  }));
  return { w, h, slots };
}

/** Spread `n` labels over pages of `perPage`, starting at position `start` (from 1). */
export function paginate(n: number, perPage: number, start: number): { item: number; slot: number }[][] {
  const pages: { item: number; slot: number }[][] = [];
  const skip = Math.min(perPage, Math.max(1, Math.floor(start) || 1)) - 1;
  for (let i = 0; i < n; i++) {
    const at = i + skip, p = Math.floor(at / perPage);
    (pages[p] ??= []).push({ item: i, slot: at % perPage });
  }
  return pages;
}

// ---------------------------------------------------------------- text

const drawable = (ch: string) => toWinAnsi(ch).replaced === 0;

/**
 * Width in mm from Helvetica's own character widths. Characters the PDF font
 * lacks count as a full em, so they also fit when the browser prints them.
 */
export async function helveticaMeasure(): Promise<Measure> {
  const fonts = await embedHelvetica(await PDFDocument.create());
  const cache: Record<string, Map<string, number>> = { regular: new Map(), bold: new Map() };
  const face = (s: FontStyle) => (s === 'bold' || s === 'boldItalic' ? 'bold' : 'regular');
  return (text, size, style) => {
    const f = face(style), m = cache[f];
    let em = 0;
    for (const ch of text) {
      let w = m.get(ch);
      if (w === undefined) { w = drawable(ch) ? fonts[f].widthOfTextAtSize(ch, 1) : 1; m.set(ch, w); }
      em += w;
    }
    return em * size * PT;
  };
}

async function embedHelvetica(doc: PDFDocument): Promise<PdfFonts> {
  const regular: PDFFont = await doc.embedFont(StandardFonts.Helvetica), bold: PDFFont = await doc.embedFont(StandardFonts.HelveticaBold);
  return { regular, bold, italic: regular, boldItalic: bold };
}

/** "15000", "15.000", "15,000.00" → "Rp15.000"; anything that isn't a plain amount is kept as typed. */
export function formatPrice(input: string): string {
  const raw = input.trim();
  let s = raw.replace(/^rp\.?\s*/i, '');
  const cents = /^([\d.,]*\d{3})[.,]\d{1,2}$/.exec(s);
  if (cents) s = cents[1];
  if (!/^\d+$/.test(s) && !/^\d{1,3}([.,]\d{3})+$/.test(s)) return raw;
  const digits = s.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return `Rp${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

// ---------------------------------------------------------------- codes

export type Code =
  | { kind: 'bars'; bars: string; text: string }
  /** Horizontal runs of dark modules. */
  | { kind: 'qr'; size: number; runs: { x: number; y: number; n: number }[]; text: string };

/** Encode a barcode or QR, or null when the value doesn't fit the format. */
export function encodeCode(type: CodeType, value: string): Code | null {
  const v = value.trim();
  if (type === 'none' || !v) return null;
  try {
    if (type === 'qr') {
      const m = QRCode.create(v, { errorCorrectionLevel: 'M' }).modules;
      const runs: { x: number; y: number; n: number }[] = [];
      for (let y = 0; y < m.size; y++) {
        for (let x = 0; x < m.size; x++) {
          if (!m.data[y * m.size + x]) continue;
          let n = 1;
          while (x + n < m.size && m.data[y * m.size + x + n]) n++;
          runs.push({ x, y, n });
          x += n;
        }
      }
      return { kind: 'qr', size: m.size, runs, text: v };
    }
    if (type === 'code128' && !/^[\x20-\x7e]+$/.test(v)) return null;
    const out: { encodings?: { data: string; text?: string }[] } = {};
    JsBarcode(out, v, { format: type === 'ean13' ? 'EAN13' : 'CODE128', flat: true });
    const bars = (out.encodings ?? []).map(e => e.data).join('');
    if (!/1/.test(bars)) return null;
    return { kind: 'bars', bars, text: (out.encodings ?? []).map(e => e.text ?? '').join('') || v };
  } catch { return null; }
}

/** Below these widths (mm) per module, label printers and phone cameras start to fail. */
const MIN_BAR = 0.19, MIN_QR = 0.3;
const QUIET_BARS = 10, QUIET_QR = 2;

// ---------------------------------------------------------------- one label

type Block =
  | { k: 'text'; text: string; size: number; style: FontStyle; align: 'left' | 'center'; oneLine?: boolean; strike?: boolean }
  | { k: 'pair'; left: string; right: string; size: number }
  | { k: 'code'; code: Code; h: number }
  | { k: 'rule' }
  | { k: 'gap'; h: number };

export interface LabelLayout {
  ops: KOp[];
  /** Some text had to be cut because the label is too small. */
  truncated: boolean;
  /** The code value doesn't fit the chosen format. */
  codeError: boolean;
  /** The code is drawn so small that it may not scan. */
  smallCode: boolean;
}

const LINE = 1.2, ASCENT = 0.95, MIN_PT = 5;
const INK = '#111111';

const WORDS: Record<Lang, { to: string; from: string; note: string }> = {
  en: { to: 'To', from: 'From', note: 'Note' },
  id: { to: 'Penerima', from: 'Pengirim', note: 'Catatan' },
};

function blocksFor(job: Pick<LabelJob, 'type' | 'sender' | 'lang'>, d: LabelData, code: Code | null, w: number, h: number): Block[] {
  const out: Block[] = [];
  const text = (t: string, size: number, o: Partial<Extract<Block, { k: 'text' }>> = {}) => {
    if (t.trim()) out.push({ k: 'text', text: t.trim(), size, style: 'regular', align: 'left', ...o });
  };
  if (job.type === 'price') {
    const big = Math.min(h * 0.85, w * 0.55);
    text(d.name, big * 0.45, { align: 'center', style: 'bold' });
    text(formatPrice(d.oldPrice), big * 0.42, { align: 'center', oneLine: true, strike: true });
    text(formatPrice(d.price), big, { align: 'center', oneLine: true, style: 'bold' });
    if (code) out.push({ k: 'gap', h: h * 0.02 }, { k: 'code', code, h: h * (code.kind === 'qr' ? 0.4 : 0.22) });
    return out;
  }
  const k = Math.min(1.2, Math.max(0.35, Math.sqrt((w * h) / 15000)));
  if (job.type === 'name') {
    text(d.name, 26 * k, { align: 'center', style: 'bold' });
    text(d.phone, 16 * k, { align: 'center', oneLine: true });
    text(d.address, 16 * k, { align: 'center' });
    if (code) out.push({ k: 'gap', h: h * 0.02 }, { k: 'code', code, h: h * (code.kind === 'qr' ? 0.35 : 0.2) });
    return out;
  }
  const t = WORDS[job.lang] ?? WORDS.en, rule = () => { if (out.length && out.at(-1)!.k !== 'rule') out.push({ k: 'rule' }); };
  const cod = d.cod.trim() && `COD ${formatPrice(d.cod.trim().replace(/^cod\s*/i, ''))}`.trim();
  if (d.courier.trim() || cod) out.push({ k: 'pair', left: d.courier.trim(), right: cod, size: 18 * k });
  if (code) { rule(); out.push({ k: 'code', code, h: h * (code.kind === 'qr' ? 0.26 : 0.14) }); }
  if (d.name.trim() || d.phone.trim() || d.address.trim()) {
    rule();
    text(t.to, 10 * k, { oneLine: true });
    text(d.name, 20 * k, { style: 'bold' });
    text(d.phone, 15 * k, { oneLine: true, style: 'bold' });
    text(d.address, 15 * k);
  }
  const s = job.sender;
  if (s.name.trim() || s.phone.trim() || s.address.trim()) {
    rule();
    text(t.from, 10 * k, { oneLine: true });
    text([s.name, s.phone].map(x => x.trim()).filter(Boolean).join(' · '), 12 * k, { style: 'bold' });
    text(s.address, 11 * k);
  }
  if (d.note.trim()) { rule(); text(`${t.note}: ${d.note.trim()}`, 12 * k); }
  return out;
}

/** Shorten to one line of `width`, ending in "…". */
function ellipsis(text: string, width: number, m: (s: string) => number): string {
  const chars = [...text];
  while (chars.length && m(`${chars.join('')}…`) > width) chars.pop();
  return chars.length ? `${chars.join('').trimEnd()}…` : '';
}

/** Lay one label out in a w×h mm box: shrink the text until it fits, and only cut it at the smallest size. */
export function layoutLabel(job: Pick<LabelJob, 'type' | 'sender' | 'lang' | 'codeType'>, d: LabelData, w: number, h: number, measure: Measure): LabelLayout {
  const wantsCode = job.codeType !== 'none' && d.code.trim() !== '';
  const code = wantsCode ? encodeCode(job.codeType, d.code) : null;
  const pad = Math.min(4, Math.max(1, Math.min(w, h) * 0.05));
  const iw = w - 2 * pad, ih = h - 2 * pad;
  const blocks = blocksFor(job, d, code, w, h);
  let truncated = false, smallCode = false;

  type Placed = { h: number; draw: (y: number) => KOp[]; lines?: string[]; block: Block; size: number };
  const one = (text: string, size: number, style: FontStyle, width: number) => {
    const tw = measure(text, size, style);
    if (tw <= width) return { text, size, cut: false };
    const fit = Math.max(MIN_PT, (size * width) / tw * 0.999);
    if (measure(text, fit, style) <= width) return { text, size: fit, cut: false };
    return { text: ellipsis(text, width, s => measure(s, fit, style)), size: fit, cut: true };
  };

  const place = (scale: number): { placed: Placed[]; cut: boolean } => {
    let cut = false;
    const placed = blocks.map((b): Placed => {
      if (b.k === 'rule') return { block: b, size: 0, h: 2 * Math.max(0.5, scale), draw: y => [{ kind: 'line', x1: pad, x2: w - pad, y1: y + Math.max(0.5, scale), y2: y + Math.max(0.5, scale), lineWidth: 0.25 }] };
      if (b.k === 'gap') return { block: b, size: 0, h: b.h * scale, draw: () => [] };
      if (b.k === 'code') return placeCode(b, scale);
      const size = Math.max(MIN_PT, b.size * scale);
      if (b.k === 'pair') {
        const gap = 2, half = b.left && b.right ? (iw - gap) / 2 : iw;
        const l = one(b.left, size, 'bold', half), r = one(b.right, size, 'bold', half);
        cut ||= l.cut || r.cut;
        return { block: b, size, h: size * PT * LINE, draw: y => {
          const base = y + size * PT * ASCENT, ops: KOp[] = [];
          if (l.text) ops.push({ kind: 'text', x: pad, y: base, text: l.text, size: l.size, style: 'bold', align: 'left' });
          if (r.text) ops.push({ kind: 'text', x: w - pad, y: base, text: r.text, size: r.size, style: 'bold', align: 'right' });
          return ops;
        } };
      }
      let lines: string[], used = size;
      if (b.oneLine) {
        const r = one(b.text.replace(/\s+/g, ' '), size, b.style, iw);
        cut ||= r.cut; used = r.size; lines = [r.text];
      } else lines = wrapText(b.text.replace(/[\t\r]+/g, ' '), iw, s => measure(s, size, b.style)).filter(Boolean);
      return textBlock(b, lines, used);
    });
    return { placed, cut };
  };

  const textBlock = (b: Extract<Block, { k: 'text' }>, lines: string[], size: number): Placed => {
    const lh = size * PT * LINE, x = b.align === 'center' ? w / 2 : pad;
    return { block: b, size, lines, h: lines.length * lh, draw: y => lines.flatMap((text, i): KOp[] => {
      const base = y + i * lh + size * PT * ASCENT;
      const ops: KOp[] = [{ kind: 'text', x, y: base, text, size, style: b.style, align: b.align }];
      if (b.strike) {
        const tw = measure(text, size, b.style), left = b.align === 'center' ? x - tw / 2 : x, mid = base - size * PT * 0.3;
        ops.push({ kind: 'line', x1: left, x2: left + tw, y1: mid, y2: mid, lineWidth: Math.max(0.25, size * PT * 0.07) });
      }
      return ops;
    }) };
  };

  const placeCode = (b: Extract<Block, { k: 'code' }>, scale: number): Placed => {
    const height = Math.max(Math.min(b.h, 5), b.h * Math.min(1, scale));
    const cap = one(b.code.text, Math.max(MIN_PT, Math.min(9, height * 0.8)), 'regular', iw);
    const capH = cap.size * PT * LINE;
    const c = b.code;
    if (c.kind === 'qr') {
      const module = Math.min(height / (c.size + 2 * QUIET_QR), iw / (c.size + 2 * QUIET_QR));
      const side = module * c.size, x = (w - side) / 2;
      return { block: b, size: 0, h: module * (c.size + 2 * QUIET_QR) + capH, draw: y => {
        smallCode = module < MIN_QR;
        const top = y + QUIET_QR * module;
        return [
          ...c.runs.map((r): KOp => ({ kind: 'rect', x: x + r.x * module, y: top + r.y * module, w: r.n * module, h: module, fill: INK })),
          { kind: 'text', x: w / 2, y: top + side + QUIET_QR * module + cap.size * PT * ASCENT, text: cap.text, size: cap.size, style: 'regular', align: 'center' },
        ];
      } };
    }
    const module = Math.min(0.5, iw / (c.bars.length + 2 * QUIET_BARS)), x = (w - module * c.bars.length) / 2;
    return { block: b, size: 0, h: height + capH + 0.5, draw: y => {
      smallCode = module < MIN_BAR;
      const ops: KOp[] = [...c.bars.matchAll(/1+/g)].map(r => ({ kind: 'rect', x: x + r.index * module, y, w: r[0].length * module, h: height, fill: INK }));
      ops.push({ kind: 'text', x: w / 2, y: y + height + 0.5 + cap.size * PT * ASCENT, text: cap.text, size: cap.size, style: 'regular', align: 'center' });
      return ops;
    } };
  };

  const total = (p: Placed[]) => p.reduce((s, x) => s + x.h, 0);
  let result = place(1);
  for (let scale = { shipping: 1.25, price: 1.5, name: 2 }[job.type]; scale > 0.1; scale *= 0.93) {
    result = place(scale);
    if (total(result.placed) <= ih) break;
  }
  const placed = result.placed;
  truncated = result.cut;
  // Still too tall at the smallest size: drop lines from the longest text, then whole blocks from the end.
  while (placed.length && total(placed) > ih + 1e-9) {
    truncated = true;
    let i = -1;
    placed.forEach((p, j) => { if ((p.lines?.length ?? 0) > Math.max(1, placed[i]?.lines?.length ?? 1)) i = j; });
    if (i < 0) { placed.pop(); continue; }
    const p = placed[i], b = p.block as Extract<Block, { k: 'text' }>;
    const lines = p.lines!.slice(0, -1);
    lines[lines.length - 1] = ellipsis(lines[lines.length - 1].replace(/…$/, ''), iw, s => measure(s, p.size, b.style));
    placed[i] = textBlock(b, lines, p.size);
  }
  while (placed.at(-1)?.block.k === 'rule') placed.pop();

  let y = pad + (job.type === 'shipping' ? 0 : Math.max(0, (ih - total(placed)) / 2));
  const ops: KOp[] = [];
  for (const p of placed) { ops.push(...p.draw(y)); y += p.h; }
  return { ops, truncated, codeError: wantsCode && !code, smallCode };
}

// ---------------------------------------------------------------- pages

export interface LabelPage { w: number; h: number; items: { x: number; y: number; w: number; h: number; label: number; layout: LabelLayout }[]; cutLines: boolean }

/** Lay out every label (blank ones are skipped, copies repeated). Empty when the sheet settings are impossible. */
export function buildPages(job: LabelJob, measure: Measure): LabelPage[] {
  const sheet: Sheet | null = job.page.kind === 'sheet' ? sheetLayout(job.page.grid) : { w: job.page.w, h: job.page.h, slots: [{ x: 0, y: 0 }] };
  if (!sheet || !(sheet.w > 0 && sheet.h > 0)) return [];
  const page = job.page.kind === 'sheet' ? A4 : { w: sheet.w, h: sheet.h };
  const queue: { label: number; layout: LabelLayout }[] = [];
  job.labels.forEach((d, label) => {
    if (isBlank(d)) return;
    const layout = layoutLabel(job, d, sheet.w, sheet.h, measure);
    for (let i = 0; i < Math.min(MAX_COPIES, Math.max(1, Math.floor(d.copies) || 1)); i++) queue.push({ label, layout });
  });
  return paginate(queue.length, sheet.slots.length, job.page.kind === 'sheet' ? job.start : 1).map(p => ({
    ...page, cutLines: job.cutLines && job.page.kind === 'sheet',
    items: p.map(({ item, slot }) => ({ ...sheet.slots[slot], w: sheet.w, h: sheet.h, ...queue[item] })),
  }));
}

const CUT = { stroke: '#999999', lineWidth: 0.15 };

export async function labelsPdf(pages: LabelPage[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await embedHelvetica(doc);
  for (const p of pages) {
    const page = doc.addPage([mmToPt(p.w), mmToPt(p.h)]);
    for (const it of p.items) {
      if (p.cutLines) drawOpsOnPdf(page, [{ kind: 'rect', x: 0, y: 0, w: it.w, h: it.h, ...CUT }], fonts, new Map(), it.x, it.y);
      drawOpsOnPdf(page, it.layout.ops, fonts, new Map(), it.x, it.y);
    }
  }
  return doc.save();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number) => String(Math.round(v * 1000) / 1000);

function opSvg(o: KOp): string {
  if (o.kind === 'text') {
    const anchor = { left: 'start', center: 'middle', right: 'end' }[o.align];
    return `<text x="${n(o.x)}" y="${n(o.y)}" font-size="${n(o.size * PT)}" text-anchor="${anchor}"${o.style.startsWith('bold') ? ' font-weight="bold"' : ''}>${esc(o.text)}</text>`;
  }
  if (o.kind === 'line') return `<line x1="${n(o.x1)}" y1="${n(o.y1)}" x2="${n(o.x2)}" y2="${n(o.y2)}" stroke="${INK}" stroke-width="${o.lineWidth ?? 0.3}"/>`;
  if (o.kind === 'rect') return `<rect x="${n(o.x)}" y="${n(o.y)}" width="${n(o.w)}" height="${n(o.h)}" fill="${o.fill ?? 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.lineWidth ?? 0.3}"` : ''}/>`;
  return '';
}

/** One page as a self-contained SVG at its real size in millimetres. Typed text is escaped. */
export function pageSvg(p: LabelPage): string {
  const body = p.items.map(it => `<g transform="translate(${n(it.x)} ${n(it.y)})">${p.cutLines ? opSvg({ kind: 'rect', x: 0, y: 0, w: it.w, h: it.h, ...CUT }) : ''}${it.layout.ops.map(opSvg).join('')}</g>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(p.w)}mm" height="${n(p.h)}mm" viewBox="0 0 ${n(p.w)} ${n(p.h)}" font-family="Helvetica, Arial, sans-serif" fill="${INK}"><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
}

/** How many typed characters the PDF font can't draw (they become "?" in the PDF, but print fine from the browser). */
export function countUnprintable(job: Pick<LabelJob, 'type' | 'labels' | 'sender'>): number {
  const own = job.labels.flatMap(l => FIELDS[job.type].filter(f => f !== 'copies' && f !== 'code').map(f => String(l[f])));
  const all = job.type === 'shipping' ? [...own, ...Object.values(job.sender)] : own;
  return all.reduce((s, t) => s + toWinAnsi(t).replaced, 0);
}

// ---------------------------------------------------------------- pasted tables

/** Read cells copied from a spreadsheet (tabs) or CSV text with commas, semicolons or pipes. */
export function parseTable(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/).find(l => l.trim()) ?? '';
  const count = (d: string) => first.split(d).length - 1;
  const delimiter = ['\t', ';', ',', '|'].reduce((best, d) => (count(d) > count(best) ? d : best), '\t');
  const quoted = new RegExp(`(^|[\\n\\r${delimiter === '|' ? '\\|' : delimiter}])"`).test(src);
  const rows = quoted ? parseCsv(src, delimiter) : src.split(/\r\n|\r|\n/).map(l => l.split(delimiter));
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
}

const PATTERNS: Record<Field, RegExp> = {
  oldPrice: /old price|was|coret|harga (lama|normal|awal|asli)|sebelum/,
  price: /price|harga/,
  cod: /\bcod\b/,
  copies: /cop(y|ies)|qty|quantity|jumlah|rangkap|salinan/,
  phone: /phone|\bhp\b|telp|telepon|telephone|mobile|whatsapp|\bwa\b/,
  address: /address|alamat/,
  courier: /courier|kurir|ekspedisi|shipping|jasa kirim/,
  code: /barcode|\bresi\b|tracking|\bawb\b|\bsku\b|\bqr\b|\bcode\b|\bkode\b(?! pos)/,
  note: /note|catatan|keterangan|\bisi\b|contents/,
  name: /name|nama|penerima|recipient|product|produk|barang|item/,
};

export type Mapping = Partial<Record<Field, number>>;

/** Match column titles to fields, in English or Indonesian. */
export function guessMapping(headers: string[], type: LabelType): Mapping {
  const map: Mapping = {}, taken = new Set<number>();
  for (const f of Object.keys(PATTERNS) as Field[]) {
    if (!FIELDS[type].includes(f)) continue;
    const i = headers.findIndex((h, j) => !taken.has(j) && PATTERNS[f].test(h.toLowerCase()));
    if (i >= 0) { map[f] = i; taken.add(i); }
  }
  return map;
}

export function tableToLabels(rows: string[][], map: Mapping, hasHeader: boolean): LabelData[] {
  return (hasHeader ? rows.slice(1) : rows).map(r => {
    const l = emptyLabel();
    for (const [f, i] of Object.entries(map) as [Field, number][]) {
      const v = (r[i] ?? '').slice(0, 1000);
      if (f === 'copies') l.copies = Math.min(MAX_COPIES, Math.max(1, Math.floor(Number(v)) || 1));
      else l[f] = v;
    }
    return l;
  }).filter(l => !isBlank(l)).slice(0, MAX_LABELS);
}
