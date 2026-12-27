// Round crops: which part of the picture is kept, how big the result is, and drawing it.

export type Shape = 'circle' | 'square' | 'rounded' | 'oval';
/** zoom 1 = as much as fits; x and y say where in the room that is left, 0…1. */
export interface Place { zoom: number; x: number; y: number }
export const CENTER: Place = { zoom: 1, x: 0.5, y: 0.5 };
export const MAX_ZOOM = 5;
export interface Frame { x: number; y: number; w: number; h: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The part of a w×h picture that is kept. */
export function frameOf(w: number, h: number, shape: Shape, p: Place): Frame {
  const zoom = clamp(p.zoom, 1, MAX_ZOOM), side = Math.min(w, h), even = shape === 'circle' || shape === 'square';
  const fw = (even ? side : w) / zoom, fh = (even ? side : h) / zoom;
  return { x: (w - fw) * clamp(p.x, 0, 1), y: (h - fh) * clamp(p.y, 0, 1), w: fw, h: fh };
}

/** The place after dragging the picture by dx, dy (in picture pixels). */
export function moved(w: number, h: number, shape: Shape, p: Place, dx: number, dy: number): Place {
  const f = frameOf(w, h, shape, p), rx = w - f.w, ry = h - f.h;
  return { ...p, x: rx > 0.01 ? clamp((f.x - dx) / rx, 0, 1) : p.x, y: ry > 0.01 ? clamp((f.y - dy) / ry, 0, 1) : p.y };
}

export const radiusOf = (shape: Shape, w: number, h: number, percent: number) => (Math.min(w, h) / 2) * (shape === 'circle' ? 1 : clamp(percent, 0, 100) / 100);

/** `longest` = 0 keeps the picture's own pixels. */
export function outputSize(f: Frame, longest: number): { width: number; height: number } {
  const k = longest > 0 ? longest / Math.max(f.w, f.h) : 1;
  return { width: Math.max(1, Math.round(f.w * k)), height: Math.max(1, Math.round(f.h * k)) };
}

export interface RoundStyle { shape: Shape; radius: number; /** % of the shorter side */ border: number; borderColor: string; /** null = see-through */ background: string | null }

/** Fill the whole canvas with the round picture. */
export function drawRound(canvas: HTMLCanvasElement, source: CanvasImageSource, f: Frame, s: RoundStyle): void {
  const ctx = canvas.getContext('2d')!, w = canvas.width, h = canvas.height;
  const line = (Math.min(w, h) * s.border) / 100;
  const outline = (inset: number) => {
    ctx.beginPath();
    if (s.shape === 'oval' || s.shape === 'circle') ctx.ellipse(w / 2, h / 2, Math.max(0, w / 2 - inset), Math.max(0, h / 2 - inset), 0, 0, Math.PI * 2);
    else ctx.roundRect(inset, inset, Math.max(0, w - 2 * inset), Math.max(0, h - 2 * inset), Math.max(0, radiusOf(s.shape, w, h, s.radius) - inset));
  };
  ctx.clearRect(0, 0, w, h);
  if (s.background) { ctx.fillStyle = s.background; ctx.fillRect(0, 0, w, h); }
  ctx.save();
  outline(line / 2); // under the middle of the border, so no picture shows around it
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, f.x, f.y, f.w, f.h, 0, 0, w, h);
  ctx.restore();
  if (line > 0) { outline(line / 2); ctx.lineWidth = line; ctx.strokeStyle = s.borderColor; ctx.stroke(); }
}
