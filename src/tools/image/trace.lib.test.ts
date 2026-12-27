import { describe, it, expect } from 'vitest';
import { Resvg } from '@resvg/resvg-js';
import { bestThreshold, fitPath, removeSpecks, traceImage, type TraceOptions } from './trace.lib';

const BASE: TraceOptions = { mode: 'color', colors: 8, threshold: 128, invert: false, speckle: 4, smooth: 40, dropBackground: false, ink: '#000000' };
type C = [number, number, number, number?];
/** A picture from a function of the (sub)pixel position, with 4×4 anti-aliasing. */
function paint(w: number, h: number, f: (x: number, y: number) => C): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = [0, 0, 0, 0];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const c = f(x + (i + 0.5) / 4, y + (j + 0.5) / 4), a = c[3] ?? 255; s[0] += c[0] * a; s[1] += c[1] * a; s[2] += c[2] * a; s[3] += a; }
    out.set(s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3], s[3] / 16] : [0, 0, 0, 0], (y * w + x) * 4);
  }
  return out;
}
const render = (svg: string) => { const r = new Resvg(svg).render(); return { d: r.pixels, w: r.width, h: r.height }; };
/** Average difference per colour channel between the drawing and the source. */
function difference(src: Uint8ClampedArray, svg: string): number {
  const { d } = render(svg);
  let sum = 0;
  for (let i = 0; i < src.length; i += 4) { const a = src[i + 3] / 255, b = d[i + 3] / 255; for (let k = 0; k < 3; k++) sum += Math.abs(src[i + k] * a + 255 * (1 - a) - (d[i + k] + 255 * (1 - b))); }
  return sum / (src.length / 4) / 3;
}
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe('traceImage', () => {
  it('a square stays a square with four straight sides', () => {
    const img = paint(40, 40, (x, y) => (x >= 10 && x < 30 && y >= 10 && y < 30 ? [255, 0, 0] : [255, 255, 255]));
    const r = traceImage(img, 40, 40, BASE);
    expect(r.shapes).toBe(2);
    expect(r.colors.sort()).toEqual(['#ff0000', '#ffffff']);
    expect(r.svg).toContain('d="M10 10H30V30H10Z"');
    expect(r.svg).toContain('d="M0 0H40V40H0Z"');
  });
  it('a circle becomes a few curves, close to the real thing', () => {
    const img = paint(120, 120, (x, y) => (Math.hypot(x - 60, y - 60) < 40 ? [0, 90, 200] : [255, 255, 255]));
    const r = traceImage(img, 120, 120, BASE);
    const d = r.svg.match(/#005ac8" d="([^"]+)"/)![1];
    expect(count(d, /C/g)).toBeGreaterThanOrEqual(3); expect(count(d, /C/g)).toBeLessThanOrEqual(10); expect(count(d, /[HVL]/g)).toBe(0);
    expect(difference(img, r.svg)).toBeLessThan(1);
  });
  it('blended edges do not become extra shapes', () => {
    // Black disc on white, and a separate grey bar whose colour equals the disc's edge pixels.
    const img = paint(120, 80, (x, y) => (Math.hypot(x - 40, y - 40) < 25 ? [0, 0, 0] : x > 85 && x < 110 && y > 10 && y < 70 ? [128, 128, 128] : [255, 255, 255]));
    const r = traceImage(img, 120, 80, BASE);
    expect(r.shapes).toBe(3); expect(r.colors).toHaveLength(3);
  });
  it('cuts out see-through holes and keeps islands inside them', () => {
    const img = paint(100, 100, (x, y) => { const d = Math.hypot(x - 50, y - 50); return d < 10 ? [0, 160, 0] : d < 25 ? [0, 0, 0, 0] : d < 40 ? [200, 0, 0] : [0, 0, 0, 0]; });
    const r = traceImage(img, 100, 100, BASE);
    expect(r.shapes).toBe(2);
    const { d } = render(r.svg), at = (x: number, y: number) => [...d.subarray((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
    expect(at(50, 50)).toEqual([0, 160, 0, 255]); expect(at(50, 32)[3]).toBe(0); expect(at(50, 17)).toEqual([200, 0, 0, 255]); expect(at(2, 2)[3]).toBe(0);
  });
  it('neighbours share their border, so nothing shows between them', () => {
    const img = paint(120, 120, (x, y) => (Math.hypot(x, y) < 70 ? [220, 40, 40] : x + y > 170 ? [40, 40, 220] : [40, 180, 40]));
    const r = traceImage(img, 120, 120, BASE);
    const { d } = render(r.svg.replace(/ stroke="[^"]*"/g, '')); // even without the hairline
    let faint = 0;
    for (let y = 1; y < 119; y++) for (let x = 1; x < 119; x++) if (d[(y * 120 + x) * 4 + 3] < 150) faint++;
    expect(faint).toBe(0);
    expect(difference(img, r.svg)).toBeLessThan(1.5);
  });
  it('drops the background but not the same colour inside a shape', () => {
    const img = paint(80, 80, (x, y) => { const d = Math.hypot(x - 40, y - 40); return d < 10 ? [255, 255, 255] : d < 30 ? [20, 20, 20] : [255, 255, 255]; });
    const r = traceImage(img, 80, 80, { ...BASE, dropBackground: true });
    const { d } = render(r.svg);
    expect(d[3]).toBe(0); expect(d[(40 * 80 + 40) * 4]).toBe(255); expect(d[(40 * 80 + 40) * 4 + 3]).toBe(255);
  });
  it('black and white: only the dark parts, in the chosen colour', () => {
    const img = paint(60, 60, (x, y) => (x > 20 && x < 40 && y > 5 && y < 55 ? [60, 60, 60] : [240, 240, 200]));
    const r = traceImage(img, 60, 60, { ...BASE, mode: 'bw', ink: '#112233' });
    expect(r.shapes).toBe(1); expect(r.svg).toContain('fill="#112233"'); expect(r.svg).not.toContain('stroke=');
    expect(traceImage(img, 60, 60, { ...BASE, mode: 'bw', invert: true }).shapes).toBe(1);
  });
  it('keeps thin lines', () => {
    const img = paint(60, 60, (x, y) => (Math.abs(x - y) < 1.2 ? [0, 0, 0] : [255, 255, 255]));
    const { d } = render(traceImage(img, 60, 60, BASE).svg);
    for (const i of [10, 30, 50]) expect(d[(i * 60 + i) * 4]).toBeLessThan(90);
  });
  it('the SVG keeps the wanted size when an enlarged copy is traced', () => {
    const img = paint(80, 80, (x, y) => (x >= 20 && x < 60 && y >= 20 && y < 60 ? [255, 0, 0] : [255, 255, 255]));
    const r = traceImage(img, 80, 80, BASE, 40, 40);
    expect(r.svg).toContain('viewBox="0 0 40 40"'); expect(r.svg).toContain('M10 10H30V30H10Z');
  });
  it('survives odd pictures: one pixel, all see-through, noise', () => {
    expect(traceImage(new Uint8ClampedArray([9, 9, 9, 255]), 1, 1, BASE).shapes).toBe(1);
    expect(traceImage(new Uint8ClampedArray(400), 10, 10, { ...BASE, dropBackground: true }).shapes).toBe(0);
    let seed = 7;
    const noise = new Uint8ClampedArray(64 * 64 * 4).map(() => (seed = (seed * 16807) % 2147483647) & 255);
    const r = traceImage(noise, 64, 64, { ...BASE, speckle: 0, colors: 16 });
    expect(r.svg).not.toMatch(/NaN|Infinity|undefined/);
    expect(() => render(r.svg)).not.toThrow();
  });
});

describe('parts', () => {
  it('specks take the colour around them', () => {
    const l = new Uint8Array(100).fill(1); l[33] = 2; for (const p of [55, 56, 65, 66, 75, 76]) l[p] = 3;
    removeSpecks(l, 10, 10, 4);
    expect(l[33]).toBe(1); expect(l[55]).toBe(3);
  });
  it('finds the split between dark and light', () => {
    const img = new Uint8ClampedArray(400).map((_, i) => (i % 4 === 3 ? 255 : i < 200 ? 40 : 200));
    const t = bestThreshold(img);
    expect(t).toBeGreaterThan(100); expect(t).toBeLessThan(140);
  });
  it('a straight stair becomes one line', () => {
    const pts: [number, number][] = [[0, 0]];
    for (let i = 0; i < 20; i++) { const [x, y] = pts[pts.length - 1]; pts.push([x + 1, y], [x + 1, y + 1]); }
    expect(fitPath(pts, false, 40).parts.length).toBe(1);
  });
});
