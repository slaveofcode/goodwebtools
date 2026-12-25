// GIF editing without a video engine: decode, composite (frame disposal and
// transparency), change, and write back with changed-area frames and an optional
// lossy LZW. Pure code on typed arrays; it runs in gif.worker.ts. Only the colour
// reduction comes from a library (gifenc's quantizer).
import { quantize } from 'gifenc';

export interface GifFrame {
  x: number; y: number; w: number; h: number;
  /** hundredths of a second */
  delay: number;
  disposal: number;
  /** palette index that is see-through, or -1 */
  transparent: number;
  /** r, g, b, r, g, b… */
  palette: ArrayLike<number>;
  pixels: Uint8Array;
}
/** `plays`: how often the animation runs, 0 = forever. */
export interface Gif { width: number; height: number; plays: number; frames: GifFrame[] }
export interface RgbaFrame { data: Uint8ClampedArray; delay: number }

const MIN_DELAY = 2;

// ---------------------------------------------------------------- decode

function unLzw(data: Uint8Array, minSize: number, count: number): Uint8Array {
  const out = new Uint8Array(count);
  const prefix = new Uint16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097);
  const clear = 1 << minSize, end = clear + 1;
  for (let i = 0; i < clear; i++) suffix[i] = i;
  let size = minSize + 1, next = end + 1, old = -1, first = 0, bits = 0, acc = 0, at = 0;
  for (let i = 0; i < data.length && at < count;) {
    while (bits < size && i < data.length) { acc |= data[i++] << bits; bits += 8; }
    while (bits >= size && at < count) {
      let code = acc & ((1 << size) - 1);
      acc >>>= size; bits -= size;
      if (code === clear) { size = minSize + 1; next = end + 1; old = -1; continue; }
      if (code === end) return out;
      if (old < 0) { if (code >= clear) return out; out[at++] = first = code; old = code; continue; }
      const seen = code;
      let n = 0;
      if (code >= next) { if (code > next) return out; stack[n++] = first; code = old; } // the one code not yet in the table
      while (code >= clear) { stack[n++] = suffix[code]; code = prefix[code]; }
      stack[n++] = first = code;
      while (n && at < count) out[at++] = stack[--n];
      if (next < 4096) {
        prefix[next] = old; suffix[next] = first; next++;
        if (next === 1 << size && size < 12) size++;
      }
      old = seen;
    }
  }
  return out;
}

