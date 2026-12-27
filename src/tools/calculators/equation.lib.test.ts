import { describe, it, expect } from 'vitest';
import { parsePoly, solvePoly, solveSystem, solveText, polyText, type PolyResult, type SystemResult } from './equation.lib';
import { parseRat, ratText } from './rational.lib';

const R = (...v: string[]) => v.map(x => parseRat(x, 'en')!);
/** Coefficients from the highest power down, as people write them. */
const roots = (...v: string[]) => (solvePoly(R(...v).reverse(), 'x', 'en') as PolyResult).roots.map(r => r.text);
const poly = (s: string, lang: 'en' | 'id' = 'en') => solveText(s, lang) as PolyResult;
const sys = (s: string) => { const r = solveText(s, 'en') as SystemResult; return r.kind === 'one' ? r.vars.map((v, i) => `${v}=${ratText(r.values![i])}`).join(' ') : r.kind; };

describe('reading an equation', () => {
  const p = (s: string, lang: 'en' | 'id' = 'en') => { const r = parsePoly(s, lang); return [...r].map(([k, v]) => `${k || '1'}:${ratText(v)}`).sort().join(' '); };
  it('expands brackets, powers and hidden multiplication', () => {
    expect(p('2x + 3')).toBe('1:3 x:2');
    expect(p('(x+1)(x-1)')).toBe('1:-1 xx:1');
    expect(p('2(x − 3)² ')).toBe('1:18 x:-12 xx:2');
    expect(p('x/2 + 3x/4')).toBe('x:5/4');
    expect(p('0,5x', 'id')).toBe('x:1/2');
    expect(p('1.000.000x', 'id')).toBe('x:1000000');
    expect(p('1.5x', 'id')).toBe('x:3/2');
    expect(p('-x^2')).toBe('xx:-1');
    expect(p('3xy - 2yx')).toBe('xy:1');
    expect(p('2·3 × 4 : 6')).toBe('1:4');
  });
  it.each([['2x +', 'syntax'], ['(x', 'syntax'], ['1/x', 'divide'], ['x/0', 'divide'], ['x^y', 'syntax'], ['x^99', 'power'], ['x$', 'syntax'], ['', 'syntax']])('refuses %s', (s, e) => expect(() => parsePoly(s, 'en')).toThrow(e));
  it('writes polynomials', () => {
    expect(polyText(R('1', '-3', '2').reverse(), 'x')).toBe('x^2 − 3x + 2');
    expect(polyText(R('-1', '0', '1/2').reverse(), 't')).toBe('-t^2 + 1/2');
    expect(polyText(R('0'), 'x')).toBe('0');
  });
});

