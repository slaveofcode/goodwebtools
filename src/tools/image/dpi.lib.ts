// The DPI written in a JPEG or PNG. Only those few bytes are changed: the compressed
// picture is copied as it is, so quality, colours, rotation and other details stay.

export interface DpiInfo { type: 'jpeg' | 'png'; width: number; height: number; x: number | null; y: number | null }
export type Unit = 'cm' | 'in';
export const MIN_DPI = 1, MAX_DPI = 9999;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const text = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const tidy = (n: number) => { const whole = Math.round(n); return Math.abs(n - whole) < 0.02 ? whole : Math.round(n * 100) / 100; };

interface Segment { marker: number; at: number; end: number }
/** The parts of a JPEG before the picture data. */
function segments(b: Uint8Array): Segment[] {
  const out: Segment[] = [];
  let p = 2;
  while (p + 4 <= b.length && b[p] === 0xff) {
    const marker = b[p + 1];
    if (marker === 0xff) { p++; continue; }
    const end = p + 2 + ((b[p + 2] << 8) | b[p + 3]);
    if (marker === 0xda || marker === 0xd9 || end > b.length) break;
    out.push({ marker, at: p, end });
    p = end;
  }
  return out;
}
const isFrame = (m: number) => m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
const isJfif = (b: Uint8Array, s: Segment) => s.marker === 0xe0 && text(b, s.at + 4, 5) === 'JFIF\0' && s.end - s.at >= 16;

interface Exif { v: DataView; le: boolean; x?: number; y?: number; unit?: number }
/** Where X/Y resolution and their unit are in the Exif block, as positions in the file. */
function exifOf(b: Uint8Array, s: Segment): Exif | null {
  if (s.marker !== 0xe1 || text(b, s.at + 4, 6) !== 'Exif\0\0') return null;
  const t = s.at + 10, v = view(b), out: Exif = { v, le: b[t] === 0x49 };
  if (t + 8 > s.end || !/^(II\*\0|MM\0\*)$/.test(text(b, t, 4))) return null;
  const dir = t + v.getUint32(t + 4, out.le);
  if (dir + 2 > s.end) return null;
  for (let i = 0, n = v.getUint16(dir, out.le); i < n; i++) {
    const p = dir + 2 + i * 12;
    if (p + 12 > s.end) break;
    const tag = v.getUint16(p, out.le), type = v.getUint16(p + 2, out.le);
    if ((tag === 0x11a || tag === 0x11b) && type === 5) { const o = t + v.getUint32(p + 8, out.le); if (o + 8 <= s.end) out[tag === 0x11a ? 'x' : 'y'] = o; }
    if (tag === 0x128 && type === 3) out.unit = p + 8;
  }
  return out;
}

const PNG = '\x89PNG\r\n\x1a\n';
function* chunks(b: Uint8Array): Generator<{ type: string; at: number; data: number; end: number }> {
  const v = view(b);
  for (let p = 8; p + 12 <= b.length;) {
    const end = p + 12 + v.getUint32(p);
    if (end > b.length) return;
    yield { type: text(b, p + 4, 4), at: p, data: p + 8, end };
    p = end;
  }
}

