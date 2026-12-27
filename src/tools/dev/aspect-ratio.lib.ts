/** Aspect ratios, resizing and screen density. Pure. */

export type Ratio = [w: number, h: number];
export interface Size { width: number; height: number }
const good = (...n: number[]) => n.every(x => Number.isFinite(x) && x > 0);

/** The smallest whole numbers with the same shape; decimals such as 2.35:1 work too. */
export function simplify(w: number, h: number): Ratio | null {
  if (!good(w, h) || w > 1e9 || h > 1e9) return null;
  const places = (n: number) => Math.min(4, (String(+n.toFixed(4)).split('.')[1] ?? '').length);
  const k = 10 ** Math.max(places(w), places(h));
  const a = Math.round(w * k), b = Math.round(h * k);
  if (!a || !b) return null;
  let x = a, y = b;
  while (y) [x, y] = [y, x % y];
  return [a / x, b / x];
}

export const COMMON: { name: string; ratio: Ratio }[] = [
  { name: '1:1', ratio: [1, 1] }, { name: '5:4', ratio: [5, 4] }, { name: '4:3', ratio: [4, 3] }, { name: '3:2', ratio: [3, 2] }, { name: '16:10', ratio: [16, 10] }, { name: '16:9', ratio: [16, 9] }, { name: '1.85:1', ratio: [1.85, 1] },
  // Screens sold as 21:9 are 64:27, 43:18 or 12:5.
  { name: '21:9', ratio: [64, 27] }, { name: '21:9', ratio: [43, 18] }, { name: '21:9', ratio: [12, 5] }, { name: '2.39:1', ratio: [2.39, 1] }, { name: '18:9', ratio: [18, 9] }, { name: '19.5:9', ratio: [19.5, 9] }, { name: '20:9', ratio: [20, 9] }, { name: '32:9', ratio: [32, 9] },
];

/** A standard ratio within 1.5 %, for either orientation. */
export function nearestCommon(value: number): { name: string; exact: boolean; off: number } | null {
  if (!good(value)) return null;
  const tall = value < 1, v = tall ? 1 / value : value;
  const best = COMMON.map(c => ({ c, off: Math.abs(v / (c.ratio[0] / c.ratio[1]) - 1) })).sort((a, b) => a.off - b.off)[0];
  if (best.off > 0.015) return null;
  return { name: tall ? best.c.name.split(':').reverse().join(':') : best.c.name, exact: best.off < 1e-6, off: best.off };
}

export function scaleTo([w, h]: Ratio, side: { width: number } | { height: number }): Size {
  return 'width' in side ? { width: side.width, height: (side.width * h) / w } : { width: (side.height * w) / h, height: side.height };
}

/** A picture of ratio `value` in a frame: whole with bars, or filling it with a crop. */
export function fitInto(value: number, width: number, height: number) {
  const wide = value > width / height;
  const round = (n: number) => Math.round(n * 100) / 100;
  const fit = wide ? { width, height: round(width / value) } : { width: round(height * value), height };
  const fill = wide ? { width: round(height * value), height } : { width, height: round(width / value) };
  return { fit, barX: round((width - fit.width) / 2), barY: round((height - fit.height) / 2), fill, lost: round((1 - (width * height) / (fill.width * fill.height)) * 100) };
}

/** Facts about a screen from its pixels and its diagonal in inches. */
export function screen(width: number, height: number, inches: number) {
  if (!good(width, height, inches)) return null;
  const ppi = Math.hypot(width, height) / inches;
  return {
    ppi,
    pitchMm: 25.4 / ppi,
    widthCm: (width / ppi) * 2.54,
    heightCm: (height / ppi) * 2.54,
    megapixels: (width * height) / 1e6,
    /** From here on, one pixel is one arc minute, about the limit of normal sight. */
    sharpCm: (2.54 / ppi) / Math.tan(Math.PI / 180 / 60),
  };
}

export function parseRatio(text: string): Ratio | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[:/x×]\s*(\d+(?:[.,]\d+)?))?\s*$/i.exec(text);
  if (!m) return null;
  const w = Number(m[1].replace(',', '.')), h = m[2] === undefined ? 1 : Number(m[2].replace(',', '.'));
  return good(w, h) ? [w, h] : null;
}
