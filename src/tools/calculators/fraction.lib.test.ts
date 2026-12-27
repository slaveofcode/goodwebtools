import { describe, it, expect } from 'vitest';
import { readField, typedText, calcChain, simplifySteps, compareFractions, decimalSteps, type Field, type Op } from './fraction.lib';
import { parseRat, ratText } from './rational.lib';

const f = (whole: string, num = '', den = ''): Field => ({ whole, num, den });
const val = (x: Field, lang: 'en' | 'id' = 'en') => { const r = readField(x, lang); return r.value ? ratText(r.value) : r.error; };
const calc = (values: string[], ops: Op[]) => calcChain(values.map(v => parseRat(v, 'en')!), ops, 'en');

describe('readField', () => {
  it('reads the three boxes', () => {
    expect(val(f('', '1', '2'))).toBe('1/2');
    expect(val(f('2', '1', '3'))).toBe('7/3');
    expect(val(f('-2', '1', '3'))).toBe('-7/3');
    expect(val(f('-0', '1', '3'))).toBe('-1/3');
    expect(val(f('', '-1', '3'))).toBe('-1/3');
    expect(val(f('5'))).toBe('5');
    expect(val(f('0,75'), 'id')).toBe('3/4');
    expect(val(f('', '0,5', '2'), 'id')).toBe('1/4');
  });
  it('says what is wrong', () => {
    expect(val(f(''))).toBe('empty');
    expect(val(f('', '1', '0'))).toBe('zero');
    expect(val(f('', '1', ''))).toBe('bad');
    expect(val(f('1.5', '1', '2'))).toBe('bad');
    expect(val(f('1', '-1', '2'))).toBe('bad');
    expect(val(f('x'))).toBe('bad');
  });
  it('keeps what was typed for the working', () => expect(typedText(f('1', '2', '4'))).toBe('1 2/4'));
});

describe('calcChain', () => {
  it('adds with a common denominator and shows it', () => {
    const r = calc(['1/2', '1/3'], ['+']);
    expect(ratText(r.value!)).toBe('5/6');
    expect(r.steps.map(s => s.math)).toEqual(['1/2 + 1/3 = 3/6 + 2/6 = 5/6']);
    expect(r.steps[0].note).toContain('6');
  });
  it('simplifies at the end', () => {
    expect(calc(['1/6', '1/3'], ['+']).steps[0].math).toBe('1/6 + 1/3 = 1/6 + 2/6 = 3/6 = 1/2');
    expect(calc(['2/3', '9/4'], ['×']).steps[0].math).toBe('2/3 × 9/4 = 18/12 = 3/2');
    expect(calc(['3/4', '1/2'], ['÷']).steps[0].math).toBe('3/4 ÷ 1/2 = 3/4 × 2/1 = 6/4 = 3/2');
  });
  it('does × and ÷ before + and −', () => {
    const r = calc(['1/2', '1/3', '3/4', '1/8'], ['+', '×', '-']);
    expect(ratText(r.value!)).toBe('5/8'); // 1/2 + 1/4 - 1/8
    expect(r.steps).toHaveLength(3);
    expect(r.steps[0].math).toContain('1/3 × 3/4');
  });
  it('puts negative numbers in brackets', () => expect(calc(['1/2', '-1/3'], ['-']).steps[0].math).toBe('1/2 − (-1/3) = 3/6 − (-2/6) = 5/6'));
  it('refuses to divide by zero', () => expect(calc(['1/2', '0'], ['÷'])).toEqual({ value: null, steps: [], error: 'zero' }));
});

describe('the other jobs', () => {
  it('simplifies with the GCD', () => {
    const r = simplifySteps(-84n, 126n, 'en');
    expect(ratText(r.value)).toBe('-2/3');
    expect(r.gcd).toBe(42n);
    expect(r.steps[1].math).toBe('-84/126 = -2/3');
  });
  it('compares by rewriting to one denominator', () => {
    const r = compareFractions(['2/3', '3/5', '4/6', '-1/2'].map(v => parseRat(v, 'en')!));
    expect(r.common).toBe(30n);
    expect(r.order).toEqual([3, 1, 0, 2]);
    expect(r.signs).toEqual(['<', '<', '=']);
    expect(r.numerators).toEqual([20n, 18n, 20n, -15n]);
  });
  it('turns decimals into fractions', () => {
    expect(decimalSteps('0.75', 'en')!.steps.map(s => s.math)).toEqual(['0.75 = 75/100', '75/100 = 3/4']);
    const r = decimalSteps('0,1(6)', 'id')!;
    expect(ratText(r.value)).toBe('1/6');
    expect(r.steps.map(s => s.math)).toEqual(['x = 0,1(6)', '10x = 1,(6)', '100x = 16,(6)', '100x − 10x = 16 − 1 = 15', '90x = 15', 'x = 15/90 = 1/6']);
    expect(ratText(decimalSteps('-2.5', 'en')!.value)).toBe('-5/2');
    expect(decimalSteps('12', 'en')!.steps).toHaveLength(1);
    expect(decimalSteps('x', 'en')).toBeNull();
    expect(decimalSteps('1/2', 'en')).toBeNull();
  });
});
