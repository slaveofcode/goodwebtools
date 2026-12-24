import { describe, it, expect } from 'vitest';
import { parseRupiah, formatRupiahInput, rupiah } from './money.lib';

describe('parseRupiah', () => {
  it('reads dotted thousands as typed in Indonesia', () => {
    expect(parseRupiah('10.000.000')).toBe(10_000_000);
    expect(parseRupiah('Rp 5.950.000')).toBe(5_950_000);
  });
  it('reads plain digits and spaces', () => {
    expect(parseRupiah('2500000')).toBe(2_500_000);
    expect(parseRupiah(' 1 000 ')).toBe(1000);
  });
  it('treats a comma as the decimal mark', () => {
    expect(parseRupiah('1.250,5')).toBe(1250.5);
  });
  it('returns 0 for empty or junk', () => {
    expect(parseRupiah('')).toBe(0);
    expect(parseRupiah('abc')).toBe(0);
  });
});

describe('formatRupiahInput', () => {
  it('puts dots between thousands while typing', () => {
    expect(formatRupiahInput('10000000')).toBe('10.000.000');
    expect(formatRupiahInput('10.0000')).toBe('100.000');
    expect(formatRupiahInput('')).toBe('');
  });
  it('drops anything that is not a digit', () => {
    expect(formatRupiahInput('Rp12a3')).toBe('123');
  });
});

describe('rupiah', () => {
  it('formats whole rupiah with Indonesian separators', () => {
    expect(rupiah(1234567)).toBe('Rp1.234.567');
    expect(rupiah(-5000)).toBe('-Rp5.000');
    expect(rupiah(1234.6)).toBe('Rp1.235');
  });
});
