// Add Text or Logo to Video: layers placed by how far along the free space they
// sit (0 = left/top, 1 = right/bottom), so nothing ever leaves the picture.
import { layoutText, paintLines, type Ctx2D, type OverlayFont, type TextLook, type TimeRange } from './video-overlay.lib';

interface Base {
  id: string;
  x: number; y: number;
  /** Text: letter height as % of the shorter side. Logo: width as % of the video's width. */
  size: number;
  /** 0–100. */
  opacity: number;
  start: number;
  /** null = until the video ends. */
  end: number | null;
}
export interface TextLayer extends Base, TextLook { kind: 'text'; text: string }
export interface ImageLayer extends Base { kind: 'image'; name?: string; image: { source: CanvasImageSource; w: number; h: number } }
export type Layer = TextLayer | ImageLayer;
export interface Box { x: number; y: number; w: number; h: number }

let nextId = 1;
export const newText = (text: string): TextLayer => ({
  id: `t${nextId++}`, kind: 'text', text, x: 0.5, y: 1, size: 7, opacity: 100, start: 0, end: null,
  font: 'sans' as OverlayFont, color: '#ffffff', outline: '#000000', outlineOn: true, box: false,
});
export const newImage = (image: ImageLayer['image'], name: string): ImageLayer => ({ id: `i${nextId++}`, kind: 'image', name, image, x: 1, y: 0, size: 18, opacity: 80, start: 0, end: null });

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
const marginOf = (w: number, h: number) => Math.min(w, h) * 0.03;
const pxOf = (l: TextLayer, w: number, h: number) => (Math.min(w, h) * l.size) / 100;

function sizeOf(ctx: Ctx2D, l: Layer, w: number, h: number): { w: number; h: number } {
  if (l.kind === 'image') {
    const lw = (w * l.size) / 100;
    return { w: lw, h: (lw * l.image.h) / Math.max(1, l.image.w) };
  }
  const px = pxOf(l, w, h);
  const t = layoutText(ctx, l.text, l.font, px, w * 0.94 - px * 0.6);
  return { w: t.width + (l.box ? px * 0.6 : 0), h: t.height + (l.box ? px * 0.3 : 0) };
}

/** Free space along one side, and where it starts. */
function track(space: number, size: number, margin: number): { from: number; free: number } {
  const m = Math.max(0, Math.min(margin, (space - size) / 2));
  return { from: size > space ? (space - size) / 2 : m, free: Math.max(0, space - size - 2 * m) };
}

/** Where a layer sits on a w×h picture. */
export function layerBox(ctx: Ctx2D, l: Layer, w: number, h: number): Box {
  const s = sizeOf(ctx, l, w, h), m = marginOf(w, h);
  const tx = track(w, s.w, m), ty = track(h, s.h, m);
  return { x: tx.from + clamp01(l.x) * tx.free, y: ty.from + clamp01(l.y) * ty.free, w: s.w, h: s.h };
}

/** The x/y of a layer whose box should start at `left`, `top`. */
export function moveTo(ctx: Ctx2D, l: Layer, left: number, top: number, w: number, h: number): { x: number; y: number } {
  const s = sizeOf(ctx, l, w, h), m = marginOf(w, h);
  const tx = track(w, s.w, m), ty = track(h, s.h, m);
  return { x: tx.free ? clamp01((left - tx.from) / tx.free) : l.x, y: ty.free ? clamp01((top - ty.from) / ty.free) : l.y };
}

const visible = (l: Layer, t: number) => t >= l.start && t < (l.end ?? Infinity);

function paintText(ctx: Ctx2D, l: TextLayer, b: Box, w: number, h: number): void {
  const px = pxOf(l, w, h);
  const t = layoutText(ctx, l.text, l.font, px, w * 0.94 - px * 0.6);
  paintLines(ctx, t, b.x + b.w / 2, b.y + (b.h - t.height) / 2, px, l);
}

let scratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
/** A cleared w×h canvas, reused between frames. */
function scratchCanvas(w: number, h: number) {
  if (!scratch) { const canvas = document.createElement('canvas'); scratch = { canvas, ctx: canvas.getContext('2d')! }; }
  const { canvas, ctx } = scratch;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } else ctx.clearRect(0, 0, w, h);
  return scratch;
}

/** Paint the layers on screen at `t`, the first one lowest. */
export function drawLayers(ctx: Ctx2D, layers: Layer[], w: number, h: number, t: number): void {
  for (const l of layers) {
    if (!visible(l, t)) continue;
    const b = layerBox(ctx, l, w, h);
    const alpha = Math.min(1, Math.max(0, l.opacity / 100));
    if (l.kind === 'image') {
      ctx.globalAlpha = alpha;
      ctx.drawImage(l.image.source, b.x, b.y, b.w, b.h);
    } else if (alpha < 1 && (l.outlineOn || l.box)) {
      // Fade letters, outline and box as one: painted straight on, the outline would show through the letters.
      const s = scratchCanvas(w, h);
      paintText(s.ctx, l, b, w, h);
      ctx.globalAlpha = alpha;
      ctx.drawImage(s.canvas, 0, 0);
    } else {
      ctx.globalAlpha = alpha;
      paintText(ctx, l, b, w, h);
    }
    ctx.globalAlpha = 1;
  }
}

/** The topmost layer under a point, with some slack for fingers. */
export function hitLayer(ctx: Ctx2D, layers: Layer[], x: number, y: number, w: number, h: number, t: number): Layer | null {
  const slack = Math.min(w, h) * 0.02;
  for (const l of [...layers].reverse()) {
    if (!visible(l, t)) continue;
    const b = layerBox(ctx, l, w, h);
    if (x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack) return l;
  }
  return null;
}

export const layerRanges = (layers: Layer[]): TimeRange[] => layers.map(l => ({ start: l.start, end: l.end ?? Infinity }));

/** Load a logo (PNG, JPG, WebP, SVG…) at its own size. */
export function loadLogo(file: Blob): Promise<ImageLayer['image']> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // An SVG without a size draws at 300×150 in some browsers and 0×0 in others.
      const w = img.naturalWidth || 512, h = img.naturalHeight || 512;
      const c = document.createElement('canvas');
      const k = Math.min(1, 2048 / Math.max(w, h));
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve({ source: c, w: c.width, h: c.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad-image')); };
    img.src = url;
  });
}
