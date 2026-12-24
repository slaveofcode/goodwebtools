/**
 * Twibbon: the photo sits behind a (partly transparent) frame. Pure geometry
 * for placing the photo, gesture math (drag, wheel, pinch), the original
 * sample frames (SVG made here) and a caption template. Canvas drawing at the end.
 */

export interface TwibbonState {
  /** Photo centre offset from the output centre, in output px. */
  x: number;
  y: number;
  /** 1 = the photo just covers the output. */
  zoom: number;
  /** Degrees, clockwise. */
  rotation: number;
  flip: boolean;
}
export const DEFAULT_STATE: TwibbonState = { x: 0, y: 0, zoom: 1, rotation: 0, flip: false };

export type Size = { w: number; h: number };
export type SizeMode = 'square' | 'frame';
export const SQUARE = 1080;
const MAX_SIDE = 2160;

/** 1080×1080, or the frame's own size (longest side capped at 2160). */
export function outputSize(mode: SizeMode, frame: Size | null): Size {
  if (mode === 'square' || !frame || !frame.w || !frame.h) return { w: SQUARE, h: SQUARE };
  const k = Math.min(1, MAX_SIDE / Math.max(frame.w, frame.h));
  return { w: Math.round(frame.w * k), h: Math.round(frame.h * k) };
}

export const coverScale = (pw: number, ph: number, ow: number, oh: number) => Math.max(ow / pw, oh / ph);

export const clampZoom = (z: number) => Math.min(8, Math.max(0.2, z));

export function normalizeAngle(deg: number): number {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a === -180 && deg > 0) a = 180;
  return a;
}

/** Where and how big to draw the photo on the output canvas. */
export function photoPlacement(s: TwibbonState, photo: Size, out: Size) {
  const k = coverScale(photo.w, photo.h, out.w, out.h) * s.zoom;
  return {
    cx: out.w / 2 + s.x,
    cy: out.h / 2 + s.y,
    drawW: photo.w * k,
    drawH: photo.h * k,
    radians: (s.rotation * Math.PI) / 180,
    flip: s.flip ? -1 : 1,
  };
}

/** Mouse wheel zoom: each 100 px of scroll changes the zoom by about 10%. */
export const wheelZoom = (zoom: number, deltaY: number) => clampZoom(zoom * Math.exp(-deltaY / 1000));

/** Move by an on-screen drag; the canvas is shown `shownW` px wide for `outW` output px. */
export function dragBy(s: TwibbonState, dx: number, dy: number, shownW: number, outW: number): TwibbonState {
  const k = shownW ? outW / shownW : 1;
  return { ...s, x: s.x + dx * k, y: s.y + dy * k };
}

type Pt = { x: number; y: number };
/** Two-finger gesture: zoom by the change in finger distance, rotate by the change in angle. */
export function pinch(base: TwibbonState, start: { a: Pt; b: Pt }, now: { a: Pt; b: Pt }): TwibbonState {
  const dist = (p: { a: Pt; b: Pt }) => Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) || 1;
  const ang = (p: { a: Pt; b: Pt }) => (Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x) * 180) / Math.PI;
  return {
    ...base,
    zoom: clampZoom(base.zoom * (dist(now) / dist(start))),
    rotation: normalizeAngle(base.rotation + ang(now) - ang(start)),
  };
}

/** Share of pixels (RGBA data) that are mostly transparent (alpha < 128). */
export function transparentRatio(rgba: Uint8ClampedArray): number {
  const n = rgba.length / 4;
  if (!n) return 0;
  let t = 0;
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 128) t++;
  return t / n;
}

// ---- Sample frames (original artwork, drawn here) ----------------------

export const SAMPLE_FRAMES: { id: string; name: { en: string; id: string } }[] = [
  { id: 'ring', name: { en: 'Circle', id: 'Lingkaran' } },
  { id: 'ribbon', name: { en: 'Bottom ribbon', id: 'Pita bawah' } },
  { id: 'merah-putih', name: { en: 'Red & white', id: 'Merah putih' } },
];

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const fontSize = (text: string, max: number, width: number) => Math.round(Math.min(max, (width / Math.max(1, text.length)) * 1.9));
const label = (text: string, y: number, max: number, width: number, fill: string) =>
  `<text x="540" y="${y}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${fontSize(text, max, width)}" fill="${fill}">${esc(text)}</text>`;

