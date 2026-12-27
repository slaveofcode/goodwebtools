import { describe, it, expect } from 'vitest';
import { SHAPES, measure, areaIn, volumeIn, paint, tiles, concrete, LENGTH_UNITS, type Measures } from './geometry.lib';

const m = (id: string, v: Record<string, number>) => measure(id, v) as Measures;
const close = (r: Measures, want: Partial<Measures>) => { for (const [k, v] of Object.entries(want)) expect(r[k as keyof Measures], k).toBeCloseTo(v as number, 6); };

describe('flat shapes', () => {
  it('matches known areas and perimeters', () => {
    close(m('square', { s: 5 }), { area: 25, perimeter: 20 });
    close(m('rectangle', { l: 8, w: 3 }), { area: 24, perimeter: 22 });
    close(m('triangle', { b: 6, h: 4 }), { area: 12 });
    close(m('triangle3', { a: 3, b: 4, c: 5 }), { area: 6, perimeter: 12 });
    close(m('circle', { r: 7 }), { area: 153.93804, perimeter: 43.9822972 });
    close(m('trapezoid', { a: 10, b: 6, h: 4 }), { area: 32 });
    close(m('parallelogram', { b: 9, h: 5 }), { area: 45 });
    close(m('rhombus', { d1: 6, d2: 8 }), { area: 24, perimeter: 20 });
    close(m('kite', { d1: 6, d2: 10 }), { area: 30 });
    close(m('ellipse', { a: 5, b: 5 }), { area: 78.5398163, perimeter: 31.4159265 });
    close(m('sector', { r: 6, angle: 60 }), { area: 18.8495559, perimeter: 18.2831853, arc: 6.2831853 });
    close(m('polygon', { n: 6, s: 2 }), { area: 10.3923048, perimeter: 12 });
    close(m('polygon', { n: 4, s: 3 }), { area: 9 });
    close(m('ring', { R: 5, r: 3 }), { area: 50.2654825 });
    // A 3 by 4 rectangle measured as a plot of land with its diagonal
    close(m('land', { a: 4, b: 3, c: 4, d: 3, e: 5 }), { area: 12, perimeter: 14 });
  });
});

describe('solids', () => {
  it('matches known volumes and surfaces', () => {
    close(m('cube', { s: 3 }), { volume: 27, surface: 54 });
    close(m('cuboid', { l: 2, w: 3, h: 4 }), { volume: 24, surface: 52 });
    close(m('cylinder', { r: 3, h: 10 }), { volume: 282.7433388, surface: 245.0442270, lateral: 188.4955592 });
    close(m('cone', { r: 3, h: 4 }), { volume: 37.6991118, surface: 75.3982237, lateral: 47.1238898 });
    close(m('sphere', { r: 3 }), { volume: 113.0973355, surface: 113.0973355 });
    close(m('hemisphere', { r: 3 }), { volume: 56.5486678, surface: 84.8230016 });
    close(m('pyramid', { l: 6, w: 6, h: 4 }), { volume: 48, surface: 96, lateral: 60 });
    close(m('prism', { a: 3, b: 4, c: 5, h: 10 }), { volume: 60, surface: 132 });
    close(m('frustum', { R: 3, r: 1e-9, h: 4 }), { volume: 37.6991118 });
    close(m('frustum', { R: 2, r: 2, h: 5 }), { volume: 62.8318531 });
    close(m('pipe', { R: 5, r: 4, h: 10 }), { volume: 282.7433388 });
  });
});

describe('input checks', () => {
  it('explains impossible shapes', () => {
    expect(measure('triangle3', { a: 1, b: 2, c: 9 })).toBe('triangle');
    expect(measure('land', { a: 4, b: 3, c: 4, d: 3, e: 50 })).toBe('triangle');
    expect(measure('ring', { R: 3, r: 5 })).toBe('inner');
    expect(measure('sector', { r: 3, angle: 400 })).toBe('angle');
    expect(measure('polygon', { n: 2.5, s: 3 })).toBe('sides');
    expect(measure('square', { s: 0 })).toBe('positive');
    expect(measure('square', { s: -1 })).toBe('positive');
    expect(measure('square', { s: NaN })).toBe('positive');
    expect(measure('cube', { s: 1e200 })).toBe('large');
  });
  it('has both languages and starting values that work for every shape', () => {
    for (const s of SHAPES) {
      expect(s.name.en && s.name.id && s.formulas.length, s.id).toBeTruthy();
      expect(typeof measure(s.id, Object.fromEntries(s.fields.map(f => [f.key, f.start]))), s.id).toBe('object');
    }
  });
});

describe('units', () => {
  it('converts, land units included', () => {
    const a = Object.fromEntries(areaIn(28125, 14.0625).map(u => [u.id, u.value]));
    expect(a).toMatchObject({ m2: 28125, are: 281.25, ha: 2.8125, ubin: 2000 });
    expect(a.ft2).toBeCloseTo(302734.98, 1);
    expect(a.acre).toBeCloseTo(6.94984, 4);
    expect(Object.fromEntries(volumeIn(2).map(u => [u.id, u.value]))).toMatchObject({ m3: 2, l: 2000, cm3: 2000000 });
    expect(LENGTH_UNITS.ft).toBe(0.3048);
  });
});

describe('estimates', () => {
  it('paint', () => {
    // 60 m² − 5 m² openings, 2 coats, 10 m² per litre, 10% extra = 12.1 L
    const p = paint({ area: 60, openings: 5, coats: 2, coverage: 10, waste: 10, can: 5 })!;
    expect(p.net).toBe(55); expect(p.litres).toBeCloseTo(12.1, 10); expect(p.cans).toBe(3);
    expect(paint({ area: 5, openings: 8, coats: 2, coverage: 10, waste: 0, can: 5 })).toBeNull();
    expect(paint({ area: 5, openings: 0, coats: 2, coverage: 0, waste: 0, can: 5 })).toBeNull();
  });
  it('tiles', () => {
    expect(tiles({ area: 12, tileW: 40, tileH: 40, waste: 0, perBox: 6 })).toEqual({ exact: 75, count: 75, boxes: 13, coverage: 12.48 });
    expect(tiles({ area: 12, tileW: 60, tileH: 60, waste: 10, perBox: 4 })).toMatchObject({ count: 37, boxes: 10 });
    expect(tiles({ area: 12, tileW: 0, tileH: 60, waste: 10, perBox: 4 })).toBeNull();
  });
  it('concrete from the SNI 7394:2008 mix table', () => {
    const c = concrete({ volume: 2, grade: 'K225', waste: 0, sack: 50 })!;
    expect(c).toMatchObject({ volume: 2, cement: 742, sand: 1396, gravel: 2094, water: 430, sacks: 15 });
    expect(c.sandM3).toBeCloseTo(0.997143, 5);
    expect(c.gravelM3).toBeCloseTo(1.551111, 5);
    expect(concrete({ volume: 0, grade: 'K225', waste: 0, sack: 50 })).toBeNull();
  });
});
