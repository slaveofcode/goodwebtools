/**
 * Renderer-agnostic drawing ops (in mm, y down, text y = baseline) shared by the
 * document generators, plus their PDF (pdf-lib, standard Times fonts so text is
 * selectable) and canvas backends.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { mmToPt, pdfText, dataUrlToBytes } from './doc-common.lib';

export type FontStyle = 'regular' | 'bold' | 'italic' | 'boldItalic';
export type KOp =
  | { kind: 'text'; x: number; y: number; text: string; size: number; style: FontStyle; align: 'left' | 'center' | 'right' }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; fill?: string; stroke?: string; lineWidth?: number; dash?: boolean }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; lineWidth?: number; dash?: boolean }
  | { kind: 'image'; x: number; y: number; w: number; h: number; src: string };

/** Width (mm) of `text` at `sizePt` in the given style. */
export type Measure = (text: string, sizePt: number, style: FontStyle) => number;

/** Millimetres per point. */
export const PT = 0.3528;
export const A4 = { w: 210, h: 297 };

export type PdfFonts = Record<FontStyle, PDFFont>;

export async function embedTimes(doc: PDFDocument): Promise<PdfFonts> {
  return {
    regular: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
    boldItalic: await doc.embedFont(StandardFonts.TimesRomanBoldItalic),
  };
}

export const pdfMeasure = (fonts: PdfFonts): Measure => (t, size, style) => fonts[style].widthOfTextAtSize(pdfText(t), size) * PT;

/** Embed every image the ops refer to (PNG or JPEG data URLs); unreadable ones are skipped. */
export async function embedOpImages(doc: PDFDocument, ops: KOp[]): Promise<Map<string, PDFImage>> {
  const images = new Map<string, PDFImage>();
  for (const o of ops) {
    if (o.kind !== 'image' || images.has(o.src)) continue;
    try {
      const bytes = dataUrlToBytes(o.src);
      images.set(o.src, o.src.startsWith('data:image/jpeg') ? await doc.embedJpg(bytes) : await doc.embedPng(bytes));
    } catch { /* skip */ }
  }
  return images;
}

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = rgb(0.07, 0.07, 0.07);

/** Draw ops on a PDF page with their origin at (ox, oy) mm from the page's top-left. */
export function drawOpsOnPdf(page: PDFPage, ops: KOp[], fonts: PdfFonts, images: Map<string, PDFImage>, ox = 0, oy = 0) {
  const H = page.getHeight();
  const X = (mm: number) => mmToPt(ox + mm);
  const Y = (mm: number) => H - mmToPt(oy + mm);
  for (const o of ops) {
    if (o.kind === 'text') {
      const t = pdfText(o.text);
      if (!t) continue;
      const w = fonts[o.style].widthOfTextAtSize(t, o.size);
      const x = o.align === 'left' ? X(o.x) : o.align === 'center' ? X(o.x) - w / 2 : X(o.x) - w;
      page.drawText(t, { x, y: Y(o.y), size: o.size, font: fonts[o.style], color: INK });
    } else if (o.kind === 'rect') {
      page.drawRectangle({
        x: X(o.x), y: Y(o.y + o.h), width: mmToPt(o.w), height: mmToPt(o.h),
        color: o.fill ? hex(o.fill) : undefined,
        borderColor: o.stroke ? hex(o.stroke) : undefined,
        borderWidth: o.stroke ? mmToPt(o.lineWidth ?? 0.3) : 0,
        borderDashArray: o.dash ? [3, 2] : undefined,
      });
    } else if (o.kind === 'line') {
      page.drawLine({ start: { x: X(o.x1), y: Y(o.y1) }, end: { x: X(o.x2), y: Y(o.y2) }, thickness: mmToPt(o.lineWidth ?? 0.3), color: INK, dashArray: o.dash ? [3, 2] : undefined });
    } else {
      const img = images.get(o.src);
      if (!img) continue;
      // Fit inside the box, keeping the aspect ratio.
      const k = Math.min(mmToPt(o.w) / img.width, mmToPt(o.h) / img.height);
      const w = img.width * k, h = img.height * k;
      page.drawImage(img, { x: X(o.x) + (mmToPt(o.w) - w) / 2, y: Y(o.y + o.h) + (mmToPt(o.h) - h) / 2, width: w, height: h });
    }
  }
}

const CANVAS_STYLE: Record<FontStyle, string> = { regular: '', bold: 'bold ', italic: 'italic ', boldItalic: 'italic bold ' };
export const canvasFont = (style: FontStyle, sizePx: number) => `${CANVAS_STYLE[style]}${sizePx}px "Times New Roman", Times, serif`;

/** Draw ops on a 2D canvas at `pxPerMm`, on a white `w`×`h` mm background. Images must be preloaded. */
export function drawOpsOnCanvas(ctx: CanvasRenderingContext2D, ops: KOp[], pxPerMm: number, images: Map<string, HTMLImageElement>, w: number, h: number) {
  const k = pxPerMm;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w * k, h * k);
  for (const o of ops) {
    if (o.kind === 'rect') {
      if (o.fill) { ctx.fillStyle = o.fill; ctx.fillRect(o.x * k, o.y * k, o.w * k, o.h * k); }
      if (o.stroke) {
        ctx.strokeStyle = o.stroke; ctx.lineWidth = (o.lineWidth ?? 0.3) * k;
        ctx.setLineDash(o.dash ? [1.2 * k, 0.8 * k] : []);
        ctx.strokeRect(o.x * k, o.y * k, o.w * k, o.h * k);
      }
    } else if (o.kind === 'line') {
      ctx.strokeStyle = '#111111'; ctx.lineWidth = (o.lineWidth ?? 0.3) * k;
      ctx.setLineDash(o.dash ? [1.2 * k, 0.8 * k] : []);
      ctx.beginPath(); ctx.moveTo(o.x1 * k, o.y1 * k); ctx.lineTo(o.x2 * k, o.y2 * k); ctx.stroke();
    } else if (o.kind === 'text') {
      ctx.fillStyle = '#111111';
      ctx.font = canvasFont(o.style, o.size * PT * k);
      ctx.textAlign = o.align;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(o.text, o.x * k, o.y * k);
    } else {
      const img = images.get(o.src);
      if (!img || !img.naturalWidth) continue;
      const s = Math.min((o.w * k) / img.naturalWidth, (o.h * k) / img.naturalHeight);
      const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
      ctx.drawImage(img, o.x * k + (o.w * k - iw) / 2, o.y * k + (o.h * k - ih) / 2, iw, ih);
    }
  }
  ctx.restore();
}

/** Canvas-based Measure (mm). */
export function canvasMeasure(ctx: CanvasRenderingContext2D): Measure {
  return (t, size, style) => {
    ctx.font = canvasFont(style, size * PT * 10);
    return ctx.measureText(t).width / 10;
  };
}