describe('one unknown', () => {
  it('solves linear equations', () => {
    expect(poly('2x + 3 = 7 - x').roots.map(r => r.text)).toEqual(['4/3']);
    expect(poly('5 = 2t').variable).toBe('t');
    expect(poly('x + 1 = x + 2').kind).toBe('none');
    expect(poly('2(x+1) = 2x + 2').kind).toBe('all');
    expect(poly('3 = 3').kind).toBe('all');
  });
  it('solves quadratics exactly', () => {
    expect(roots('1', '-5', '6')).toEqual(['3', '2']);
    expect(roots('2', '-4', '2')).toEqual(['1']);
    expect(roots('1', '-1', '-1')).toEqual(['(1 + √5)/2', '(1 − √5)/2']);
    expect(roots('1', '0', '-8')).toEqual(['2√2', '-2√2']);
    expect(roots('1', '2', '5')).toEqual(['-1 + 2i', '-1 − 2i']);
    expect(roots('1', '1', '1')).toEqual(['(-1 + i√3)/2', '(-1 − i√3)/2']);
    expect(roots('1', '0', '4')).toEqual(['2i', '-2i']);
    expect(roots('0.5', '0', '-1/8')).toEqual(['1/2', '-1/2']);
    expect(roots('2', '0', '-1')).toEqual(['(√2)/2', '-(√2)/2']);
    expect(roots('4', '0', '1')).toEqual(['i/2', '-i/2']);
  });
  it('explains the discriminant and factors when possible', () => {
    const r = poly('2x² + 5x − 3 = 0');
    expect(r.discriminant).toBe(49n);
    expect(r.factored).toBe('(2x − 1)(x + 3) = 0');
    expect(r.vertex!.map(ratText)).toEqual(['-5/4', '-49/8']);
    expect(r.steps.map(s => s.math).join('\n')).toContain('D = 5^2 − 4 × 2 × (-3) = 49');
    expect(poly('3x^2 - 12 = 0').factored).toBe('3(x − 2)(x + 2) = 0');
    expect(r.roots[0].approx).toBe('0.5');
  });
  it('solves cubics: exact when there is a rational root', () => {
    expect(roots('1', '-6', '11', '-6')).toEqual(['3', '2', '1']);
    expect(roots('2', '-3', '-3', '2')).toEqual(['2', '1/2', '-1']);
    expect(roots('1', '0', '0', '-1')).toEqual(['1', '(-1 + i√3)/2', '(-1 − i√3)/2']);
    const triple = solvePoly(R('1', '-3', '3', '-1').reverse(), 'x', 'en') as PolyResult;
    expect(triple.roots).toMatchObject([{ text: '1', times: 3 }]);
    expect(roots('1', '-5', '0', '0')).toEqual(['5', '0']);
  });
  it('solves cubics without a rational root to many digits', () => {
    const near = (...v: string[]) => (solvePoly(R(...v).reverse(), 'x', 'en') as PolyResult).roots.map(r => [r.re, r.im]);
    const three = near('1', '0', '-3', '1'); // 2cos(40°), 2cos(80°), −2cos(20°)
    [1.532088886237956, 0.3472963553338607, -1.879385241571817].forEach((v, i) => { expect(three[i][0]).toBeCloseTo(v, 12); expect(three[i][1]).toBe(0); });
    const one = near('1', '0', '0', '-2'); // ∛2 and its complex partners
    expect(one[0][0]).toBeCloseTo(1.2599210498948732, 12);
    expect(one[1][0]).toBeCloseTo(-0.6299605249474366, 10);
    expect(one[1][1]).toBeCloseTo(1.0911236359717214, 10);
  });
  it('copes with huge and tiny coefficients', () => {
    expect(roots('1', '-100000000000000000001', '100000000000000000000')).toEqual(['100000000000000000000', '1']);
    expect((solvePoly(R('1000000000000', '1', '1', '1').reverse(), 'x', 'en') as PolyResult).roots.every(r => Number.isFinite(r.re))).toBe(true);
  });
  it('says no to powers above three', () => expect(solveText('x^4 = 1', 'en')).toEqual({ error: 'degree' }));
});

describe('systems', () => {
  it('solves two and three equations', () => {
    expect(sys('2x + 3y = 12\nx - y = 1')).toBe('x=3 y=2');
    expect(sys('x + y + z = 6\n2y + 5z = -4\n2x + 5y - z = 27')).toBe('x=5 y=3 z=-2');
    expect(sys('a + b = 1; a - b = 0')).toBe('a=1/2 b=1/2');
  });
  it('recognises no solution and endless solutions', () => {
    expect(sys('x + y = 1\nx + y = 2')).toBe('none');
    const r = solveText('x + y + z = 3\nx - y = 1', 'en') as SystemResult;
    expect(r.kind).toBe('many');
    expect(r.general).toEqual(['x = 2 − (1/2)z', 'y = 1 − (1/2)z', 'z']);
  });
  it('drops a repeated equation', () => expect(sys('x + y = 3\n2x + 2y = 6\nx - y = 1')).toBe('x=2 y=1'));
  it('explains what it cannot do', () => {
    expect(solveText('x*y = 1\nx + y = 2', 'en')).toEqual({ error: 'nonlinear' });
    expect(solveText('x + y = 2', 'en')).toEqual({ error: 'unknowns' });
    expect(solveText('a+b+c+d=1\na=2', 'en')).toEqual({ error: 'vars' });
    expect(solveText('x = 1 = 2', 'en')).toEqual({ error: 'equals' });
    expect(solveText('', 'en')).toEqual({ error: 'empty' });
  });
  it('takes a coefficient table', () => expect(solveSystem([R('3', '2', '7'), R('1', '-1', '-1')], ['x', 'y'], 'id')).toMatchObject({ kind: 'one' }));
});
