// Rotating and flipping: what the picture looks like is "mirrored first (or not),
// then turned clockwise". Every button works on what is on screen, so flipping a
// turned picture has to turn it the other way round as well.

export interface Turn {
  /** whole turns clockwise */
  turns: 0 | 90 | 180 | 270;
  /** extra degrees clockwise, -45…45 */
  tilt: number;
  mirror: boolean;
}
export const START: Turn = { turns: 0, tilt: 0, mirror: false };

const wrap = (deg: number) => ((deg % 360) + 360) % 360;
/** The same angle in -180 (excluded) … 180. */
export const normalize = (deg: number) => { const a = wrap(deg); return a > 180 ? a - 360 : a; };
export const totalAngle = (t: Turn) => wrap(t.turns + t.tilt);
export const isUntouched = (t: Turn) => totalAngle(t) === 0 && !t.mirror;

export function setAngle(t: Turn, deg: number): Turn {
  if (!Number.isFinite(deg)) return t;
  const turns = wrap(Math.round(normalize(deg) / 90) * 90) as Turn['turns'];
  return { ...t, turns, tilt: Math.round(normalize(deg - turns) * 100) / 100 + 0 };
}
export const turnBy = (t: Turn, quarter: 90 | -90 | 180): Turn => ({ ...t, turns: wrap(t.turns + quarter) as Turn['turns'] });
/** 'h' swaps left and right, 'v' swaps top and bottom, as seen on screen. */
export function flip(t: Turn, way: 'h' | 'v'): Turn {
  return { turns: wrap((way === 'v' ? 180 : 0) - t.turns) as Turn['turns'], tilt: -t.tilt + 0, mirror: !t.mirror };
}

/** The biggest upright rectangle inside a w×h picture turned by `deg`. */
export function innerSize(w: number, h: number, deg: number): { w: number; h: number } {
  if (deg % 90 === 0) return deg % 180 === 0 ? { w, h } : { w: h, h: w };
  const a = (deg * Math.PI) / 180, sin = Math.abs(Math.sin(a)), cos = Math.abs(Math.cos(a));
  const long = Math.max(w, h), short = Math.min(w, h);
  if (short <= 2 * sin * cos * long || Math.abs(sin - cos) < 1e-10) {
    // Two corners touch the long sides, the other two lie on the middle line.
    const x = short / 2;
    return w >= h ? { w: x / sin, h: x / cos } : { w: x / cos, h: x / sin };
  }
  const k = cos * cos - sin * sin;
  return { w: (w * cos - h * sin) / k, h: (h * cos - w * sin) / k };
}

export interface RotatePlan { width: number; height: number; /** canvas setTransform(a, b, c, d, e, f) */ matrix: [number, number, number, number, number, number] }

/** Size of the new picture and how to draw the old one into it. */
export function plan(w: number, h: number, t: Turn, cutCorners: boolean): RotatePlan {
  const deg = totalAngle(t), quarter = deg % 90 === 0;
  const rad = (deg * Math.PI) / 180;
  const cos = quarter ? [1, 0, -1, 0][deg / 90] : Math.cos(rad), sin = quarter ? [0, 1, 0, -1][deg / 90] : Math.sin(rad);
  let width: number, height: number;
  if (cutCorners) {
    const s = innerSize(w, h, deg);
    width = Math.max(1, Math.floor(s.w + 1e-6)); height = Math.max(1, Math.floor(s.h + 1e-6));
  } else {
    width = Math.ceil(w * Math.abs(cos) + h * Math.abs(sin) - 1e-6); height = Math.ceil(w * Math.abs(sin) + h * Math.abs(cos) - 1e-6);
  }
  const m = t.mirror ? -1 : 1, a = cos * m, b = sin * m, c = -sin, d = cos;
  return { width, height, matrix: [a, b, c, d, width / 2 - a * (w / 2) - c * (h / 2), height / 2 - b * (w / 2) - d * (h / 2)] };
}
