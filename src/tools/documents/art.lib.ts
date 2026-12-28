/**
 * Drawing kit for decorated pages (certificates, invitations): coloured text in
 * the standard PDF fonts, vector paths and images, in millimetres with y down.
 * One list of ops makes the SVG preview, the PNG and a PDF with selectable text.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage } from 'pdf-lib';
import { toWinAnsi } from '@/tools/pdf/xlsx-pdf.lib';
import { dataUrlToBytes, mmToPt, wrapText } from './doc-common.lib';

export type ArtFont = 'serif' | 'serifBold' | 'serifItalic' | 'serifBoldItalic' | 'sans' | 'sansBold' | 'sansItalic';
export interface ArtText { kind: 'text'; x: number; y: number; text: string; size: number; font: ArtFont; color: string; align: 'left' | 'center' | 'right' }
export interface ArtPath { kind: 'path'; d: string; fill?: string; stroke?: string; lineWidth?: number; opacity?: number }
export interface ArtImage { kind: 'image'; x: number; y: number; w: number; h: number; src: string }
export type ArtOp = ArtText | ArtPath | ArtImage;
export interface ArtPage { w: number; h: number; ops: ArtOp[] }
/** Width in mm of `text` at `size` points. */
export type ArtMeasure = (text: string, size: number, font: ArtFont) => number;

/** Millimetres per point. */
export const PT_MM = 25.4 / 72;

const STANDARD: Record<ArtFont, StandardFonts> = {
  serif: StandardFonts.TimesRoman, serifBold: StandardFonts.TimesRomanBold, serifItalic: StandardFonts.TimesRomanItalic, serifBoldItalic: StandardFonts.TimesRomanBoldItalic,
  sans: StandardFonts.Helvetica, sansBold: StandardFonts.HelveticaBold, sansItalic: StandardFonts.HelveticaOblique,
};
const embedAll = async (doc: PDFDocument) => Object.fromEntries(await Promise.all(
  (Object.keys(STANDARD) as ArtFont[]).map(async f => [f, await doc.embedFont(STANDARD[f])] as const),
)) as Record<ArtFont, PDFFont>;

const drawable = (s: string) => toWinAnsi(s).replaced === 0;
const face = (f: ArtFont) => (f.startsWith('serif') ? '"Times New Roman", "Liberation Serif", Times, serif' : 'Helvetica, Arial, "Liberation Sans", sans-serif');
const isBold = (f: ArtFont) => f.includes('Bold');
const isItalic = (f: ArtFont) => f.endsWith('Italic');
const cssFont = (f: ArtFont, px: number) => `${isItalic(f) ? 'italic ' : ''}${isBold(f) ? 'bold ' : ''}${px}px ${face(f)}`;

let canvas: HTMLCanvasElement | null = null;
function browserWidth(text: string, size: number, font: ArtFont): number | null {
  if (typeof document === 'undefined') return null;
  try {
    const ctx = (canvas ??= document.createElement('canvas')).getContext('2d');
    if (!ctx) return null;
    ctx.font = cssFont(font, 100);
    return (ctx.measureText(text).width / 100) * size * PT_MM;
  } catch { return null; }
}

let measuring: Promise<ArtMeasure> | null = null;
/** Text widths from the PDF fonts themselves; other scripts are measured by the browser. */
export const loadMeasure = (): Promise<ArtMeasure> => (measuring ??= (async () => {
  const fonts = await embedAll(await PDFDocument.create());
  return (text: string, size: number, font: ArtFont) => (drawable(text)
    ? fonts[font].widthOfTextAtSize(toWinAnsi(text).text, size) * PT_MM
    : browserWidth(text, size, font) ?? [...text].length * size * PT_MM * 0.6);
})());

/** Largest size (points) at which one line fits `width` mm, between `min` and `max`. */
export function fitSize(text: string, width: number, max: number, min: number, font: ArtFont, m: ArtMeasure): number {
  const w = m(text, max, font);
  return w <= width ? max : Math.max(min, ((max * width) / w) * 0.999);
}

