import { describe, it, expect } from 'vitest';
import { blur, sketch, type SketchOptions } from './sketch.lib';

const O: SketchOptions = { style: 'pencil', strength: 50, line: 40, levels: 5, shade: 0 };
/** Left part one colour, right part another. */
function halves(w: number, h: number, a: number[], b: number[]) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...(x < w / 2 ? a : b), 255], (y * w + x) * 4);
  return d;
}
const at = (d: Uint8ClampedArray, w: number, x: number, y: number) => [...d.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];
const darkest = (d: Uint8ClampedArray, w: number, y: number, x0: number, x1: number) => { let m = 255; for (let x = x0; x < x1; x++) m = Math.min(m, d[(y * w + x) * 4]); return m; };

describe('blur', () => {
  it('keeps an even area even, up to the edges, and keeps the total', () => {
    const f = blur(new Float32Array(30 * 20).fill(80), 30, 20, 4);
    expect(Math.min(...f)).toBeCloseTo(80, 3); expect(Math.max(...f)).toBeCloseTo(80, 3);
    const dot = new Float32Array(41 * 41); dot[20 * 41 + 20] = 1000;
    const b = blur(dot, 41, 41, 3);
    expect(b.reduce((s, v) => s + v, 0)).toBeCloseTo(1000, 0);
    expect(b[20 * 41 + 20]).toBeGreaterThan(b[20 * 41 + 24]); expect(b[20 * 41 + 24]).toBeCloseTo(b[24 * 41 + 20], 3);
  });
});

describe('sketch', () => {
  const w = 400, h = 40, img = halves(w, h, [60, 60, 60], [200, 200, 200]);
  it('pencil: even areas become paper, borders become lines', () => {
    const out = sketch(img, w, h, O);
    expect(at(out, w, 40, 20)[0]).toBeGreaterThan(245); expect(at(out, w, 360, 20)[0]).toBeGreaterThan(245);
    expect(darkest(out, w, 20, 180, 220)).toBeLessThan(170);
    const p = at(out, w, 195, 20); expect(p[0]).toBe(p[1]); expect(p[1]).toBe(p[2]);
  });
  it('pencil: more strength is darker, shading darkens dark areas only', () => {
    expect(darkest(sketch(img, w, h, { ...O, strength: 90 }), w, 20, 180, 220)).toBeLessThan(darkest(sketch(img, w, h, { ...O, strength: 10 }), w, 20, 180, 220));
    const shaded = sketch(img, w, h, { ...O, shade: 80 });
    expect(at(shaded, w, 40, 20)[0]).toBeLessThan(190); expect(at(shaded, w, 360, 20)[0]).toBeGreaterThan(200);
  });
  it('coloured pencil keeps the hue', () => {
    const [r, g, b] = at(sketch(halves(w, h, [200, 40, 40], [40, 40, 200]), w, h, { ...O, style: 'color' }), w, 60, 20);
    expect(r).toBeGreaterThan(g + 60); expect(r).toBeGreaterThan(b + 60);
  });
  it('ink is black lines on white', () => {
    const out = sketch(img, w, h, { ...O, style: 'ink' });
    expect(at(out, w, 40, 20)[0]).toBe(255); expect(at(out, w, 360, 20)[0]).toBe(255);
    expect(darkest(out, w, 20, 180, 220)).toBeLessThan(40);
  });
  it('poster uses only the chosen number of steps', () => {
    const ramp = new Uint8ClampedArray(256 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : (i >> 2) % 256));
    const out = sketch(ramp, 256, 4, { ...O, style: 'poster', levels: 4 });
    expect(new Set([...out].filter((_, i) => i % 4 === 0)).size).toBeLessThanOrEqual(4);
  });
  it('cartoon: flat colours with dark outlines', () => {
    const out = sketch(halves(w, h, [220, 60, 60], [60, 200, 60]), w, h, { ...O, style: 'cartoon' });
    const l = at(out, w, 60, 20), r = at(out, w, 340, 20);
    expect(l[0]).toBeGreaterThan(l[1] + 80); expect(r[1]).toBeGreaterThan(r[0] + 80);
    let dark = 999; for (let x = 180; x < 220; x++) { const c = at(out, w, x, 20); dark = Math.min(dark, c[0] + c[1] + c[2]); }
    expect(dark).toBeLessThan(120);
  });
  it('looks the same at twice the size', () => {
    const big = sketch(halves(w * 2, h * 2, [60, 60, 60], [200, 200, 200]), w * 2, h * 2, O), small = sketch(img, w, h, O);
    expect(Math.abs(darkest(big, w * 2, 40, 360, 440) - darkest(small, w, 20, 180, 220))).toBeLessThan(25);
    expect(Math.abs(at(big, w * 2, 370, 40)[0] - at(small, w, 185, 20)[0])).toBeLessThan(25);
  });
  it('see-through parts become paper; tiny pictures and extremes are fine', () => {
    expect(at(sketch(new Uint8ClampedArray(16), 2, 2, O), 2, 0, 0)).toEqual([255, 255, 255, 255]);
    for (const style of ['pencil', 'color', 'ink', 'cartoon', 'poster'] as const) for (const v of [0, 100]) expect(sketch(new Uint8ClampedArray([1, 2, 3, 255]), 1, 1, { style, strength: v, line: v, levels: 2, shade: v })).toHaveLength(4);
  });
});
