/** Sizes on the screen for the ruler and the protractor. Pure. */

/** Things most people have at hand, in millimetres. */
export const REFERENCES = {
  /** ISO/IEC 7810 ID-1: bank card, KTP, SIM, many member cards. */
  card: { width: 85.6, height: 53.98, round: false },
  /** Bank Indonesia, issue of 2016. */
  rp1000: { width: 24.1, height: 24.1, round: true },
  rp500: { width: 27.2, height: 27.2, round: true },
  euro1: { width: 23.25, height: 23.25, round: true },
  quarter: { width: 24.26, height: 24.26, round: true },
} as const;
export type Reference = keyof typeof REFERENCES;

/** What browsers assume: 96 CSS pixels an inch. Rarely right on a real screen. */
export const ASSUMED = 96 / 25.4;
export const LIMITS = { min: 2, max: 40 };

/** CSS pixels per millimetre now. The saved value is in device pixels, so zooming does not spoil it. */
export const cssPerMm = (devicePerMm: number, ratio: number): number => devicePerMm / (ratio > 0 ? ratio : 1);

export function deviceFromDiagonal(width: number, height: number, inches: number, ratio: number): number | null {
  const v = (Math.hypot(width, height) * ratio) / (inches * 25.4);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export interface Tick { at: number; /** 0 short to 2 long */ size: number; label?: string }

export function ticks(length: number, perMm: number, unit: 'cm' | 'in'): Tick[] {
  const step = unit === 'cm' ? perMm : (perMm * 25.4) / 16;
  if (!(length >= 0) || !(step > 0)) return [];
  const n = Math.min(5000, Math.floor(length / step + 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => {
    const whole = unit === 'cm' ? 10 : 16;
    if (i % whole === 0) return { at: i * step, size: 2, label: String(i / whole) };
    const size = i % (whole / 2) === 0 ? 1 : unit === 'in' && i % 4 === 0 ? 0.6 : unit === 'in' && i % 2 === 0 ? 0.3 : 0;
    return { at: i * step, size };
  });
}

/** Inches to the nearest sixteenth, such as 1 1/2. */
export function inchText(mm: number): string {
  const n = Math.round((mm / 25.4) * 16), whole = Math.floor(n / 16);
  let a = n % 16, b = 16;
  if (!a) return String(whole);
  while (a % 2 === 0) { a /= 2; b /= 2; }
  return `${whole ? `${whole} ` : ''}${a}/${b}`;
}

/** Degrees at a centre, counted from the right and upwards; below the base line it stays at the nearer end. */
export function angleAt(cx: number, cy: number, x: number, y: number): number {
  if (y >= cy) return x >= cx ? 0 : 180;
  return (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
}