/** Wrap a text, shrinking it until it fits a box. `cut` when it had to lose lines at the smallest size. */
export function fitBlock(text: string, width: number, height: number, max: number, min: number, font: ArtFont, m: ArtMeasure, lead = 1.35) {
  for (let size = max; ; size = Math.max(min, size * 0.94)) {
    const lines = wrapText(text.trim(), width, s => m(s, size, font)), lh = size * PT_MM * lead;
    if (lines.length * lh <= height) return { size, lines, lineHeight: lh, height: lines.length * lh, cut: false };
    if (size <= min) {
      const n = Math.max(1, Math.floor(height / lh));
      return { size, lines: lines.slice(0, n), lineHeight: lh, height: n * lh, cut: true };
    }
  }
}

// ---------------------------------------------------------------- shapes

const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const polyPath = (pts: [number, number][], close = true) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${r3(x)} ${r3(y)}`).join('') + (close ? 'Z' : '');
export const rectPath = (x: number, y: number, w: number, h: number) => polyPath([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
export const linePath = (x1: number, y1: number, x2: number, y2: number) => polyPath([[x1, y1], [x2, y2]], false);
/** A circle as four cubic curves (kappa), so every backend draws it the same way. */
export const circlePath = (cx: number, cy: number, r: number, ry = r) => {
  const k = 0.5522847, a = r * k, b = ry * k, n = (...v: number[]) => v.map(r3).join(' ');
  return `M${n(cx + r, cy)}C${n(cx + r, cy + b, cx + a, cy + ry, cx, cy + ry)}C${n(cx - a, cy + ry, cx - r, cy + b, cx - r, cy)}C${n(cx - r, cy - b, cx - a, cy - ry, cx, cy - ry)}C${n(cx + a, cy - ry, cx + r, cy - b, cx + r, cy)}Z`;
};
export const starPath = (cx: number, cy: number, r: number, inner: number, points: number, turn = -Math.PI / 2) => polyPath(
  Array.from({ length: points * 2 }, (_, i): [number, number] => { const a = turn + (i * Math.PI) / points, q = i % 2 ? inner : r; return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; }));
/** A leaf (two curves) from (x, y) in direction `a` (radians). */
export const leafPath = (x: number, y: number, len: number, wide: number, a: number) => {
  const at = (l: number, s: number) => `${r3(x + l * Math.cos(a) - s * Math.sin(a))} ${r3(y + l * Math.sin(a) + s * Math.cos(a))}`;
  return `M${at(0, 0)}C${at(len * 0.3, wide)} ${at(len * 0.75, wide * 0.8)} ${at(len, 0)}C${at(len * 0.75, -wide * 0.8)} ${at(len * 0.3, -wide)} ${at(0, 0)}Z`;
};

/** Mix two "#rrggbb" colours; t = 0 gives a, 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) || 0;
  return `#${[0, 1, 2].map(i => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}
