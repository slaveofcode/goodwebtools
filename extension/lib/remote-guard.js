// Checks for Remote tab (Screen Share) messages, kept pure so they can be tested.

const PAGE_ORIGINS = new Set(['https://goodwebtools.com', 'https://www.goodwebtools.com']);
const DEV_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * Only GoodWebTools itself may run a Remote tab session. Preview hosts such as
 * *.workers.dev can be registered by anyone, so they're never trusted; localhost
 * only in an unpacked build (development and tests).
 */
export function trustedPageOrigin(origin, unpacked) {
  if (typeof origin !== 'string') return false;
  if (PAGE_ORIGINS.has(origin)) return true;
  return !!unpacked && DEV_ORIGIN.test(origin);
}

const MAX_TEXT = 500;
const MAX_WHEEL = 2000;
const frac = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const str = (v, max, allowEmpty = false) => typeof v === 'string' && (allowEmpty || v.length > 0) && v.length <= max;

/** The same rules as the page's decodeInput, applied again in the worker. */
export function cleanInput(i) {
  if (!i || typeof i !== 'object') return null;
  switch (i.t) {
    case 'down':
    case 'up':
      return frac(i.x) && frac(i.y) && (i.b === 0 || i.b === 1 || i.b === 2) ? { t: i.t, x: i.x, y: i.y, b: i.b } : null;
    case 'move':
      return frac(i.x) && frac(i.y) ? { t: 'move', x: i.x, y: i.y } : null;
    case 'wheel':
      if (!frac(i.x) || !frac(i.y) || !num(i.dx) || !num(i.dy)) return null;
      return { t: 'wheel', x: i.x, y: i.y, dx: Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, i.dx)), dy: Math.max(-MAX_WHEEL, Math.min(MAX_WHEEL, i.dy)) };
    case 'key':
      if (!str(i.key, 32) || !str(i.code, 32, true)) return null;
      return { t: 'key', key: i.key, code: i.code, shift: i.shift === true, ctrl: i.ctrl === true, alt: i.alt === true, meta: i.meta === true };
    case 'text':
      return str(i.text, MAX_TEXT) ? { t: 'text', text: i.text } : null;
    default:
      return null;
  }
}

/** MouseEvent.buttons bit for MouseEvent.button (0 main, 1 middle, 2 secondary). */
export function buttonsFor(button) {
  return button === 1 ? 4 : button === 2 ? 2 : 1;
}
