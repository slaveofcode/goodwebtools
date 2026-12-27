// The sums behind "pictures to GIF". The encoding itself is in gif.lib.ts.

export type Shape = 'first' | '1:1' | '4:3' | '16:9' | '3:4' | '9:16';
export type Fit = 'contain' | 'cover' | 'stretch';

/** All frames are held in memory at once, four bytes a pixel, so this is about 240 MB. */
export const MAX_PIXELS = 60_000_000;

/** Size of the GIF, with `side` as the longest side. */
export function gifSize(shape: Shape, side: number, firstW: number, firstH: number, frames: number): { width: number; height: number; capped: boolean } {
  const [a, b] = shape === 'first' ? [firstW, firstH] : shape.split(':').map(Number);
  const k = side / Math.max(a, b);
  let w = a * k, h = b * k;
  const over = (w * h * Math.max(1, frames)) / MAX_PIXELS, capped = over > 1;
  if (capped) { w = Math.floor(w / Math.sqrt(over)); h = Math.floor(h / Math.sqrt(over)); }
  return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)), capped };
}

/** Where a picture goes in the frame. */
export function place(fit: Fit, iw: number, ih: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  if (fit === 'stretch') return { x: 0, y: 0, w, h };
  const k = fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  return { x: (w - iw * k) / 2, y: (h - ih * k) / 2, w: iw * k, h: ih * k };
}

/** Which picture is shown when; "there and back" plays the middle ones again in reverse. */
export function frameOrder(n: number, back: boolean): number[] {
  const there = Array.from({ length: n }, (_, i) => i);
  return back && n > 2 ? [...there, ...there.slice(1, -1).reverse()] : there;
}

/** GIF time is in 1/100 s; browsers slow down anything under 0.02 s. */
export function delayTicks(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(6000, Math.max(2, Math.round(seconds * 100))) : 50;
}
