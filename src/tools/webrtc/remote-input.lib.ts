/**
 * Remote tab input: what a viewer with control sends over the data channel.
 * Points are fractions (0–1) of the shared tab's visible area, so they don't
 * depend on either side's screen size. The sharer's page validates every
 * message again before handing it to the extension.
 */

export const MAX_TEXT = 500;
const MAX_WHEEL = 2000;

export type RemoteInput =
  | { t: 'down' | 'up'; x: number; y: number; b: 0 | 1 | 2 }
  | { t: 'move'; x: number; y: number }
  | { t: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { t: 'key'; key: string; code: string; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean }
  | { t: 'text'; text: string };

export function encodeInput(input: RemoteInput): string {
  return JSON.stringify({ kind: 'input', input });
}

const frac = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clampWheel = (v: number) => Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, v));
const shortStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

/** The input in a data-channel frame, validated and normalised; null for anything else. */
export function decodeInput(raw: string): RemoteInput | null {
  let obj: unknown;
  try { obj = JSON.parse(raw); } catch { return null; }
  if (!obj || typeof obj !== 'object' || (obj as { kind?: unknown }).kind !== 'input') return null;
  const i = (obj as { input?: unknown }).input as Record<string, unknown> | undefined;
  if (!i || typeof i !== 'object') return null;
  switch (i.t) {
    case 'down':
    case 'up':
      if (!frac(i.x) || !frac(i.y) || (i.b !== 0 && i.b !== 1 && i.b !== 2)) return null;
      return { t: i.t, x: i.x, y: i.y, b: i.b };
    case 'move':
      return frac(i.x) && frac(i.y) ? { t: 'move', x: i.x, y: i.y } : null;
    case 'wheel':
      if (!frac(i.x) || !frac(i.y) || !num(i.dx) || !num(i.dy)) return null;
      return { t: 'wheel', x: i.x, y: i.y, dx: clampWheel(i.dx), dy: clampWheel(i.dy) };
    case 'key':
      if (!shortStr(i.key, 32) || typeof i.code !== 'string' || i.code.length > 32) return null;
      return { t: 'key', key: i.key, code: i.code, shift: i.shift === true, ctrl: i.ctrl === true, alt: i.alt === true, meta: i.meta === true };
    case 'text':
      return shortStr(i.text, MAX_TEXT) ? { t: 'text', text: i.text } : null;
    default:
      return null;
  }
}

/**
 * Where a pointer at (clientX, clientY) lands in the shared tab, as fractions,
 * for a video shown with object-fit: contain inside `box`. Null on the black bars
 * or before the video has a size.
 */
export function pointFromEvent(
  clientX: number, clientY: number,
  box: { left: number; top: number; width: number; height: number },
  videoWidth: number, videoHeight: number,
): { x: number; y: number } | null {
  if (!videoWidth || !videoHeight || !box.width || !box.height) return null;
  const scale = Math.min(box.width / videoWidth, box.height / videoHeight);
  const w = videoWidth * scale;
  const h = videoHeight * scale;
  const x = (clientX - box.left - (box.width - w) / 2) / w;
  const y = (clientY - box.top - (box.height - h) / 2) / h;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
}
