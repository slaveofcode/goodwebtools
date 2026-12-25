// Edit PDF: items added on top of a page. Every item lives in "shown points":
// the page as the reader sees it, origin top-left, whatever the page's rotation
// or CropBox. applyEdits draws them with pdf-lib and leaves the page content as is.
import {
  BlendMode, LineCapStyle, LineJoinStyle, StandardFonts, rgb, setLineJoin,
  type PDFDocument, type PDFFont, type PDFImage,
} from 'pdf-lib';
import { drawInView, pageView } from './page-view.lib';

export type Point = [number, number];
export type FontFamily = 'helvetica' | 'times' | 'courier';

interface Base { id: number; page: number; x: number; y: number; w: number; h: number }
export interface TextItem extends Base { kind: 'text'; text: string; font: FontFamily; size: number; bold: boolean; italic: boolean; color: string }
export interface ImageItem extends Base { kind: 'image'; image: string }
export interface RectItem extends Base { kind: 'rect'; color: string; stroke: number; fill: boolean }
/** `pts` are fractions of the item's box, so moving and resizing never touches them. */
export interface PathItem extends Base { kind: 'line' | 'arrow' | 'draw'; pts: Point[]; color: string; stroke: number }
export interface MarkItem extends Base { kind: 'check' | 'cross'; color: string; stroke: number }
export interface HighlightItem extends Base { kind: 'highlight'; color: string }
export interface WhiteoutItem extends Base { kind: 'whiteout' }
export type EditItem = TextItem | ImageItem | RectItem | PathItem | MarkItem | HighlightItem | WhiteoutItem;
export type Handle = 'nw' | 'ne' | 'sw' | 'se' | 'p0' | 'p1';

export interface EditImage { bytes: Uint8Array; mime: string }

export const LINE_HEIGHT = 1.2;
/** Baseline of the first line, as a fraction of the font size below the top of the text box. */
export const BASELINE: Record<FontFamily, number> = { helvetica: 0.9465, times: 0.9375, courier: 0.8665 };
/** Screen fonts with the same letter widths as the PDF fonts. */
export const CSS_FONT: Record<FontFamily, string> = {
  helvetica: 'Arial, Helvetica, "Liberation Sans", sans-serif',
  times: '"Times New Roman", Times, "Liberation Serif", serif',
  courier: '"Courier New", Courier, "Liberation Mono", monospace',
};
export const HIGHLIGHT_OPACITY = 0.45;
const MIN_SIZE = 4;

const FONT_NAME: Record<FontFamily, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  helvetica: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  times: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  courier: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
export const standardFontOf = (t: Pick<TextItem, 'font' | 'bold' | 'italic'>) => FONT_NAME[t.font][(t.bold ? 1 : 0) + (t.italic ? 2 : 0)];

export const cssFontOf = (t: Pick<TextItem, 'font' | 'bold' | 'italic' | 'size'>) =>
  `${t.italic ? 'italic ' : ''}${t.bold ? 'bold ' : ''}${t.size}px ${CSS_FONT[t.font]}`;

// The characters WinAnsi has beyond Latin-1 — all the standard PDF fonts can draw.
const WIN_ANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
/** True when the built-in PDF fonts can draw all of `text`. */
export function canEncode(text: string): boolean {
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (ch === '\n' || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.includes(ch)) continue;
    return false;
  }
  return true;
}

export function textBoxSize(t: TextItem, measure: (line: string) => number): { w: number; h: number } {
  const lines = t.text.split('\n');
  return { w: Math.max(t.size / 2, ...lines.map(measure)), h: lines.length * t.size * LINE_HEIGHT };
}

export const boundsOf = ({ x, y, w, h }: EditItem) => ({ x, y, w, h });

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Move by dx/dy, always leaving a bit of the item on the page. */
export function moveItem<T extends EditItem>(item: T, dx: number, dy: number, pageW: number, pageH: number): T {
  const keep = 8;
  return { ...item, x: clamp(item.x + dx, keep - item.w, pageW - keep), y: clamp(item.y + dy, keep - item.h, pageH - keep) };
}

