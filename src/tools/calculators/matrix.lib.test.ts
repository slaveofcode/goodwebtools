import { describe, it, expect } from 'vitest';
import { parseGrid, matAdd, matSub, matMul, matScale, transpose, matPow, eliminate, determinant, inverse, identity, matText, type Matrix } from './matrix.lib';
import { parseRat, ratText } from './rational.lib';

const M = (s: string): Matrix => s.split(';').map(r => r.trim().split(/\s+/).map(x => parseRat(x, 'en')!));
const S = (m: Matrix) => m.map(r => r.map(ratText).join(' ')).join('; ');

describe('basic operations', () => {
  it('adds, subtracts, scales and transposes', () => {
    expect(S(matAdd(M('1 2; 3 4'), M('5 6; 7 8')))).toBe('6 8; 10 12');
    expect(S(matSub(M('1 2; 3 4'), M('5 6; 7 8')))).toBe('-4 -4; -4 -4');
    expect(S(matScale(M('1 2; 3 4'), parseRat('1/2', 'en')!))).toBe('1/2 1; 3/2 2');
    expect(S(transpose(M('1 2 3; 4 5 6')))).toBe('1 4; 2 5; 3 6');
  });
  it('multiplies row by column', () => {
    expect(S(matMul(M('1 2; 3 4'), M('5 6; 7 8')))).toBe('19 22; 43 50');
    expect(S(matMul(M('1 2 3; 4 5 6'), M('7 8; 9 10; 11 12')))).toBe('58 64; 139 154');
    expect(() => matMul(M('1 2'), M('1 2'))).toThrow();
    expect(() => matAdd(M('1 2'), M('1; 2'))).toThrow();
  });
  it('raises to a power', () => {
    expect(S(matPow(M('1 1; 1 0'), 10))).toBe('89 55; 55 34'); // Fibonacci
    expect(S(matPow(M('1 1; 1 0'), 0))).toBe('1 0; 0 1');
    expect(S(matPow(M('2 0; 0 4'), -1))).toBe('1/2 0; 0 1/4');
  });
});

describe('elimination', () => {
  it('reduces to RREF and counts the rank', () => {
    const r = eliminate(M('1 2 -1 -4; 2 3 -1 -11; -2 0 -3 22'), 'en');
    expect(S(r.matrix)).toBe('1 0 0 -8; 0 1 0 1; 0 0 1 -2');
    expect(r.rank).toBe(3);
    expect(r.pivots).toEqual([0, 1, 2]);
    expect(eliminate(M('1 2; 2 4'), 'en').rank).toBe(1);
    expect(eliminate(M('0 0; 0 0'), 'en')).toMatchObject({ rank: 0, pivots: [], steps: [] });
  });
  it('names each row operation', () => {
    const { steps } = eliminate(M('0 2; 3 6'), 'en');
    expect(steps.map(s => s.note)).toEqual(['Swap R1 and R2', 'R1 ÷ 3', 'R2 ÷ 2', 'R1 − 2 × R2']);
    expect(S(steps[0].matrix)).toBe('3 6; 0 2');
    expect(eliminate(M('1 0; -3 1'), 'id').steps[0].note).toBe('B2 + 3 × B1');
  });
  it('takes pivots only from the coefficient columns when asked', () => expect(eliminate(M('1 1 2; 1 1 3'), 'en', 2)).toMatchObject({ rank: 1, pivots: [0] }));
});

describe('determinant and inverse', () => {
  it('matches known values', () => {
    expect(ratText(determinant(M('3 8; 4 6'), 'en').value)).toBe('-14');
    expect(ratText(determinant(M('6 1 1; 4 -2 5; 2 8 7'), 'en').value)).toBe('-306');
    expect(ratText(determinant(M('0 1; 1 0'), 'en').value)).toBe('-1');
    expect(ratText(determinant(M('1 2; 2 4'), 'en').value)).toBe('0');
    expect(ratText(determinant(M('5'), 'en').value)).toBe('5');
    expect(ratText(determinant(M('1 0 2 -1; 3 0 0 5; 2 1 4 -3; 1 0 5 0'), 'en').value)).toBe('30');
  });
  it('writes out the 2×2 and 3×3 rules', () => {
    expect(determinant(M('3 8; 4 6'), 'en').steps[0].math).toBe('det = 3 × 6 − 8 × 4 = 18 − 32 = -14');
    expect(determinant(M('6 1 1; 4 -2 5; 2 8 7'), 'en').steps[0].math).toBe('det = (-84 + 10 + 32) − (-4 + 240 + 28) = -42 − 264 = -306');
  });
  it('inverts exactly, or says it cannot', () => {
    const a = M('4 7; 2 6'), inv = inverse(a, 'en')!;
    expect(S(inv.matrix)).toBe('3/5 -7/10; -1/5 2/5');
    expect(S(matMul(a, inv.matrix))).toBe(S(identity(2)));
    expect(S(inverse(M('1 2 3; 0 1 4; 5 6 0'), 'en')!.matrix)).toBe('-24 18 5; 20 -15 -4; -5 4 1');
    expect(inverse(M('1 2; 2 4'), 'en')).toBeNull();
  });
});

describe('parseGrid', () => {
  it('reads a pasted block, fractions and commas included', () => {
    expect(parseGrid('1\t2,5\n-3\t1/2')).toEqual([['1', '2,5'], ['-3', '1/2']]);
    expect(parseGrid('1 2\n3 4\n')).toEqual([['1', '2'], ['3', '4']]);
    expect(parseGrid('7')).toBeNull();
  });
  it('writes text for copying', () => expect(matText(M('1 1/2; -3 4'))).toBe('1\t1/2\n-3\t4'));
});
