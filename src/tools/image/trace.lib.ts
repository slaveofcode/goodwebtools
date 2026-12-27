// Turning pixels into vector shapes. Steps: pick the colours from the flat areas,
// give every pixel one of them, merge specks into their surroundings, walk the
// borders between areas, and fit smooth curves. A border between two shapes is
// fitted once and used by both, so they meet without gaps. Pure code on typed
// arrays; it runs in trace.worker.ts.

export interface TraceOptions {
  mode: 'color' | 'bw';
  /** 2–64, colour mode */
  colors: number;
  /** 0–255, black and white mode; darker pixels become shapes */
  threshold: number;
  /** black and white mode: trace the light parts instead */
  invert: boolean;
  /** areas smaller than this many source pixels are merged into their surroundings */
  speckle: number;
  /** 0 (every corner stays sharp) – 100 (very round) */
  smooth: number;
  /** leave out the colour around the edge of the picture */
  dropBackground: boolean;
  /** black and white mode: the colour of the shapes */
  ink: string;
}
export interface Traced { svg: string; shapes: number; colors: string[]; width: number; height: number }

type Rgb = [number, number, number];
const NONE = 0; // label 0 = see-through

const hex = ([r, g, b]: Rgb) => `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;
// Differences weighted roughly the way eyes see them.
const dist = (a: Rgb, r: number, g: number, b: number) => 2 * (a[0] - r) ** 2 + 4 * (a[1] - g) ** 2 + 3 * (a[2] - b) ** 2;

/** Otsu's method: the brightness that best separates dark from light. */
export function bestThreshold(rgba: Uint8ClampedArray): number {
  const hist = new Float64Array(256);
  let n = 0, sum = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const y = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    hist[y]++; n++; sum += y;
  }
  let best = -1, first = 128, last = 128, w = 0, s = 0;
  for (let t = 0; t < 255; t++) {
    w += hist[t]; s += t * hist[t];
    if (!w || w === n) continue;
    const v = (sum * w - s * n) ** 2 / (w * (n - w));
    if (v > best * (1 + 1e-9)) { best = v; first = last = t; } else if (v >= best * (1 - 1e-9)) last = t; // a gap between the two: take its middle
  }
  return Math.round((first + last) / 2) + 1;
}

/** Which pixels lie inside an even area, not on a blended edge. */
function flatMask(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const flat = new Uint8Array(w * h);
  const differs = (i: number, j: number) => Math.abs(rgba[i] - rgba[j]) + Math.abs(rgba[i + 1] - rgba[j + 1]) + Math.abs(rgba[i + 2] - rgba[j + 2]) + Math.abs(rgba[i + 3] - rgba[j + 3]) > 36;
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      const i = p * 4;
      if (rgba[i + 3] < 128) continue;
      flat[p] = (x > 0 && differs(i, i - 4)) || (x + 1 < w && differs(i, i + 4)) || (y > 0 && differs(i, i - w * 4)) || (y + 1 < h && differs(i, i + w * 4)) ? 0 : 1;
    }
  }
  return flat;
}

/** The main colours: seeds spread over the common colours, then k-means, then near-twins merged. */
export function pickColors(rgba: Uint8ClampedArray, flat: Uint8Array, k: number): Rgb[] {
  const bins = new Map<number, [number, number, number, number]>();
  let flats = 0, solid = 0;
  for (let p = 0; p < flat.length; p++) if (rgba[p * 4 + 3] >= 128) { solid++; flats += flat[p]; }
  if (!solid) return [];
  // A picture without flat areas (a photo): let every pixel count.
  const drawn = flats > solid * 0.02, edge = drawn ? 0 : 1;
  const edges = new Map<number, { c: Rgb; n: number }>(); // colours of the blended pixels
  for (let p = 0; p < flat.length; p++) {
    const i = p * 4;
    if (rgba[i + 3] < 128) continue;
    const key = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3), q = flat[p] ? 1 : edge;
    if (!q) { const e = edges.get(key); if (e) e.n++; else edges.set(key, { c: [rgba[i], rgba[i + 1], rgba[i + 2]], n: 1 }); continue; }
    const b = bins.get(key);
    if (b) { b[0] += rgba[i] * q; b[1] += rgba[i + 1] * q; b[2] += rgba[i + 2] * q; b[3] += q; }
    else bins.set(key, [rgba[i] * q, rgba[i + 1] * q, rgba[i + 2] * q, q]);
  }
  const pts = [...bins.values()].map(b => ({ c: [b[0] / b[3], b[1] / b[3], b[2] / b[3]] as Rgb, n: b[3] })).sort((a, b) => b.n - a.n);
  const min = Math.max(1, solid * 0.00002);
  const seeds: Rgb[] = [pts[0].c];
  const near = pts.map(p => dist(seeds[0], ...p.c));
  while (seeds.length < k) {
    let at = -1, top = 0;
    // Far from what we have and common enough; the root keeps small accents in the race.
    pts.forEach((p, i) => { const v = p.n < min ? 0 : near[i] * Math.sqrt(p.n); if (near[i] > 9 * 144 && v > top) { top = v; at = i; } });
    if (at < 0) break;
    seeds.push(pts[at].c);
    pts.forEach((p, i) => { near[i] = Math.min(near[i], dist(pts[at].c, ...p.c)); });
  }
  let centers = seeds;
  for (let round = 0; round < 12; round++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let best = 0, d = Infinity;
      for (let c = 0; c < centers.length; c++) { const v = dist(centers[c], ...p.c); if (v < d) { d = v; best = c; } }
      const s = sums[best]; s[0] += p.c[0] * p.n; s[1] += p.c[1] * p.n; s[2] += p.c[2] * p.n; s[3] += p.n;
    }
    centers = centers.map((c, i) => (sums[i][3] ? [sums[i][0] / sums[i][3], sums[i][1] / sums[i][3], sums[i][2] / sums[i][3]] : c));
  }
  // Thin lines have no flat pixels. Add colours that are not just a blend of the ones we have.
  const rare = [...edges.values()].filter(e => e.n >= Math.max(3, solid * 0.0002)).sort((a, b) => b.n - a.n).slice(0, 1500);
  while (centers.length < k && rare.length) {
    let at = -1, top = 0;
    rare.forEach((e, i) => { const v = blendDistance(e.c, centers) * Math.sqrt(e.n); if (v > top && blendDistance(e.c, centers) > 9 * 32 ** 2) { top = v; at = i; } });
    if (at < 0) break;
    centers.push(rare[at].c);
  }
  return centers;
}

/** Label every pixel with 1 + its colour; blended edge pixels only choose between the areas next to them. */
function labelPixels(rgba: Uint8ClampedArray, w: number, h: number, flat: Uint8Array, colors: Rgb[]): Uint8Array {
  const labels = new Uint8Array(w * h);
  const nearest = (i: number, only?: Set<number>) => {
    let best = 1, d = Infinity;
    for (let c = 0; c < colors.length; c++) {
      if (only && !only.has(c + 1)) continue;
      const v = dist(colors[c], rgba[i], rgba[i + 1], rgba[i + 2]);
      if (v < d) { d = v; best = c + 1; }
    }
    return best;
  };
  for (let p = 0; p < flat.length; p++) if (flat[p]) labels[p] = nearest(p * 4);
  const out = labels.slice(), around = new Set<number>();
  for (let y = 0, p = 0; y < h; y++) {
    for (let x = 0; x < w; x++, p++) {
      if (flat[p] || rgba[p * 4 + 3] < 128) continue;
      around.clear();
      for (let yy = Math.max(0, y - 2); yy <= Math.min(h - 1, y + 2); yy++) for (let xx = Math.max(0, x - 2); xx <= Math.min(w - 1, x + 2); xx++) if (labels[yy * w + xx]) around.add(labels[yy * w + xx]);
      const free = nearest(p * 4);
      if (!around.size || around.has(free)) { out[p] = free; continue; }
      // A thin line has no flat pixels of its own: find the colour that, mixed with the surroundings, gives this pixel.
      out[p] = isBlend(rgba, p * 4, colors, around) ? nearest(p * 4, around) : unmix([rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]], colors, around);
    }
  }
  return out;
}
function unmix(px: Rgb, colors: Rgb[], around: Set<number>): number {
  let best = Infinity, label = 1;
  around.forEach(a => colors.forEach((B, x) => {
    const A = colors[a - 1], d0 = B[0] - A[0], d1 = B[1] - A[1], d2 = B[2] - A[2];
    if (x + 1 === a) return;
    const t = Math.min(1, Math.max(0, ((px[0] - A[0]) * d0 + (px[1] - A[1]) * d1 + (px[2] - A[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2 || 1)));
    const d = dist([A[0] + d0 * t, A[1] + d1 * t, A[2] + d2 * t], ...px);
    if (d < best) { best = d; label = t > 0.35 ? x + 1 : a; }
  }));
  return label;
}
const isBlend = (rgba: Uint8ClampedArray, i: number, colors: Rgb[], around: Set<number>) => {
  const list = [...around].map(l => colors[l - 1]);
  return blendDistance([rgba[i], rgba[i + 1], rgba[i + 2]], list) < 9 * (list.length === 1 ? 40 : 32) ** 2;
};
/** How far a colour is from the nearest mix of two of the given colours. */
function blendDistance(px: Rgb, list: Rgb[]): number {
  let best = Infinity;
  for (let a = 0; a < list.length; a++) {
    best = Math.min(best, dist(list[a], ...px));
    for (let b = a + 1; b < list.length; b++) {
      const A = list[a], B = list[b], d0 = B[0] - A[0], d1 = B[1] - A[1], d2 = B[2] - A[2];
      const t = Math.min(1, Math.max(0, ((px[0] - A[0]) * d0 + (px[1] - A[1]) * d1 + (px[2] - A[2]) * d2) / (d0 * d0 + d1 * d1 + d2 * d2 || 1)));
      best = Math.min(best, dist([A[0] + d0 * t, A[1] + d1 * t, A[2] + d2 * t], ...px));
    }
  }
  return best;
}

/** Colour and coverage between pixels; x and y are in source pixels. */
function sampler(rgba: Uint8ClampedArray, w: number, h: number) {
  const c = [0, 0, 0, 0];
  return (x: number, y: number) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    c[0] = c[1] = c[2] = c[3] = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const o = (Math.min(h - 1, Math.max(0, y0 + j)) * w + Math.min(w - 1, Math.max(0, x0 + i))) * 4;
      const a = (i ? fx : 1 - fx) * (j ? fy : 1 - fy) * rgba[o + 3];
      c[0] += rgba[o] * a; c[1] += rgba[o + 1] * a; c[2] += rgba[o + 2] * a; c[3] += a;
    }
    if (c[3]) { c[0] /= c[3]; c[1] /= c[3]; c[2] /= c[3]; }
    return c;
  };
}

/** Labels on a grid `up` times finer. The blended edge pixels say where between two pixels a border runs. */
function refine(rgba: Uint8ClampedArray, w: number, h: number, labels: Uint8Array, colors: Rgb[], up: number): Uint8Array {
  const W = w * up, H = h * up, out = new Uint8Array(W * H), sample = sampler(rgba, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const around = new Set<number>();
      for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) around.add(labels[yy * w + xx]);
      const only = around.size === 1 ? labels[y * w + x] : -1;
      for (let j = 0; j < up; j++) for (let i = 0; i < up; i++) {
        let best = only;
        if (best < 0) {
          const c = sample(x + (i + 0.5) / up, y + (j + 0.5) / up);
          best = NONE;
          if (c[3] >= 128 || !around.has(NONE)) { let d = Infinity; around.forEach(l => { const v = l === NONE ? Infinity : dist(colors[l - 1], c[0], c[1], c[2]); if (v < d) { d = v; best = l; } }); }
        }
        out[(y * up + j) * W + x * up + i] = best;
      }
    }
  }
  return out;
}

/** Connected areas (side by side, not corner to corner). */
function components(labels: Uint8Array, w: number, h: number): { ids: Int32Array; size: number[]; first: number[] } {
  const ids = new Int32Array(w * h).fill(-1), size: number[] = [], first: number[] = [], queue = new Int32Array(w * h);
  for (let s = 0; s < ids.length; s++) {
    if (ids[s] >= 0) continue;
    const id = size.length, l = labels[s];
    let head = 0, tail = 0;
    queue[tail++] = s; ids[s] = id;
    while (head < tail) {
      const p = queue[head++], x = p % w;
      if (x > 0 && ids[p - 1] < 0 && labels[p - 1] === l) { ids[p - 1] = id; queue[tail++] = p - 1; }
      if (x + 1 < w && ids[p + 1] < 0 && labels[p + 1] === l) { ids[p + 1] = id; queue[tail++] = p + 1; }
      if (p >= w && ids[p - w] < 0 && labels[p - w] === l) { ids[p - w] = id; queue[tail++] = p - w; }
      if (p + w < ids.length && ids[p + w] < 0 && labels[p + w] === l) { ids[p + w] = id; queue[tail++] = p + w; }
    }
    size.push(tail); first.push(s);
  }
  return { ids, size, first };
}

/** Give areas smaller than `min` pixels the label they share the most border with. */
export function removeSpecks(labels: Uint8Array, w: number, h: number, min: number): void {
  if (min <= 1) return;
  for (let pass = 0; pass < 6; pass++) {
    const { ids, size } = components(labels, w, h);
    const votes = new Map<number, Map<number, number>>();
    const vote = (p: number, q: number) => {
      if (ids[p] === ids[q] || size[ids[p]] >= min) return;
      let v = votes.get(ids[p]);
      if (!v) votes.set(ids[p], v = new Map());
      // Bigger neighbours win over other specks.
      v.set(labels[q], (v.get(labels[q]) ?? 0) + (size[ids[q]] >= min ? 1000 : 1));
    };
    for (let p = 0; p < ids.length; p++) {
      if ((p + 1) % w) { vote(p, p + 1); vote(p + 1, p); }
      if (p + w < ids.length) { vote(p, p + w); vote(p + w, p); }
    }
    if (!votes.size) return;
    const to = new Map<number, number>();
    votes.forEach((v, id) => to.set(id, [...v].sort((a, b) => b[1] - a[1])[0][0]));
    for (let p = 0; p < ids.length; p++) { const l = to.get(ids[p]); if (l !== undefined) labels[p] = l; }
  }
}

// ---------------------------------------------------------------- curves

type Pt = [number, number];
/** A curve as [c1x, c1y, c2x, c2y, x, y] pieces after a start point; a straight piece has only [x, y]. */
export interface Curve { from: Pt; parts: number[][] }

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const unit = (a: Pt): Pt => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1];
const bez = (p: Pt[], t: number): Pt => {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
};

/** Fit cubic curves through points within `error` (Schneider, "An Algorithm for Automatically Fitting Digitized Curves"). */
function fitCubic(pts: Pt[], t1: Pt, t2: Pt, error: number, out: number[][], look: number, depth = 0): void {
  const n = pts.length, first = pts[0], last = pts[n - 1], chord = Math.hypot(...sub(last, first));
  if (n === 2) { out.push([last[0], last[1]]); return; }
  // Straight?
  if (chord > 0) {
    const d = unit(sub(last, first));
    let off = 0;
    for (const p of pts) { const v = sub(p, first); off = Math.max(off, Math.abs(v[0] * d[1] - v[1] * d[0])); }
    // A piece of a big circle is nearly straight as well; only its directions give it away.
    if (off <= Math.min(0.75, error * 0.75) && (!depth || (dot(t1, d) > 0.999 && dot(t2, d) < -0.999))) { out.push([last[0], last[1]]); return; }
  }
  const u = [0];
  for (let i = 1; i < n; i++) u.push(u[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])));
  const total = u[n - 1];
  for (let i = 0; i < n; i++) u[i] /= total;
  let split = n >> 1;
  for (let round = 0; round < 5; round++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
    for (let i = 0; i < n; i++) {
      const t = u[i], s = 1 - t, b0 = s * s * s, b1 = 3 * s * s * t, b2 = 3 * s * t * t, b3 = t * t * t;
      const a1: Pt = [t1[0] * b1, t1[1] * b1], a2: Pt = [t2[0] * b2, t2[1] * b2];
      c00 += dot(a1, a1); c01 += dot(a1, a2); c11 += dot(a2, a2);
      const r: Pt = [pts[i][0] - first[0] * (b0 + b1) - last[0] * (b2 + b3), pts[i][1] - first[1] * (b0 + b1) - last[1] * (b2 + b3)];
      x0 += dot(a1, r); x1 += dot(a2, r);
    }
    const det = c00 * c11 - c01 * c01;
    let al = det ? (x0 * c11 - x1 * c01) / det : 0, ar = det ? (c00 * x1 - c01 * x0) / det : 0;
    if (al < chord * 0.01 || ar < chord * 0.01 || al > chord * 3 + total || ar > chord * 3 + total) al = ar = (chord || total / 3) / 3;
    const b: Pt[] = [first, [first[0] + t1[0] * al, first[1] + t1[1] * al], [last[0] + t2[0] * ar, last[1] + t2[1] * ar], last];
    let worst = 0;
    for (let i = 1; i < n - 1; i++) { const q = sub(bez(b, u[i]), pts[i]), d = dot(q, q); if (d > worst) { worst = d; split = i; } }
    if (worst <= error * error) { out.push([...b[1], ...b[2], ...b[3]]); return; }
    if (worst > error * error * 16) break;
    // Move each point's parameter to the nearest spot on the curve and try again.
    for (let i = 1; i < n - 1; i++) {
      const t = u[i], s = 1 - t, p = sub(bez(b, t), pts[i]);
      const d1: Pt = [0, 1].map(k => 3 * (s * s * (b[1][k] - b[0][k]) + 2 * s * t * (b[2][k] - b[1][k]) + t * t * (b[3][k] - b[2][k]))) as Pt;
      const d2: Pt = [0, 1].map(k => 6 * (s * (b[2][k] - 2 * b[1][k] + b[0][k]) + t * (b[3][k] - 2 * b[2][k] + b[1][k]))) as Pt;
      const q = dot(d1, d1) + dot(p, d2);
      if (q) u[i] = Math.min(1, Math.max(0, t - dot(p, d1) / q));
    }
  }
  if (depth > 40) { for (const p of pts.slice(1)) out.push([p[0], p[1]]); return; }
  split = Math.min(n - 2, Math.max(1, split));
  const r = Math.min(look, split, n - 1 - split);
  const mid = unit(sub(pts[split - r], pts[split + r]));
  fitCubic(pts.slice(0, split + 1), t1, mid, error, out, look, depth + 1);
  fitCubic(pts.slice(split), [-mid[0], -mid[1]], t2, error, out, look, depth + 1);
}

/** Fit an open or closed run of border points. `fine` = how many of them make one source pixel. */
export function fitPath(raw: Pt[], closed: boolean, smooth: number, fine = 1): Curve {
  const n = raw.length - (closed ? 1 : 0); // a closed run repeats its first point
  const at = (i: number): Pt => (closed ? raw[((i % n) + n) % n] : raw[Math.min(raw.length - 1, Math.max(0, i))]);
  if (raw.length < 3) return { from: raw[0], parts: raw.slice(1).map(p => [p[0], p[1]]) };
  // How sharply the border turns at each point, looking a few steps both ways.
  const reach = Math.min(3 + 2 * fine, Math.max(2, Math.floor(n / 6)));
  const limit = 28 + smooth * 0.9; // degrees
  const turn = Array.from({ length: raw.length }, (_, i) => {
    if (!closed && (i < 2 || i > raw.length - 3)) return 0;
    const a = unit(sub(at(i), at(i - reach))), b = unit(sub(at(i + reach), at(i)));
    return (Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) * 180) / Math.PI;
  });
  const corners: number[] = [];
  for (let i = 0; i < n; i++) {
    if (turn[i] <= limit) continue;
    let top = true;
    for (let k = 1; k <= reach && top; k++) {
      const l = closed ? (i - k + n * 2) % n : i - k, r = closed ? (i + k) % n : i + k;
      if ((turn[l] ?? 0) > turn[i] || (turn[r] ?? 0) >= turn[i] + (r === i ? 1 : 1e-9)) top = false;
      if (top && (turn[l] ?? 0) === turn[i] && corners.includes(l)) top = false;
    }
    if (top && !(corners.length && i - corners[corners.length - 1] < 3) && !(closed && corners.length && corners[0] + n - i < 3)) corners.push(i);
  }
  const fixed = new Set(corners);
  if (!closed) { fixed.add(0); fixed.add(raw.length - 1); }
  let pts: Pt[] = Array.from({ length: n }, (_, i) => at(i));
  // Enlarging rounds corners off a little: put them back where the two sides meet.
  if (fine > 1 && reach > 3) {
    for (const i of corners) {
      const a = at(i - reach), b = at(i - 2), c = at(i + 2), d = at(i + reach), u = sub(b, a), v = sub(d, c), det = u[0] * v[1] - u[1] * v[0];
      if (!det) continue;
      const k = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / det, m: Pt = [a[0] + u[0] * k, a[1] + u[1] * k];
      if (Math.hypot(...sub(m, raw[i])) > 1.6) continue;
      pts[i] = m;
      for (const [j, q] of [[i - 1, b], [i + 1, c]] as const) {
        const l = closed ? (j + n) % n : j;
        if (l > 0 || closed) if (l < n - 1 || closed) pts[l] = [(m[0] + q[0]) / 2, (m[1] + q[1]) / 2];
      }
    }
  }
  // Take the stair steps out between corners: each point moves to the average of its neighbours.
  for (let pass = 0; pass < fine; pass++) {
    const old = pts, get = (i: number): Pt => (closed ? old[((i % n) + n) % n] : old[Math.min(n - 1, Math.max(0, i))]);
    pts = old.map((p, i): Pt => {
      if (fixed.has(i)) return p;
      // Never look past a corner.
      const near = (d: number) => { for (let k = 1; k <= Math.abs(d); k++) { const j = i + Math.sign(d) * k; if (fixed.has(closed ? ((j % n) + n) % n : j)) return get(j); } return get(i + d); };
      const a = near(-1), b = near(1), c = near(-2), e = near(2);
      return [(c[0] + 2 * a[0] + 3 * p[0] + 2 * b[0] + e[0]) / 9, (c[1] + 2 * a[1] + 3 * p[1] + 2 * b[1] + e[1]) / 9];
    });
  }
  const error = (0.55 + smooth * 0.009) * (1 + (fine - 1) * 0.4);
  const parts: number[][] = [], look = 4 + 3 * fine; // how far to look for the direction of the border
  const tangent = (list: Pt[], end: boolean): Pt => { const m = Math.min(3 + fine, list.length - 1); return end ? unit(sub(list[list.length - 1 - m], list[list.length - 1])) : unit(sub(list[m], list[0])); };
  const run = (list: Pt[], t1?: Pt, t2?: Pt) => fitCubic(list, t1 ?? tangent(list, false), t2 ?? tangent(list, true), error, parts, look);
  if (!closed) {
    const stops = [0, ...corners.filter(c => c > 0 && c < raw.length - 1), raw.length - 1];
    for (let i = 0; i + 1 < stops.length; i++) run(pts.slice(stops[i], stops[i + 1] + 1));
    return { from: pts[0], parts };
  }
  if (!corners.length) { // smooth all the way round: start and end point the same way
    const m = Math.min(look, n >> 2), t = unit(sub(pts[m], pts[(n - m) % n]));
    run([...pts, pts[0]], t, [-t[0], -t[1]]);
    return { from: pts[0], parts };
  }
  const ring = [...pts.slice(corners[0]), ...pts.slice(0, corners[0]), pts[corners[0]]];
  const stops = [...corners.map(c => c - corners[0]), n];
  for (let i = 0; i + 1 < stops.length; i++) run(ring.slice(stops[i], stops[i + 1] + 1));
  return { from: ring[0], parts };
}

function reversed(c: Curve): Curve {
  const ends: Pt[] = [c.from, ...c.parts.map((p): Pt => [p[p.length - 2], p[p.length - 1]])];
  return {
    from: ends[ends.length - 1],
    parts: c.parts.map((p, i) => (p.length === 2 ? [...ends[i]] : [p[2], p[3], p[0], p[1], ...ends[i]])).reverse(),
  };
}

// ---------------------------------------------------------------- borders

const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // right, down, left, up

export function traceLabels(labels: Uint8Array, w: number, h: number, smooth: number, fine = 1): { label: number; area: number; loops: Curve[][] }[] {
  const { ids, size, first } = components(labels, w, h);
  const id = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : ids[y * w + x]);
  const W = w + 1;
  // A crossing is where more than two borders meet; curves always end there.
  const crossing = (x: number, y: number) => {
    const a = id(x - 1, y - 1), b = id(x, y - 1), c = id(x - 1, y), d = id(x, y);
    return +(a !== b) + +(c !== d) + +(a !== c) + +(b !== d) > 2;
  };
  const cache = new Map<number, Curve>(); // by the lowest border piece in the run
  const edgeKey = (x: number, y: number, dir: number) => (dir === 0 ? y * W + x : dir === 2 ? y * W + x - 1 : dir === 1 ? y * W + x : (y - 1) * W + x) * 2 + (dir % 2);

  /** Walk around area `me` keeping it on the right, starting at the top-left corner of a pixel. */
  const walk = (sx: number, sy: number, startDir: number, me: number, visited?: Uint8Array): Curve[] => {
    const xs: number[] = [sx], ys: number[] = [sy], dirs: number[] = [];
    let x = sx, y = sy, dir = startDir;
    do {
      if (visited && dir === 0) visited[y * W + x] = 1;
      dirs.push(dir);
      x += DX[dir]; y += DY[dir];
      xs.push(x); ys.push(y);
      // The two pixels ahead: left and right of the direction we are going.
      const lx = x + [0, 0, -1, -1][dir], ly = y + [-1, 0, 0, -1][dir], rx = x + [0, -1, -1, 0][dir], ry = y + [0, 0, -1, -1][dir];
      const right = id(rx, ry) === me, left = id(lx, ly) === me;
      if (!right) dir = (dir + 1) % 4; else if (left) dir = (dir + 3) % 4;
    } while (x !== sx || y !== sy || dir !== startDir);
    const n = dirs.length, cuts: number[] = [];
    for (let i = 0; i < n; i++) if (crossing(xs[i], ys[i])) cuts.push(i);
    const closed = !cuts.length;
    if (closed) cuts.push(0);
    const out: Curve[] = [];
    for (let k = 0; k < cuts.length; k++) {
      const a = cuts[k], len = closed ? n : ((cuts[(k + 1) % cuts.length] - a + n - 1) % n) + 1;
      let key = Infinity, at = 0, dirAt = 0;
      for (let i = 0; i < len; i++) { const j = (a + i) % n, e = edgeKey(xs[j], ys[j], dirs[j]); if (e < key) { key = e; at = i; dirAt = dirs[j]; } }
      const forward = dirAt < 2; // the same run, walked from the other side, goes the other way
      let hit = cache.get(key);
      if (!hit) {
        const pts: Pt[] = [];
        // A closed run starts at its lowest piece, so both sides agree.
        for (let i = 0; i <= len; i++) { const j = (a + i + (closed ? at : 0)) % n; pts.push([xs[j], ys[j]]); }
        if (!forward) pts.reverse();
        cache.set(key, hit = fitPath(pts, closed, smooth, fine));
      }
      out.push(forward ? hit : reversed(hit));
    }
    return out;
  };

  const shapes: { label: number; area: number; loops: Curve[][]; at: number }[] = [];
  const boxArea = new Map<number, number>();
  const outer = new Map<number, Curve[]>();
  size.forEach((_, c) => {
    if (labels[first[c]] === NONE) return;
    const x = first[c] % w, y = Math.floor(first[c] / w);
    const loop = walk(x, y, 0, c);
    outer.set(c, loop);
    let area = 0; // of everything inside the outline, holes included
    for (const s of loop) { let [px, py] = s.from; for (const p of s.parts) { const qx = p[p.length - 2], qy = p[p.length - 1]; area += px * qy - qx * py; px = qx; py = qy; } }
    boxArea.set(c, Math.abs(area) / 2);
    shapes.push({ label: labels[first[c]], area: size[c], loops: [loop], at: c });
  });
  // Other colours inside a shape are simply painted on top. Only see-through holes have to be cut out.
  const byId = new Map(shapes.map(s => [s.at, s]));
  const seen = new Uint8Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      // A hole's top edge, seen from the shape above it: walk left with the shape on the right.
      if (labels[p] !== NONE || y === 0 || labels[p - w] === NONE) continue;
      const owner = ids[p - w];
      if (seen[y * W + x]) continue;
      const mark: number[] = [];
      // Follow this border once and see whether it is the owner's outline or a hole in it.
      let cx = x + 1, cy = y, dir = 2, turnSum = 0;
      do {
        if (dir === 2) mark.push(cy * W + cx - 1);
        cx += DX[dir]; cy += DY[dir];
        const lx = cx + [0, 0, -1, -1][dir], ly = cy + [-1, 0, 0, -1][dir], rx = cx + [0, -1, -1, 0][dir], ry = cy + [0, 0, -1, -1][dir];
        const right = id(rx, ry) === owner, left = id(lx, ly) === owner;
        if (!right) { dir = (dir + 1) % 4; turnSum++; } else if (left) { dir = (dir + 3) % 4; turnSum--; }
      } while (cx !== x + 1 || cy !== y || dir !== 2);
      for (const m of mark) seen[m] = 1;
      if (turnSum < 0) byId.get(owner)!.loops.push(walk(x + 1, y, 2, owner));
    }
  }
  // Big shapes first, so what lies inside them ends up on top.
  return shapes.sort((a, b) => boxArea.get(b.at)! - boxArea.get(a.at)!);
}

export function curvesToPath(loop: Curve[], scale: number): string {
  const f = (v: number) => String(Math.round(v * scale * 100) / 100 + 0);
  let px = f(loop[0].from[0]), py = f(loop[0].from[1]);
  const x0 = px, y0 = py, end = loop[loop.length - 1].parts[loop[loop.length - 1].parts.length - 1];
  let d = `M${px} ${py}`;
  for (const c of loop) {
    for (const p of c.parts) {
      const v = p.map(f), x = v[v.length - 2], y = v[v.length - 1];
      if (p === end && v.length === 2 && x === x0 && y === y0) break; // Z draws this one
      if (v.length === 2) { if (x !== px || y !== py) d += y === py ? `H${x}` : x === px ? `V${y}` : `L${x} ${y}`; }
      else if (v.some((c, i) => c !== (i % 2 ? py : px))) d += `C${v.join(' ')}`;
      px = x; py = y;
    }
  }
  return `${d}Z`;
}

// ---------------------------------------------------------------- all together

const FINE_SIDE = 1600;

/** Trace a w×h picture. The SVG is `outW`×`outH`; the pixels may be a reduced copy. */
export function traceImage(rgba: Uint8ClampedArray, srcW: number, srcH: number, o: TraceOptions, outW = srcW, outH = srcH, onProgress?: (done: number) => void): Traced {
  const up = Math.min(4, Math.max(1, Math.floor(FINE_SIDE / Math.max(srcW, srcH)))), w = srcW * up, h = srcH * up;
  const scale = outW / w;
  let labels: Uint8Array, colors: Rgb[];
  if (o.mode === 'bw') {
    labels = new Uint8Array(w * h);
    const sample = sampler(rgba, srcW, srcH);
    for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
      const c = sample((x + 0.5) / up, (y + 0.5) / up), light = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      if (c[3] >= 128 && (light < o.threshold) !== o.invert) labels[p] = 1;
    }
    colors = [[0, 0, 0]];
  } else {
    const flat = flatMask(rgba, srcW, srcH);
    colors = pickColors(rgba, flat, Math.min(64, Math.max(2, o.colors)));
    labels = colors.length ? labelPixels(rgba, srcW, srcH, flat, colors) : new Uint8Array(srcW * srcH);
    if (up > 1) labels = refine(rgba, srcW, srcH, labels, colors, up);
  }
  onProgress?.(0.3);
  removeSpecks(labels, w, h, Math.max(0, o.speckle) / (scale * scale));
  onProgress?.(0.5);
  if (o.mode === 'color' && o.dropBackground) {
    const edge = new Map<number, number>();
    const add = (p: number) => edge.set(labels[p], (edge.get(labels[p]) ?? 0) + 1);
    for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
    const back = [...edge].sort((a, b) => b[1] - a[1])[0][0];
    // Only the areas that reach the edge: a white eye inside a logo stays white.
    const { ids } = components(labels, w, h), out = new Set<number>();
    const check = (p: number) => { if (labels[p] === back) out.add(ids[p]); };
    for (let x = 0; x < w; x++) { check(x); check((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { check(y * w); check(y * w + w - 1); }
    for (let p = 0; p < labels.length; p++) if (out.has(ids[p])) labels[p] = NONE;
  }
  const shapes = traceLabels(labels, w, h, o.smooth, up);
  onProgress?.(0.9);
  const ink = o.mode === 'bw' ? [o.ink] : colors.map(hex);
  const used = new Set<string>();
  // A hairline in the shape's own colour closes the faint seams some viewers draw between neighbours.
  const seam = o.mode === 'color' ? Math.round(0.6 * scale * 100) / 100 : 0;
  const body = shapes.map(s => {
    const color = ink[s.label - 1];
    used.add(color);
    return `<path fill="${color}"${seam ? ` stroke="${color}"` : ''} d="${s.loops.map(l => curvesToPath(l, scale)).join('')}"/>`;
  });
  const group = seam ? [`<g fill-rule="evenodd" stroke-width="${seam}" stroke-linejoin="round">`, ...body, '</g>'] : [`<g fill-rule="evenodd">`, ...body, '</g>'];
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}">`, ...group, '</svg>'].join('\n');
  return { svg, shapes: shapes.length, colors: [...used], width: outW, height: outH };
}
