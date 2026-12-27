import { describe, it, expect } from 'vitest';
import { compileGraph, samplePaths, findRoots, findExtrema, intersections, niceStep, zoomView, csvTable, type Fn } from './graph.lib';

const at = (s: string, x: number, angle: 'rad' | 'deg' = 'rad') => { const g = compileGraph(s, angle); if (g.kind !== 'y') throw new Error('not y'); return g.f(x); };
const f = (s: string): Fn => { const g = compileGraph(s, 'rad'); if (g.kind !== 'y') throw new Error('not y'); return g.f; };
const near = (got: number[], want: number[], d = 6) => { expect(got).toHaveLength(want.length); got.forEach((v, i) => expect(v).toBeCloseTo(want[i], d)); };

describe('compileGraph', () => {
  it.each([
    ['x^2', 3, 9], ['-x^2', 3, -9], ['2x+1', 2, 5], ['y = 2(x-1)(x+3)', 2, 10], ['f(x)=x²−4', 3, 5], ['3x³', 2, 24], ['2^-x', 1, 0.5], ['2^x^2', 2, 16],
    ['|x-3|', 1, 2], ['|x|-|x-2|', 1, 0], ['2|x|', -3, 6], ['x/2x', 4, 8], ['-2x', 3, -6], ['1/(x+1)', 1, 0.5], ['√x', 9, 3], ['√(x+7)', 9, 4], ['cbrt(x)', -8, -2],
    ['1e3x', 2, 2000], ['ex', 1, Math.E], ['pi x', 2, 2 * Math.PI], ['πx', 1, Math.PI], ['x sin(x)', Math.PI / 2, Math.PI / 2], ['xsin(x)', Math.PI / 2, Math.PI / 2], ['exp(x)', 0, 1],
    ['sin x + 1', Math.PI / 2, 2], ['sin 2x', Math.PI / 4, 1], ['sin^2(x)', Math.PI / 2, 1], ['sin(x)^2', Math.PI / 6, 0.25], ['ln x^2', Math.E, 2], ['log2(x)', 8, 3], ['log(x)', 1000, 3],
    ['sec(x)', 0, 1], ['sinh(x)', 0, 0], ['floor(x)', -1.5, -2], ['sign(x)', -4, -1], ['tan(x)', 0, 0],
  ])('%s at %s is %s', (s, x, want) => expect(at(s, x)).toBeCloseTo(want, 10));
  it('reads a decimal comma', () => { expect(at('0,5x', 4)).toBe(2); expect(at('x^2,5', 4)).toBe(32); });
  it('honours degrees', () => { expect(at('sin(x)', 90, 'deg')).toBeCloseTo(1, 12); expect(at('asin(x)', 1, 'deg')).toBeCloseTo(90, 12); });
  it('knows vertical lines', () => expect(compileGraph('x = -1.5', 'rad')).toEqual({ kind: 'x', at: -1.5 }));
  it.each(['', '2x+', '(x', 'x)', 'foo(x)', 'y', 'x^2+y^2=25', '|x', 'sin', 'x**2', 'alert(1)', 'constructor', 'x;1', '2..5x', 'x = x'])('rejects %s', s => expect(() => compileGraph(s, 'rad')).toThrow());
});

const view = { x0: -10, x1: 10, y0: -10, y1: 10 };
describe('drawing', () => {
  it('joins a smooth curve and splits at an asymptote or a jump', () => {
    expect(samplePaths(f('x^2'), view, 400, 400)).toHaveLength(1);
    expect(samplePaths(f('1/x'), view, 400, 400)).toHaveLength(2);
    expect(samplePaths(f('tan(x)'), view, 400, 400)).toHaveLength(7);
    expect(samplePaths(f('floor(x)'), { ...view, x0: -2.5, x1: 2.5 }, 400, 400)).toHaveLength(6);
    expect(samplePaths(f('10x^3'), view, 400, 400)).toHaveLength(1);
  });
  it('leaves out where the function has no value', () => {
    const p = samplePaths(f('sqrt(x)'), view, 400, 400);
    expect(p).toHaveLength(1);
    expect(p[0][0][0]).toBeGreaterThan(199);
    expect(p[0][0][0]).toBeLessThan(201.5);
    expect(samplePaths(f('ln(-1-x^2)'), view, 400, 400)).toEqual([]);
  });
  it('keeps points finite for the page', () => expect(samplePaths(f('exp(x^3)'), view, 400, 400).flat(2).every(Number.isFinite)).toBe(true));
  it('chooses round grid steps', () => { expect(niceStep(20, 10)).toBe(2); expect(niceStep(1, 8)).toBe(0.2); expect(niceStep(3000, 6)).toBe(500); });
  it('zooms around a point and stops at the limits', () => {
    expect(zoomView(view, 0.5, 0, 0)).toEqual({ x0: -5, x1: 5, y0: -5, y1: 5 });
    expect(zoomView(view, 0.5, 10, 10)).toEqual({ x0: 0, x1: 10, y0: 0, y1: 10 });
    expect(zoomView(view, 1e-20, 0, 0)).toEqual(view);
  });
});

describe('points of interest', () => {
  it('finds roots, touching ones too, and no false ones', () => {
    near(findRoots(f('x^2-4'), -10, 10), [-2, 2]);
    near(findRoots(f('(x-1)^2'), -10, 10), [1], 5);
    near(findRoots(f('sin(x)'), -4, 4), [-Math.PI, 0, Math.PI]);
    expect(findRoots(f('1/x'), -10, 10)).toEqual([]);
    expect(findRoots(f('tan(x)'), 1, 2)).toEqual([]);
    expect(findRoots(f('x^2+1'), -10, 10)).toEqual([]);
    expect(findRoots(f('0x'), -10, 10)).toEqual([]);
    near(findRoots(f('sqrt(x)'), -10, 10), [0], 4);
    expect(findRoots(f('sign(x)-0.5'), -3, 3)).toEqual([]);
  });
  it('finds turning points', () => {
    const e = findExtrema(f('x^3-3x'), -10, 10);
    expect(e.map(p => p.type)).toEqual(['max', 'min']);
    near(e.map(p => p.x), [-1, 1], 5); near(e.map(p => p.y), [2, -2], 9);
    expect(findExtrema(f('tan(x)'), -4, 4)).toEqual([]);
    expect(findExtrema(f('5'), -4, 4)).toEqual([]);
    expect(findExtrema(f('1/x^2'), -4, 4)).toEqual([]);
  });
  it('finds where two graphs cross', () => {
    const p = intersections(f('x^2'), f('x+2'), -10, 10);
    near(p.map(q => q.x), [-1, 2]); near(p.map(q => q.y), [1, 4]);
    expect(intersections(f('x'), f('x'), -10, 10)).toEqual([]);
  });
  it('makes a table of values', () => expect(csvTable([{ label: 'x^2', f: f('x^2') }, { label: '1/x', f: f('1/x') }], 0, 2, 1, 'en')).toBe('x,x^2,1/x\r\n0,0,\r\n1,1,1\r\n2,4,0.5'));
});
