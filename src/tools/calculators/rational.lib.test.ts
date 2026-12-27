import { describe, it, expect } from 'vitest';
import { rat, add, sub, mul, div, cmp, parseRat, ratText, mixedText, toDecimal, toNumber, gcdBig } from './rational.lib';

const R = (s: string, lang: 'en' | 'id' = 'en') => parseRat(s, lang)!;

describe('exact fractions', () => {
  it('always keeps lowest terms and a positive denominator', () => {
    expect(ratText(rat(6n, -8n))).toBe('-3/4');
    expect(ratText(rat(0n, 5n))).toBe('0');
    expect(gcdBig(-12n, 18n)).toBe(6n);
    expect(() => rat(1n, 0n)).toThrow();
  });
  it('adds, subtracts, multiplies and divides', () => {
    expect(ratText(add(R('1/2'), R('1/3')))).toBe('5/6');
    expect(ratText(sub(R('1/2'), R('3/4')))).toBe('-1/4');
    expect(ratText(mul(R('2/3'), R('9/4')))).toBe('3/2');
    expect(ratText(div(R('1/2'), R('-1/4')))).toBe('-2');
    expect(() => div(R('1'), R('0'))).toThrow();
    expect(cmp(R('2/3'), R('3/5'))).toBe(1);
  });
  it('writes mixed numbers', () => {
    expect(mixedText(R('7/3'))).toBe('2 1/3');
    expect(mixedText(R('-7/3'))).toBe('-2 1/3');
    expect(mixedText(R('6/3'))).toBe('2');
    expect(mixedText(R('2/3'))).toBe('2/3');
  });
});

describe('parseRat', () => {
  it.each([
    ['1 1/2', '3/2'], ['-1 1/2', '-3/2'], ['3/4', '3/4'], ['0.75', '3/4'], ['.5', '1/2'], ['5', '5'], [' −2/3 ', '-2/3'], ['1.5/2', '3/4'], ['1½', '3/2'], ['¾', '3/4'],
    ['0.(3)', '1/3'], ['0.1(6)', '1/6'], ['-1.(9)', '-2'], ['0.(142857)', '1/7'], ['1,234.5', '2469/2'],
  ])('EN %s = %s', (s, v) => expect(ratText(R(s))).toBe(v));
  it.each([['0,75', '3/4'], ['0,1(6)', '1/6'], ['1.500', '1500'], ['1.234.567,5', '2469135/2'], ['2.5', '5/2']])('ID %s = %s', (s, v) => expect(ratText(R(s, 'id'))).toBe(v));
  it.each(['', 'abc', '1/0', '1//2', '1 2', '--1', '1/2/3', '0.(', '1e5', 'NaN', '1.2.3', '9'.repeat(200)])('rejects %s', s => expect(parseRat(s, 'en')).toBeNull());
});

describe('decimals', () => {
  it('finds the repeating part', () => {
    expect(toDecimal(R('1/6'), 'en')).toEqual({ text: '0.1(6)', kind: 'repeating' });
    expect(toDecimal(R('1/7'), 'id')).toEqual({ text: '0,(142857)', kind: 'repeating' });
    expect(toDecimal(R('-5/4'), 'en')).toEqual({ text: '-1.25', kind: 'exact' });
    expect(toDecimal(R('12'), 'en')).toEqual({ text: '12', kind: 'exact' });
  });
  it('cuts off a very long repeat', () => {
    const d = toDecimal(R('1/9973'), 'en', 50);
    expect(d.kind).toBe('cut');
    expect(d.text).toMatch(/^0\.0001\d{46}…$/);
  });
  it('converts huge fractions to a number without overflow', () => {
    expect(toNumber(rat(10n ** 400n, 3n * 10n ** 399n))).toBeCloseTo(3.3333333, 6);
    expect(toNumber(R('-1/8'))).toBe(-0.125);
    expect(toNumber(rat(1n, 10n ** 20n))).toBeCloseTo(1e-20, 30);
    expect(toNumber(rat(0n, 1n))).toBe(0);
  });
});