/** Read a GIF. A file that ends early gives the frames that are there. */
export function decodeGif(b: Uint8Array): Gif {
  if (b.length < 13 || String.fromCharCode(...b.subarray(0, 4)) !== 'GIF8') throw new Error('This is not a GIF file.');
  const u16 = (i: number) => b[i] | (b[i + 1] << 8);
  let width = u16(6), height = u16(8), p = 13, plays = 1;
  let global: Uint8Array = new Uint8Array(0);
  if (b[10] & 0x80) { const n = 3 * (2 << (b[10] & 7)); global = b.slice(p, p + n); p += n; }
  const frames: GifFrame[] = [];
  let delay = 0, disposal = 0, transparent = -1;
  const skipBlocks = () => { while (p < b.length && b[p]) p += b[p] + 1; p++; };
  while (p < b.length) {
    const kind = b[p++];
    if (kind === 0x21) {
      const label = b[p++];
      if (label === 0xf9 && b[p] === 4) {
        const flags = b[p + 1];
        disposal = (flags >> 2) & 7; delay = u16(p + 2); transparent = flags & 1 ? b[p + 4] : -1;
      } else if (label === 0xff && b[p] === 11 && /^(NETSCAPE|ANIMEXTS)/.test(String.fromCharCode(...b.subarray(p + 1, p + 9))) && b[p + 12] === 3 && b[p + 13] === 1) {
        const n = u16(p + 14);
        plays = n === 0 ? 0 : n + 1; // the file stores the repeats after the first run
      }
      skipBlocks();
    } else if (kind === 0x2c) {
      if (p + 9 > b.length) break;
      const [x, y, w, h, flags] = [u16(p), u16(p + 2), u16(p + 4), u16(p + 6), b[p + 8]];
      p += 9;
      let palette = global;
      if (flags & 0x80) { const n = 3 * (2 << (flags & 7)); palette = b.slice(p, p + n); p += n; }
      const minSize = b[p++];
      const parts: Uint8Array[] = [];
      let total = 0;
      while (p < b.length && b[p]) { const part = b.subarray(p + 1, p + 1 + b[p]); parts.push(part); total += part.length; p += b[p] + 1; }
      p++;
      const data = new Uint8Array(total);
      let o = 0;
      for (const part of parts) { data.set(part, o); o += part.length; }
      if (minSize >= 1 && minSize <= 8 && w && h && total) {
        let pixels = unLzw(data, minSize, w * h);
        if (flags & 0x40) {
          const rows = new Uint8Array(w * h);
          let from = 0;
          for (const [start, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) for (let r = start; r < h; r += step) { rows.set(pixels.subarray(from, from + w), r * w); from += w; }
          pixels = rows;
        }
        frames.push({ x, y, w, h, delay: delay < MIN_DELAY ? 10 : delay, disposal, transparent, palette, pixels }); // browsers show 0 and 1 as 1/10 s
      }
      delay = 0; disposal = 0; transparent = -1;
    } else if (kind === 0x3b) break;
    else if (kind !== 0) break;
  }
  if (!frames.length) throw new Error('This GIF has no pictures in it.');
  width ||= frames[0].w; height ||= frames[0].h;
  return { width, height, plays, frames };
}

/** The frames as they appear on screen, one full picture each. */
export function* composite(gif: Gif): Generator<RgbaFrame> {
  const { width, height } = gif;
  const canvas = new Uint8ClampedArray(width * height * 4);
  for (const f of gif.frames) {
    const before = f.disposal === 3 ? canvas.slice() : null;
    const w = Math.min(f.w, width - f.x), h = Math.min(f.h, height - f.y);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const c = f.pixels[y * f.w + x];
        if (c === f.transparent) continue;
        const o = ((f.y + y) * width + f.x + x) * 4;
        canvas[o] = f.palette[c * 3] ?? 0; canvas[o + 1] = f.palette[c * 3 + 1] ?? 0; canvas[o + 2] = f.palette[c * 3 + 2] ?? 0; canvas[o + 3] = 255;
      }
    }
    yield { data: canvas.slice(), delay: f.delay };
    if (before) canvas.set(before);
    else if (f.disposal === 2) for (let y = 0; y < h; y++) canvas.fill(0, ((f.y + y) * width + f.x) * 4, ((f.y + y) * width + f.x + Math.max(w, 0)) * 4);
  }
}

// ---------------------------------------------------------------- change

function axis(src: number, dst: number): { from: number; weights: number[] }[] {
  const s = src / dst;
  return Array.from({ length: dst }, (_, i) => {
    if (s >= 1) { // average everything the new pixel covers
      const a = i * s, b = Math.min(src, (i + 1) * s), from = Math.floor(a);
      return { from, weights: Array.from({ length: Math.min(Math.ceil(b - 1e-9), src) - from }, (_, k) => (Math.min(b, from + k + 1) - Math.max(a, from + k)) / (b - a)) };
    }
    const c = Math.min(Math.max((i + 0.5) * s - 0.5, 0), src - 1), from = Math.floor(c);
    return { from, weights: from + 1 < src ? [1 - (c - from), c - from] : [1] };
  });
}