export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// ---------------------------------------------------------------- output

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The page as a self-contained SVG. Text is squeezed or stretched to the measured width, so a missing font can't break the layout. */
export function artSvg(p: ArtPage, m: ArtMeasure): string {
  const body = p.ops.map(o => {
    if (o.kind === 'image') return `<image x="${r3(o.x)}" y="${r3(o.y)}" width="${r3(o.w)}" height="${r3(o.h)}" href="${esc(o.src)}"/>`;
    if (o.kind === 'path') return `<path d="${o.d}" fill="${o.fill ?? 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${o.lineWidth ?? 0.3}"` : ''}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}/>`;
    if (!o.text.trim()) return '';
    const w = m(o.text, o.size, o.font), anchor = { left: 'start', center: 'middle', right: 'end' }[o.align];
    return `<text x="${r3(o.x)}" y="${r3(o.y)}" font-size="${r3(o.size * PT_MM)}" font-family="${esc(face(o.font))}" fill="${o.color}" text-anchor="${anchor}"${isBold(o.font) ? ' font-weight="bold"' : ''}${isItalic(o.font) ? ' font-style="italic"' : ''}${drawable(o.text) && w > 0 ? ` textLength="${r3(w)}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(o.text)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r3(p.w)} ${r3(p.h)}" width="100%"><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
}

/** Texts that the PDF has to carry as pictures (emoji, Arabic, Chinese…). */
export const countImageText = (pages: ArtPage[]) => pages.reduce((n, p) => n + p.ops.filter(o => o.kind === 'text' && !drawable(o.text)).length, 0);

/** Draw one text to a PNG with the browser's fonts; null where there is no canvas. */
function rasterText(o: ArtText): { src: string; x: number; y: number; w: number; h: number } | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  if (!ctx) return null;
  const px = 160, k = (o.size * PT_MM) / px;
  ctx.font = cssFont(o.font, px);
  const tw = ctx.measureText(o.text).width;
  if (!(tw > 0)) return null;
  c.width = Math.min(8000, Math.ceil(tw + px)); c.height = px * 2;
  ctx.font = cssFont(o.font, px);
  ctx.fillStyle = o.color;
  ctx.fillText(o.text, px / 2, px * 1.4);
  const w = c.width * k, tx = o.align === 'left' ? 0 : o.align === 'center' ? tw / 2 : tw;
  return { src: c.toDataURL('image/png'), x: o.x - (tx + px / 2) * k, y: o.y - px * 1.4 * k, w, h: c.height * k };
}

const colour = (h: string) => rgb(...([1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) || 0) / 255) as [number, number, number]));

export async function artPdf(pages: ArtPage[], title = ''): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (title) doc.setTitle(title);
  doc.setProducer('GoodWebTools');
  const fonts = await embedAll(doc);
  const images = new Map<string, PDFImage | null>();
  const image = async (src: string) => {
    if (!images.has(src)) {
      let img: PDFImage | null = null;
      try { const b = dataUrlToBytes(src); img = src.startsWith('data:image/jpeg') ? await doc.embedJpg(b) : await doc.embedPng(b); } catch { /* unreadable picture */ }
      images.set(src, img);
    }
    return images.get(src)!;
  };
  for (const p of pages) {
    const page = doc.addPage([mmToPt(p.w), mmToPt(p.h)]), H = mmToPt(p.h);
    const put = async (o: { src: string; x: number; y: number; w: number; h: number }) => {
      const img = await image(o.src);
      if (!img) return;
      const k = Math.min(mmToPt(o.w) / img.width, mmToPt(o.h) / img.height), w = img.width * k, h = img.height * k;
      page.drawImage(img, { x: mmToPt(o.x) + (mmToPt(o.w) - w) / 2, y: H - mmToPt(o.y + o.h) + (mmToPt(o.h) - h) / 2, width: w, height: h });
    };
    for (const o of p.ops) {
      if (o.kind === 'image') await put(o);
      else if (o.kind === 'path') {
        page.drawSvgPath(o.d, {
          x: 0, y: H, scale: mmToPt(1), color: o.fill ? colour(o.fill) : undefined,
          borderColor: o.stroke ? colour(o.stroke) : undefined, borderWidth: o.stroke ? o.lineWidth ?? 0.3 : 0,
          opacity: o.opacity, borderOpacity: o.opacity,
        });
      } else if (o.text.trim()) {
        const pic = drawable(o.text) ? null : rasterText(o);
        if (pic) { await put(pic); continue; }
        const t = toWinAnsi(o.text).text, w = fonts[o.font].widthOfTextAtSize(t, o.size);
        page.drawText(t, { x: mmToPt(o.x) - (o.align === 'left' ? 0 : o.align === 'center' ? w / 2 : w), y: H - mmToPt(o.y), size: o.size, font: fonts[o.font], color: colour(o.color) });
      }
    }
  }
  return doc.save();
}

/** Rasterise an SVG page to a PNG `width` pixels wide (browser only). */
export async function svgToPng(svg: string, ratio: number, width: number): Promise<Blob> {
  const height = Math.round(width * ratio);
  const sized = svg.replace(' width="100%">', ` width="${width}" height="${height}">`);
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    c.getContext('2d')!.drawImage(img, 0, 0, width, height);
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('png'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

/** Read a picture as a PNG data URL no larger than `max` pixels (keeps transparency and fits in a saved draft). */
export async function pictureDataUrl(file: Blob, max = 600): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight, 1)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round((img.naturalWidth || max) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || max) * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