/** Box and box-relative points of a pointer stroke. */
export function strokeToItem(points: Point[]): { x: number; y: number; w: number; h: number; pts: Point[] } {
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = xs.reduce((a, b) => Math.min(a, b)), y = ys.reduce((a, b) => Math.min(a, b));
  const w = xs.reduce((a, b) => Math.max(a, b)) - x, h = ys.reduce((a, b) => Math.max(a, b)) - y;
  return { x, y, w, h, pts: points.map(([px, py]) => [w ? (px - x) / w : 0, h ? (py - y) / h : 0]) };
}

/** Page point of a corner, or of an end of a line. */
export function handleAt(item: EditItem, handle: Handle): Point {
  if ((handle === 'p0' || handle === 'p1') && 'pts' in item) {
    const pts = absolutePoints(item);
    return pts[handle === 'p0' ? 0 : pts.length - 1];
  }
  return [item.x + (handle.endsWith('w') ? 0 : item.w), item.y + (handle.startsWith('n') ? 0 : item.h)];
}

/** Drag a handle to page point (px, py). */
export function resizeItem(item: EditItem, handle: Handle, px: number, py: number): EditItem {
  if (handle === 'p0' || handle === 'p1') {
    if (!('pts' in item)) return item;
    const abs = absolutePoints(item);
    abs[handle === 'p0' ? 0 : abs.length - 1] = [px, py];
    return { ...item, ...strokeToItem(abs) };
  }
  const left = handle.endsWith('w'), top = handle.startsWith('n');
  const ax = left ? item.x + item.w : item.x, ay = top ? item.y + item.h : item.y; // the corner that stays
  let w = Math.max(MIN_SIZE, left ? ax - px : px - ax), h = Math.max(MIN_SIZE, top ? ay - py : py - ay);
  let extra = {};
  if (item.kind === 'image' || item.kind === 'text' || item.kind === 'check' || item.kind === 'cross') {
    let k = Math.max(w / item.w, h / item.h);
    if (item.kind === 'text') {
      k = clamp(k, 4 / item.size, 300 / item.size);
      extra = { size: item.size * k };
    }
    w = item.w * k; h = item.h * k;
  }
  return { ...item, ...extra, w, h, x: left ? ax - w : ax, y: top ? ay - h : ay };
}

/** Where a new picture goes: centred, at most half the page wide and high. */
export function fitBox(w: number, h: number, pageW: number, pageH: number) {
  const k = Math.min(1, pageW / 2 / w, pageH / 2 / h);
  return { x: (pageW - w * k) / 2, y: (pageH - h * k) / 2, w: w * k, h: h * k };
}

export function duplicateItem(item: EditItem, id: number): EditItem {
  return { ...item, id, x: item.x + 12, y: item.y + 12 };
}

function absolutePoints(item: PathItem): Point[] {
  return item.pts.map(([px, py]) => [item.x + px * item.w, item.y + py * item.h]);
}

const n = (v: number) => String(Math.round(v * 100) / 100);
const poly = (pts: Point[]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');

/** The item as an SVG path in page points (y down) — the preview and the PDF both draw this. */
export function itemPath(item: Exclude<EditItem, TextItem | ImageItem>): string {
  const { x, y, w, h } = item;
  switch (item.kind) {
    case 'check': return poly([[x + w * 0.08, y + h * 0.55], [x + w * 0.38, y + h * 0.88], [x + w * 0.92, y + h * 0.12]]);
    case 'cross': return poly([[x + w * 0.1, y + h * 0.1], [x + w * 0.9, y + h * 0.9]]) + poly([[x + w * 0.9, y + h * 0.1], [x + w * 0.1, y + h * 0.9]]);
    case 'line': return poly(absolutePoints(item));
    case 'draw': {
      const pts = absolutePoints(item);
      return poly(pts.length > 1 ? pts : [pts[0], pts[0]]);
    }
    case 'arrow': {
      const [a, b] = absolutePoints(item);
      const len = Math.max(8, item.stroke * 4), dir = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const wing = (t: number): Point => [b[0] - len * Math.cos(dir + t), b[1] - len * Math.sin(dir + t)];
      return poly([a, b]) + poly([wing(0.45), b, wing(-0.45)]);
    }
    default: return `${poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])}Z`;
  }
}

export interface History<T> { past: T[]; present: T; future: T[]; base: T | null }
export type HistoryAction<T> =
  | { type: 'set'; value: T } // one undoable step
  | { type: 'preview'; value: T } // part of a drag; ends with commit
  | { type: 'commit' } | { type: 'cancel' } | { type: 'undo' } | { type: 'redo' } | { type: 'reset'; value: T };

const LIMIT = 100;
export const createHistory = <T>(present: T): History<T> => ({ past: [], present, future: [], base: null });

export function historyReducer<T>(h: History<T>, a: HistoryAction<T>): History<T> {
  switch (a.type) {
    case 'reset': return createHistory(a.value);
    case 'set': return { past: [...h.past, h.base ?? h.present].slice(-LIMIT), present: a.value, future: [], base: null };
    case 'preview': return { ...h, present: a.value, base: h.base ?? h.present };
    case 'commit': return h.base === null ? h : { past: [...h.past, h.base].slice(-LIMIT), present: h.present, future: [], base: null };
    case 'cancel': return h.base === null ? h : { ...h, present: h.base, base: null };
    case 'undo': {
      if (h.base !== null) return historyReducer(historyReducer(h, { type: 'commit' }), a);
      if (!h.past.length) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], base: null };
    }
    case 'redo':
      if (!h.future.length) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), base: null };
  }
}