/** Area average when shrinking, bilinear when enlarging; transparent pixels don't bleed their colour. */
export function resizeRgba(src: Uint8ClampedArray, w: number, h: number, dw: number, dh: number): Uint8ClampedArray {
  if (w === dw && h === dh) return src;
  const mid = new Float32Array(dw * h * 4), out = new Uint8ClampedArray(dw * dh * 4);
  axis(w, dw).forEach(({ from, weights }, x) => {
    for (let y = 0; y < h; y++) {
      const o = (y * dw + x) * 4;
      for (let k = 0; k < weights.length; k++) {
        const i = (y * w + from + k) * 4, a = weights[k] * src[i + 3];
        mid[o] += src[i] * a; mid[o + 1] += src[i + 1] * a; mid[o + 2] += src[i + 2] * a; mid[o + 3] += a;
      }
    }
  });
  axis(h, dh).forEach(({ from, weights }, y) => {
    for (let x = 0; x < dw; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < weights.length; k++) {
        const i = ((from + k) * dw + x) * 4, q = weights[k];
        r += mid[i] * q; g += mid[i + 1] * q; b += mid[i + 2] * q; a += mid[i + 3] * q;
      }
      const o = (y * dw + x) * 4;
      if (a > 0) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a; }
    }
  });
  return out;
}

export interface Rect { x: number; y: number; w: number; h: number }
function cropRgba(src: Uint8ClampedArray, w: number, r: Rect): Uint8ClampedArray {
  const out = new Uint8ClampedArray(r.w * r.h * 4);
  for (let y = 0; y < r.h; y++) out.set(src.subarray(((r.y + y) * w + r.x) * 4, ((r.y + y) * w + r.x + r.w) * 4), y * r.w * 4);
  return out;
}

/** Keep every n-th frame; a kept frame also gets the time of the ones dropped after it. */
export function dropFrames<T extends { delay: number }>(frames: T[], n: number): T[] {
  const out: T[] = [];
  frames.forEach((f, i) => {
    if (i % n === 0) out.push({ ...f });
    else out[out.length - 1].delay += f.delay;
  });
  return out;
}

/** New delays at `speed`×. Browsers can't go under 2/100 s, so frames that would are skipped (0). */
export function retime(delays: number[], speed: number): number[] {
  const starts: number[] = [];
  let t = 0;
  for (const d of delays) { starts.push(Math.round(t / speed)); t += d; }
  const total = Math.round(t / speed);
  const kept: number[] = [];
  starts.forEach((s, i) => { if (!kept.length || s - starts[kept[kept.length - 1]] >= MIN_DELAY) kept.push(i); });
  const out = delays.map(() => 0);
  kept.forEach((i, k) => { out[i] = Math.min(65535, Math.max(MIN_DELAY, (k + 1 < kept.length ? starts[kept[k + 1]] : total) - starts[i])); });
  return out;
}

// ---------------------------------------------------------------- encode

class Bytes {
  private buf = new Uint8Array(1 << 16);
  length = 0;
  push(...v: number[]) { this.room(v.length); for (const x of v) this.buf[this.length++] = x; }
  u16(v: number) { this.push(v & 255, (v >> 8) & 255); }
  add(v: Uint8Array) { this.room(v.length); this.buf.set(v, this.length); this.length += v.length; }
  private room(n: number) {
    if (this.length + n <= this.buf.length) return;
    const bigger = new Uint8Array(Math.max(this.buf.length * 2, this.length + n));
    bigger.set(this.buf.subarray(0, this.length));
    this.buf = bigger;
  }
  done() { return this.buf.slice(0, this.length); }
}

const table = new Int16Array(4096 * 256);

/**
 * LZW-pack palette indices. With `near`, a pixel may be replaced by a similar
 * colour when that continues a known run; `pixels` is updated to what was written.
 */