/** SVG markup (1080×1080) of a sample frame with `text` on its banner. */
export function sampleFrameSvg(id: string, text: string): string {
  const open = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="0 0 1080 1080">';
  if (id === 'ribbon') {
    return `${open}<defs><mask id="m"><rect width="1080" height="1080" fill="#fff"/><rect x="44" y="44" width="992" height="800" rx="44" fill="#000"/></mask></defs>`
      + '<rect width="1080" height="1080" fill="#0ea5e9" mask="url(#m)"/>'
      + '<rect x="0" y="864" width="1080" height="216" fill="#0369a1"/>'
      + '<circle cx="110" cy="110" r="18" fill="#fde047"/><circle cx="970" cy="120" r="12" fill="#fde047"/><circle cx="960" cy="780" r="16" fill="#f472b6"/><circle cx="120" cy="770" r="10" fill="#f472b6"/>'
      + `${label(text, 995, 78, 960, '#ffffff')}</svg>`;
  }
  if (id === 'merah-putih') {
    return `${open}<defs><mask id="m"><rect width="1080" height="1080" fill="#fff"/><rect x="70" y="70" width="940" height="790" rx="28" fill="#000"/></mask></defs>`
      + '<g mask="url(#m)"><rect width="1080" height="540" fill="#dc2626"/><rect y="540" width="1080" height="540" fill="#ffffff"/></g>'
      + '<rect x="70" y="70" width="940" height="790" rx="28" fill="none" stroke="#111111" stroke-width="6"/>'
      + '<rect x="140" y="890" width="800" height="130" rx="65" fill="#dc2626"/>'
      + `${label(text, 975, 64, 720, '#ffffff')}</svg>`;
  }
  // ring
  return `${open}<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#f97316"/></linearGradient>`
    + '<mask id="m"><rect width="1080" height="1080" fill="#fff"/><circle cx="540" cy="490" r="400" fill="#000"/></mask></defs>'
    + '<rect width="1080" height="1080" fill="url(#g)" mask="url(#m)"/>'
    + '<circle cx="540" cy="490" r="400" fill="none" stroke="#ffffff" stroke-width="16"/>'
    + '<rect x="150" y="900" width="780" height="130" rx="65" fill="#ffffff"/>'
    + `${label(text, 986, 64, 700, '#6d28d9')}</svg>`;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// ---- Caption ------------------------------------------------------------

const hashtag = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join('');

/** A caption the user can copy for the post. */
export function captionFor(lang: 'en' | 'id', event: string): string {
  const e = event.trim();
  const tag = e ? ` #${hashtag(e)}` : '';
  return lang === 'id'
    ? `Saya ikut memeriahkan ${e || 'acara ini'}! 🎉\n\nYuk, pasang twibbon-nya juga dan ajak teman-temanmu ikut serta.\n\n#Twibbon${tag}`
    : `I'm joining ${e || 'this event'}! 🎉\n\nAdd the frame to your photo too and invite your friends to join.\n\n#Twibbon${tag}`;
}

// ---- Canvas -------------------------------------------------------------

export interface DrawInput {
  photo: CanvasImageSource & { width: number; height: number } | null;
  photoSize: Size | null;
  frame: CanvasImageSource | null;
  out: Size;
  state: TwibbonState;
  background?: string;
}

/** Background, then the photo (transformed), then the frame on top (contained, centred). */
export function drawTwibbon(ctx: CanvasRenderingContext2D, d: DrawInput, frameSize: Size | null) {
  const { out } = d;
  ctx.save();
  ctx.clearRect(0, 0, out.w, out.h);
  ctx.fillStyle = d.background ?? '#ffffff';
  ctx.fillRect(0, 0, out.w, out.h);
  if (d.photo && d.photoSize) {
    const p = photoPlacement(d.state, d.photoSize, out);
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.rotate(p.radians);
    ctx.scale(p.flip, 1);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(d.photo, -p.drawW / 2, -p.drawH / 2, p.drawW, p.drawH);
    ctx.restore();
  }
  if (d.frame && frameSize) {
    const k = Math.min(out.w / frameSize.w, out.h / frameSize.h);
    const w = frameSize.w * k, h = frameSize.h * k;
    ctx.drawImage(d.frame, (out.w - w) / 2, (out.h - h) / 2, w, h);
  }
  ctx.restore();
}
