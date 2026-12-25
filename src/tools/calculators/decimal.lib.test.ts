import { describe, it, expect } from 'vitest';
import { parseDecimal, formatDecimal } from './decimal.lib';

describe('parseDecimal', () => {
  it('reads both decimal marks', () => {
    for (const lang of ['en', 'id'] as const) {
      expect(parseDecimal('9,25', lang)).toBe(9.25);
      expect(parseDecimal('9.25', lang)).toBe(9.25);
      expect(parseDecimal('0.250', lang)).toBe(0.25);
      expect(parseDecimal('0,125', lang)).toBe(0.125);
      expect(parseDecimal('1500', lang)).toBe(1500);
    }
  });
  it('reads an ambiguous "1.500" the way the page language writes it', () => {
    expect(parseDecimal('1.500', 'id')).toBe(1500);
    expect(parseDecimal('1.500', 'en')).toBe(1.5);
    expect(parseDecimal('1,500', 'en')).toBe(1500);
    expect(parseDecimal('1,500', 'id')).toBe(1.5);
    expect(parseDecimal('1.234,5', 'id')).toBe(1234.5);
    expect(parseDecimal('1,234.5', 'en')).toBe(1234.5);
    expect(parseDecimal('1.234.567', 'en')).toBe(1234567);
  });
  it('gives null for nothing readable and never goes negative', () => {
    expect(parseDecimal('', 'id')).toBeNull();
    expect(parseDecimal('abc', 'id')).toBeNull();
    expect(parseDecimal(',', 'id')).toBeNull();
    expect(parseDecimal('-5', 'id')).toBe(5);
  });
});

it('formatDecimal round-trips in both languages', () => {
  expect(formatDecimal(9.25, 'id')).toBe('9,25');
  expect(formatDecimal(9.25, 'en')).toBe('9.25');
  expect(formatDecimal(null, 'id')).toBe('');
  for (const lang of ['en', 'id'] as const)
    for (const n of [0, 0.5, 1.5, 1.125, 1500, 12345.678]) expect(parseDecimal(formatDecimal(n, lang), lang)).toBe(n);
});