function lzw(pixels: Uint8Array, minSize: number, near: Uint8Array[] | null, out: Bytes): void {
  const clear = 1 << minSize, end = clear + 1;
  let size = minSize + 1, next = end + 1, acc = 0, bits = 0;
  const block = new Uint8Array(255);
  let n = 0;
  const flush = () => { if (n) { out.push(n); out.add(block.subarray(0, n)); n = 0; } };
  const emit = (code: number) => {
    acc |= code << bits; bits += size;
    while (bits >= 8) { block[n++] = acc & 255; if (n === 255) flush(); acc >>>= 8; bits -= 8; }
  };
  out.push(minSize);
  table.fill(0);
  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const c = pixels[i], row = prefix << 8;
    let code = table[row | c];
    if (!code && near) {
      const list = near[c];
      for (let k = 0; k < list.length; k++) if ((code = table[row | list[k]])) { pixels[i] = list[k]; break; }
    }
    if (code) { prefix = code; continue; }
    emit(prefix);
    table[row | c] = next++;
    if (next - 1 === 1 << size && size < 12) size++;
    if (next === 4096) { emit(clear); table.fill(0); size = minSize + 1; next = end + 1; }
    prefix = c;
  }
  emit(prefix);
  // The reader adds an entry for that last code too, which can widen the next one.
  if (next === 1 << size && size < 12) size++;
  emit(end);
  if (bits) block[n++] = acc & 255;
  flush();
  out.push(0);
}

type Rgb = [number, number, number];
const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;

/** Palette lookup: exact when the colours fit, else the nearest one. */
class Palette {
  colors: Rgb[];
  private exact: Map<number, number>;
  private cache = new Int32Array(1 << 18).fill(-1);
  near: Uint8Array[] | null = null;
  constructor(colors: Rgb[], lossyDistance: number) {
    this.colors = colors;
    this.exact = new Map(colors.map((c, i) => [key(...c), i]));
    if (lossyDistance > 0) {
      const max = lossyDistance ** 2;
      this.near = colors.map((a, i) => Uint8Array.from(colors
        .map((b, j) => ({ j, d: (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 }))
        .filter(({ j, d }) => j !== i && d <= max).sort((p, q) => p.d - q.d).slice(0, 48).map(({ j }) => j)));
      this.near.push(new Uint8Array(0)); // the transparent index is never swapped
    }
  }
  index(r: number, g: number, b: number): number {
    const hit = this.exact.get(key(r, g, b));
    if (hit !== undefined) return hit;
    const slot = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = this.cache[slot];
    if (best >= 0) return best;
    let min = Infinity;
    for (let i = 0; i < this.colors.length; i++) {
      const c = this.colors[i], d = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
      if (d < min) { min = d; best = i; }
    }
    return (this.cache[slot] = Math.max(best, 0));
  }
}

const reduce = (rgba: Uint8Array | Uint8ClampedArray, n: number): Rgb[] => quantize(rgba, n).map(c => [c[0], c[1], c[2]] as Rgb);

export interface EncodeOptions { width: number; height: number; plays: number; colors: number; lossy: number; onProgress?: (done: number) => void }

/**
 * Write a GIF. Unchanged pixels are left out, a frame covers only its changed
 * area, and a frame is cleared afterwards when the next one needs see-through
 * pixels where it drew. `frames` is walked twice (colours first, then pixels).
 */
export function encodeGif(frames: Iterable<RgbaFrame>, o: EncodeOptions): Uint8Array {
  const { width, height } = o, count = width * height;
  const limit = Math.min(256, Math.max(2, o.colors)) - 1; // one index is kept for "unchanged / see-through"
  const lossy = o.lossy * 0.6;

  // Pass 1: do all colours fit in one palette? If not, sample them.
  let unique: Set<number> | null = new Set<number>();
  const sample: number[] = [];
  const step = Math.max(1, Math.floor(count / 6000));
  let total = 0;
  for (const { data } of frames) {
    for (let i = 0; unique && i < data.length; i += 4) {
      if (data[i + 3] >= 128 && unique.add(key(data[i], data[i + 1], data[i + 2])).size > limit) unique = null;
    }
    for (let i = total % step; i < count && sample.length < 6_000_000; i += step) if (data[i * 4 + 3] >= 128) sample.push(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], 255);
    total++;
  }
  // With all 256 colours each frame gets its own palette (best quality); with fewer, one shared palette saves space.
  const shared = unique ? new Palette([...unique].map(k => [k >> 16, (k >> 8) & 255, k & 255] as Rgb), lossy)
    : limit < 255 ? new Palette(reduce(Uint8Array.from(sample), limit), lossy) : null;

