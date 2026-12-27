// Photo effects that look hand-made. Everything is plain arithmetic on the pixels
// (no AI): blurs, divisions and steps. Sizes follow the picture's longest side, so a
// small preview and the full picture look alike. Runs in sketch.worker.ts.

export type SketchStyle = 'pencil' | 'color' | 'ink' | 'cartoon' | 'poster';
export interface SketchOptions {
  style: SketchStyle;
  /** 0–100: how dark the lines are */
  strength: number;
  /** 0–100: fine to broad lines */
  line: number;
  /** 2–12 colour steps (cartoon and poster) */
  levels: number;
  /** 0–100: how much of the light and dark of the photo stays (pencil) */
  shade: number;
}

/** Three box blurs in a row, which is close to a Gaussian blur of that radius. */
export function blur(src: Float32Array, w: number, h: number, sigma: number): Float32Array<ArrayBuffer> {
  let a = new Float32Array(src), b = new Float32Array(src.length);
  // The box may end part-way through a pixel, so every sigma gives its own blur.
  const width = Math.sqrt(4 * sigma * sigma + 1), r = Math.floor((width - 1) / 2), part = (width - 1) / 2 - r;
  if (!(sigma > 0)) return a;
  const pass = (from: Float32Array<ArrayBuffer>, to: Float32Array<ArrayBuffer>, n: number, lines: number, step: number, next: number) => {
    const k = 1 / width;
    for (let l = 0; l < lines; l++) {
      const o = l * next, first = from[o], last = from[o + (n - 1) * step];
      let sum = first * r;
      for (let i = 0; i <= r; i++) sum += from[o + Math.min(i, n - 1) * step];
      for (let i = 0; i < n; i++) {
        const after = i + r + 1 < n ? from[o + (i + r + 1) * step] : last, before = i - r - 1 >= 0 ? from[o + (i - r - 1) * step] : first;
        to[o + i * step] = (sum + part * (after + before)) * k;
        sum += after - (i - r >= 0 ? from[o + (i - r) * step] : first);
      }
    }
  };
  for (let i = 0; i < 3; i++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); }
  return a;
}

/** Smooth even areas but keep edges (guided filter, He et al.). */
function smooth(src: Float32Array, w: number, h: number, sigma: number, eps: number): Float32Array {
  const mean = blur(src, w, h, sigma), sq = blur(src.map(v => v * v), w, h, sigma);
  for (let i = 0; i < sq.length; i++) { const v = Math.max(0, sq[i] - mean[i] * mean[i]), a = v / (v + eps); sq[i] = a; mean[i] *= 1 - a; }
  const a = blur(sq, w, h, sigma), b = blur(mean, w, h, sigma);
  for (let i = 0; i < a.length; i++) a[i] = a[i] * src[i] + b[i];
  return a;
}

const light = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 0 (line) … 1 (paper): dark lines where brightness changes (extended difference of Gaussians, Winnemöller). */
function inkLines(gray: Float32Array, w: number, h: number, unit: number, o: SketchOptions): Float32Array {
  const sigma = unit * (0.5 + o.line * 0.025), p = 4.5 + o.strength * 0.2;
  const a = blur(gray, w, h, Math.max(0.6, sigma)), b = blur(gray, w, h, Math.max(1, sigma * 1.6));
  // An even area gives its own brightness; compare with that instead of a fixed level, so dark areas stay paper.
  for (let i = 0; i < a.length; i++) { const d = (a[i] - b[i]) * p; a[i] = d > -14 ? 1 : clamp(1 + Math.tanh((d + 14) * 0.06), 0, 1); }
  return a;
}

export function sketch(rgba: Uint8ClampedArray, w: number, h: number, o: SketchOptions, onProgress?: (done: number) => void): Uint8ClampedArray {
  const n = w * h, unit = Math.max(w, h) / 1000, out = new Uint8ClampedArray(n * 4);
  // See-through pixels lie on white paper.
  const channel = (k: number) => { const c = new Float32Array(n); for (let i = 0; i < n; i++) { const a = rgba[i * 4 + 3] / 255; c[i] = rgba[i * 4 + k] * a + 255 * (1 - a); } return c; };
  const gray = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = rgba[i * 4 + 3] / 255; gray[i] = light(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) * a + 255 * (1 - a); }
  onProgress?.(0.1);

  if (o.style === 'pencil' || o.style === 'color') {
    gray.set(blur(gray, w, h, unit * 0.45)); // calm the grain of the camera
    // "Colour dodge": divide by a blurred copy. Even areas cancel out to white, borders stay as strokes.
    const soft = blur(gray, w, h, Math.max(0.8, unit * (1.2 + o.line * 0.14)));
    onProgress?.(0.6);
    const power = 0.6 + o.strength * 0.05, shade = o.shade / 100;
    for (let i = 0; i < n; i++) {
      let v = Math.min(1, (gray[i] + 6) / (soft[i] + 6)) ** power;
      if (shade) v *= 1 - shade * (1 - Math.min(1, gray[i] / 235)) ** 1.2;
      const p = i * 4, a = rgba[p + 3] / 255;
      if (o.style === 'pencil') out[p] = out[p + 1] = out[p + 2] = v * 255;
      else for (let k = 0; k < 3; k++) {
        const c = rgba[p + k] * a + 255 * (1 - a), vivid = clamp(gray[i] + (c - gray[i]) * 1.35, 0, 255);
        out[p + k] = v * (255 - (255 - vivid) * 0.62); // a light wash of colour under the strokes
      }
      out[p + 3] = 255;
    }
    onProgress?.(1);
    return out;
  }

  if (o.style === 'ink') {
    const lines = inkLines(gray, w, h, unit, o);
    for (let i = 0; i < n; i++) { out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = lines[i] * 255; out[i * 4 + 3] = 255; }
    onProgress?.(1);
    return out;
  }

  const levels = clamp(Math.round(o.levels), 2, 12), eps = 26 ** 2, sigma = Math.max(1, unit * 5);
  const flat = [0, 1, 2].map(k => { const c = smooth(smooth(channel(k), w, h, sigma, eps), w, h, sigma, eps); onProgress?.(0.3 + k * 0.2); return c; });
  if (o.style === 'poster') {
    const step = (v: number) => (Math.min(levels - 1, Math.floor((clamp(v, 0, 255) / 256) * levels)) / (levels - 1)) * 255;
    // More strength pushes light and dark apart before the steps are cut.
    const k = 0.6 + o.strength * 0.009;
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) out[i * 4 + c] = step(128 + (flat[c][i] - 128) * k); out[i * 4 + 3] = 255; }
  } else {
    const lines = inkLines(gray, w, h, unit, o);
    for (let i = 0; i < n; i++) {
      const y = light(flat[0][i], flat[1][i], flat[2][i]);
      // Steps in brightness only, with short soft edges, so faces keep their colour.
      const t = (y / 255) * levels, base = Math.floor(t), f = t - base, target = ((base + clamp((f - 0.5) * 14 + 0.5, 0, 1)) / levels) * 255;
      const k = y > 1 ? target / y : 1;
      for (let c = 0; c < 3; c++) out[i * 4 + c] = clamp(target + (flat[c][i] * k - target) * 1.35, 0, 255) * lines[i];
      out[i * 4 + 3] = 255;
    }
  }
  onProgress?.(1);
  return out;
}