/** Type, size in pixels and the DPI in the file; null when it is no JPEG or PNG. */
export function readDpi(b: Uint8Array): DpiInfo | null {
  if (b[0] === 0xff && b[1] === 0xd8) {
    const list = segments(b), frame = list.find(s => isFrame(s.marker) && s.end - s.at >= 9);
    if (!frame) return null;
    const info: DpiInfo = { type: 'jpeg', height: (b[frame.at + 5] << 8) | b[frame.at + 6], width: (b[frame.at + 7] << 8) | b[frame.at + 8], x: null, y: null };
    const j = list.find(s => isJfif(b, s));
    if (j && b[j.at + 11] > 0 && b[j.at + 11] < 3) {
      const k = b[j.at + 11] === 2 ? 2.54 : 1, x = (b[j.at + 12] << 8) | b[j.at + 13], y = (b[j.at + 14] << 8) | b[j.at + 15];
      if (x && y) return { ...info, x: tidy(x * k), y: tidy(y * k) };
    }
    for (const s of list) {
      const e = exifOf(b, s);
      if (!e?.x || !e.y) continue;
      const k = e.unit && e.v.getUint16(e.unit, e.le) === 3 ? 2.54 : 1, value = (o: number) => (e.v.getUint32(o, e.le) / e.v.getUint32(o + 4, e.le)) * k, x = value(e.x), y = value(e.y);
      if (x > 0 && y > 0 && Number.isFinite(x + y)) return { ...info, x: tidy(x), y: tidy(y) };
    }
    return info;
  }
  if (b.length > 33 && text(b, 0, 8) === PNG) {
    const v = view(b), info: DpiInfo = { type: 'png', width: v.getUint32(16), height: v.getUint32(20), x: null, y: null };
    for (const c of chunks(b)) {
      if (c.type === 'IDAT') break;
      if (c.type === 'pHYs' && c.end - c.at === 21 && b[c.data + 8] === 1) { const x = v.getUint32(c.data), y = v.getUint32(c.data + 4); if (x && y) return { ...info, x: tidy(x * 0.0254), y: tidy(y * 0.0254) }; }
    }
    return info;
  }
  return null;
}

/** A copy of the file with another DPI. */
export function setDpi(b: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const info = readDpi(b);
  if (!info) throw new Error('not a JPEG or PNG');
  const n = Math.min(MAX_DPI, Math.max(MIN_DPI, Math.round(dpi) || 72));
  if (info.type === 'jpeg') {
    let out = new Uint8Array(b);
    for (const s of segments(out)) {
      const e = exifOf(out, s);
      if (!e?.x || !e.y) continue;
      for (const o of [e.x, e.y]) { e.v.setUint32(o, n, e.le); e.v.setUint32(o + 4, 1, e.le); }
      if (e.unit) e.v.setUint16(e.unit, 2, e.le);
    }
    const j = segments(out).find(s => isJfif(out, s)), density = [1, n >> 8, n & 255, n >> 8, n & 255];
    if (j) out.set(density, j.at + 11);
    else {
      const more = new Uint8Array(out.length + 18);
      more.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, ...density, 0, 0]); more.set(out.subarray(2), 20);
      out = more;
    }
    return out;
  }
  const chunk = new Uint8Array(21), v = view(chunk), perMetre = Math.round(n / 0.0254);
  chunk.set([0, 0, 0, 9, 0x70, 0x48, 0x59, 0x73]); v.setUint32(8, perMetre); v.setUint32(12, perMetre); chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  // Right after the header (IHDR is always the first chunk and 25 bytes long), without any older one.
  const parts = [b.subarray(0, 33), chunk];
  let from = 33;
  for (const c of chunks(b)) if (c.type === 'pHYs') { parts.push(b.subarray(from, c.at)); from = c.end; }
  parts.push(b.subarray(from));
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** How long so many pixels are on paper. */
export function printSize(pixels: number, dpi: number, unit: Unit): number | null {
  return pixels > 0 && dpi > 0 && Number.isFinite(pixels / dpi) ? (pixels / dpi) * (unit === 'cm' ? 2.54 : 1) : null;
}
/** How many pixels a print of that length needs. */
export function pixelsFor(length: number, dpi: number, unit: Unit): number | null {
  const n = Math.round((length / (unit === 'cm' ? 2.54 : 1)) * dpi);
  return n > 0 && Number.isFinite(n) ? n : null;
}

/** The DPI you really get when a picture fills a sheet of a x b cm, turned to match. */
export function paperDpi(width: number, height: number, a: number, b: number): number {
  const long = Math.max(a, b) / 2.54, short = Math.min(a, b) / 2.54;
  return Math.round(Math.min(Math.max(width, height) / long, Math.min(width, height) / short));
}