  const out = new Bytes();
  const writeColors = (p: Palette, bits: number) => { for (let i = 0; i < 1 << bits; i++) out.push(...(p.colors[i] ?? [0, 0, 0])); };
  const bitsFor = (p: Palette) => Math.max(1, Math.ceil(Math.log2(p.colors.length + 1)));
  out.push(...[...'GIF89a'].map(c => c.charCodeAt(0)));
  out.u16(width); out.u16(height);
  out.push(shared ? 0xf0 | (bitsFor(shared) - 1) : 0x70, 0, 0);
  if (shared) writeColors(shared, bitsFor(shared));
  if (o.plays !== 1) {
    out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1);
    out.u16(o.plays === 0 ? 0 : Math.min(65535, o.plays - 1)); out.push(0);
  }

  // Pass 2
  const seen = new Uint8ClampedArray(count * 4); // what is on screen (alpha 0 = nothing)
  let source: Uint8ClampedArray | null = null; // the original colours behind it
  const write = (f: RgbaFrame, next: RgbaFrame | null, index: number) => {
    const d = f.data;
    let clear = false;
    if (next) for (let i = 3; i < d.length; i += 4) if (d[i] >= 128 && next.data[i] < 128) { clear = true; break; }
    const same = (i: number) => {
      if (!seen[i + 3]) return false;
      if (source && d[i] === source[i] && d[i + 1] === source[i + 1] && d[i + 2] === source[i + 2]) return true;
      if (shared) { const c = shared.colors[shared.index(d[i], d[i + 1], d[i + 2])]; if (c[0] === seen[i] && c[1] === seen[i + 1] && c[2] === seen[i + 2]) return true; }
      return lossy > 0 && (d[i] - seen[i]) ** 2 + (d[i + 1] - seen[i + 1]) ** 2 + (d[i + 2] - seen[i + 2]) ** 2 <= (lossy / 2) ** 2;
    };
    // Which pixels to draw, and the box around them (a cleared frame has to cover all it shows).
    const draw = new Uint8Array(count);
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const solid = d[i * 4 + 3] >= 128;
        if (solid && !same(i * 4)) draw[i] = 1;
        if (draw[i] || (clear && solid)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    if (index === 0) { x0 = 0; y0 = 0; x1 = width - 1; y1 = height - 1; }
    else if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;

    let pal = shared;
    if (!pal) {
      const set = new Set<number>();
      const used: number[] = [];
      for (let i = 0; i < count; i++) if (draw[i]) { set.add(key(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])); used.push(i); }
      if (set.size <= limit) pal = new Palette([...set].map(k => [k >> 16, (k >> 8) & 255, k & 255] as Rgb), lossy);
      else {
        const step = Math.max(1, Math.floor(used.length / 200_000)), px = new Uint8Array(Math.ceil(used.length / step) * 4);
        for (let i = 0, k = 0; i < used.length; i += step, k += 4) px.set(d.subarray(used[i] * 4, used[i] * 4 + 4), k);
        pal = new Palette(reduce(px, limit), lossy);
      }
    }
    const hole = pal.colors.length, bits = bitsFor(pal);
    const pixels = new Uint8Array(w * h);
    for (let y = 0, k = 0; y < h; y++) {
      for (let x = 0; x < w; x++, k++) {
        const i = (y0 + y) * width + x0 + x;
        pixels[k] = draw[i] ? pal.index(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) : hole;
      }
    }
    out.push(0x21, 0xf9, 4, ((clear ? 2 : 1) << 2) | 1); out.u16(f.delay); out.push(hole, 0);
    out.push(0x2c); out.u16(x0); out.u16(y0); out.u16(w); out.u16(h);
    out.push(shared ? 0 : 0x80 | (bits - 1));
    if (!shared) writeColors(pal, bits);
    lzw(pixels, Math.max(2, bits), pal.near, out);

    if (clear) { seen.fill(0); source = null; return; }
    source ??= new Uint8ClampedArray(count * 4);
    for (let y = 0, k = 0; y < h; y++) {
      for (let x = 0; x < w; x++, k++) {
        if (pixels[k] === hole) continue;
        const i = ((y0 + y) * width + x0 + x) * 4, c = pal.colors[pixels[k]];
        seen[i] = c[0]; seen[i + 1] = c[1]; seen[i + 2] = c[2]; seen[i + 3] = 255;
        source[i] = d[i]; source[i + 1] = d[i + 1]; source[i + 2] = d[i + 2];
      }
    }
  };
  let held: RgbaFrame | null = null, done = 0;
  for (const f of frames) {
    if (held) { write(held, f, done++); o.onProgress?.(done / total); }
    held = f;
  }
  if (held) write(held, null, done);
  o.onProgress?.(1);
  out.push(0x3b);
  return out.done();
}