export function hexToRgb(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

/**
 * Draw the items onto their pages. `images` holds the pictures by key; text the
 * built-in fonts can't draw is looked up as `text:<item id>` (a picture of it).
 */
export async function applyEdits(doc: PDFDocument, items: EditItem[], images: Map<string, EditImage>): Promise<Uint8Array> {
  const fonts = new Map<string, PDFFont>();
  const pictures = new Map<string, PDFImage>();
  // Embed first: drawing itself has to stay synchronous inside drawInView.
  for (const item of items) {
    if (item.kind === 'text' && canEncode(item.text)) {
      const name = standardFontOf(item);
      if (!fonts.has(name)) fonts.set(name, await doc.embedFont(name));
    } else if (item.kind === 'text' || item.kind === 'image') {
      const key = item.kind === 'image' ? item.image : `text:${item.id}`;
      const img = images.get(key);
      if (img && !pictures.has(key)) pictures.set(key, img.mime === 'image/jpeg' ? await doc.embedJpg(img.bytes) : await doc.embedPng(img.bytes));
    }
  }
  doc.getPages().forEach((page, i) => {
    const mine = items.filter(it => it.page === i);
    if (!mine.length) return;
    const view = pageView(page);
    drawInView(page, view, () => {
      page.pushOperators(setLineJoin(LineJoinStyle.Round));
      for (const item of mine) {
        if (item.kind === 'text' && canEncode(item.text)) {
          const font = fonts.get(standardFontOf(item))!;
          item.text.split('\n').forEach((line, row) => {
            if (!line) return;
            page.drawText(line, {
              x: item.x, y: view.height - item.y - item.size * (BASELINE[item.font] + row * LINE_HEIGHT),
              size: item.size, font, color: hexToRgb(item.color),
            });
          });
        } else if (item.kind === 'text' || item.kind === 'image') {
          const img = pictures.get(item.kind === 'image' ? item.image : `text:${item.id}`);
          if (img) page.drawImage(img, { x: item.x, y: view.height - item.y - item.h, width: item.w, height: item.h });
        } else {
          const at = { x: 0, y: view.height };
          const d = itemPath(item);
          if (item.kind === 'whiteout') page.drawSvgPath(d, { ...at, color: rgb(1, 1, 1) });
          else if (item.kind === 'highlight') page.drawSvgPath(d, { ...at, color: hexToRgb(item.color), opacity: HIGHLIGHT_OPACITY, blendMode: BlendMode.Multiply });
          else {
            page.drawSvgPath(d, {
              ...at, borderColor: hexToRgb(item.color), borderWidth: item.stroke, borderLineCap: LineCapStyle.Round,
              ...(item.kind === 'rect' && item.fill ? { color: hexToRgb(item.color) } : {}),
            });
          }
        }
      }
    });
  });
  return doc.save({ updateFieldAppearances: false });
}
