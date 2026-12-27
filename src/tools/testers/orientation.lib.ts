/** Compass and level from the motion sensors of a phone. Shared by the prayer times page (Qibla). */

export type OrientationReading = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };

/**
 * Degrees clockwise from magnetic north of the top of the screen, or null when
 * the reading is not tied to north. `screenAngle` is screen.orientation.angle.
 */
export function headingOf(e: OrientationReading, screenAngle = 0): number | null {
  const h = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && e.alpha !== null ? 360 - e.alpha : null;
  return h === null || !Number.isFinite(h) ? null : (((h + screenAngle) % 360) + 360) % 360;
}

/** Ask for the sensors. iOS wants this from a tap; elsewhere there is nothing to ask. */
export async function askOrientation(): Promise<'ok' | 'denied' | 'none'> {
  const D = (typeof DeviceOrientationEvent !== 'undefined' ? DeviceOrientationEvent : null) as (typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> }) | null;
  if (!D) return 'none';
  try { return !D.requestPermission || (await D.requestPermission()) === 'granted' ? 'ok' : 'denied'; } catch { return 'denied'; }
}

/** Android sends north-based readings in an event of their own. Returns a function that stops. */
export function watchOrientation(onReading: (e: OrientationReading) => void): () => void {
  const f = onReading as EventListener;
  window.addEventListener('deviceorientationabsolute', f);
  window.addEventListener('deviceorientation', f);
  return () => { window.removeEventListener('deviceorientationabsolute', f); window.removeEventListener('deviceorientation', f); };
}

const rad = Math.PI / 180;

/** Which way is up, seen from the device: x to its right side, y to its top, z out of the glass. */
export function upVector(beta: number, gamma: number): [number, number, number] {
  return [-Math.cos(beta * rad) * Math.sin(gamma * rad), Math.sin(beta * rad), Math.cos(beta * rad) * Math.cos(gamma * rad)];
}

export interface Level { mode: 'flat' | 'edge'; /** Degrees; the bubble moves to +x right, +y top. */ x: number; y: number; total: number }

/** Lying down it is a round level, standing on an edge a straight one. */
export function levelOf(beta: number, gamma: number): Level {
  const [x, y, z] = upVector(beta, gamma);
  const deg = (v: number) => Math.asin(Math.max(-1, Math.min(1, v))) / rad + 0; // + 0 turns -0 into 0
  if (Math.abs(z) > Math.SQRT1_2) return { mode: 'flat', x: deg(x), y: deg(y), total: Math.acos(Math.min(1, Math.abs(z))) / rad };
  const turn = Math.atan2(x, y) / rad;
  const off = turn - Math.round(turn / 90) * 90;
  return { mode: 'edge', x: off, y: 0, total: Math.abs(off) };
}

/** The angle equal to `to` that is nearest to `from`, so that a dial never spins the long way. */
export function turnTo(from: number, to: number): number {
  const d = ((((to - from) % 360) + 540) % 360) - 180;
  return from + d;
}

/** Move `part` of the way from one direction to another. */
export const smoothAngle = (from: number, to: number, part: number): number => (((from + (turnTo(from, to) - from) * part) % 360) + 360) % 360;

const POINTS = { en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], id: ['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL'] };
export const pointName = (deg: number, lang: 'en' | 'id'): string => POINTS[lang][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