export interface EditOptions {
  /** first and last frame to keep, 0-based and inclusive */
  start: number; end: number;
  keepEvery: number; speed: number; reverse: boolean;
  /** 0 = forever */
  plays: number;
  crop?: Rect; width?: number; height?: number;
  /** 8–256 */
  colors: number;
  /** 0–100 */
  lossy: number;
}
export interface EditResult { bytes: Uint8Array; width: number; height: number; frames: number; duration: number }

const MAX_REVERSE_BYTES = 700_000_000;

export function editGif(bytes: Uint8Array, o: EditOptions, onProgress?: (done: number) => void): EditResult {
  const gif = decodeGif(bytes);
  const last = Math.min(o.end, gif.frames.length - 1), first = Math.min(Math.max(0, o.start), last);
  let plan = dropFrames(gif.frames.slice(first, last + 1).map((f, i) => ({ at: first + i, delay: f.delay })), Math.max(1, o.keepEvery));
  if (o.reverse) plan.reverse();
  const delays = retime(plan.map(p => p.delay), o.speed);
  plan = plan.map((p, i) => ({ ...p, delay: delays[i] })).filter(p => p.delay > 0);

  const c = o.crop ?? { x: 0, y: 0, w: gif.width, h: gif.height };
  const x = Math.min(Math.max(0, Math.round(c.x)), gif.width - 1), y = Math.min(Math.max(0, Math.round(c.y)), gif.height - 1);
  const crop = { x, y, w: Math.min(Math.max(1, Math.round(c.w)), gif.width - x), h: Math.min(Math.max(1, Math.round(c.h)), gif.height - y) };
  const width = Math.max(1, Math.round(o.width ?? crop.w)), height = Math.max(1, Math.round(o.height ?? crop.h));
  const whole = crop.w === gif.width && crop.h === gif.height;

  const wanted = new Map(plan.map(p => [p.at, p.delay]));
  const stream = {
    *[Symbol.iterator](): Generator<RgbaFrame> {
      let i = 0;
      for (const f of composite(gif)) {
        const delay = wanted.get(i++);
        if (delay !== undefined) yield { delay, data: resizeRgba(whole ? f.data : cropRgba(f.data, gif.width, crop), crop.w, crop.h, width, height) };
        if (i > last) return;
      }
    },
  };
  let frames: Iterable<RgbaFrame> = stream;
  if (o.reverse) {
    if (width * height * 4 * plan.length > MAX_REVERSE_BYTES) throw new Error('too-big-to-reverse');
    frames = [...stream].reverse();
  }
  const out = encodeGif(frames, { width, height, plays: o.plays, colors: o.colors, lossy: o.lossy, onProgress });
  return { bytes: out, width, height, frames: plan.length, duration: plan.reduce((s, p) => s + p.delay, 0) };
}
