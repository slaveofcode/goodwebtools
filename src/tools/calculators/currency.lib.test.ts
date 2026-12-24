import { describe, it, expect } from 'vitest';
import { convert, crossRate, withPegs, parseRates, parseAmount, formatAmount, QUICK_CURRENCIES, SAR_PER_USD } from './currency.lib';

// ECB reference rates for 24 Dec 2026 as served by api.frankfurter.dev (base EUR).
const ECB = { base: 'EUR', date: '2026-12-24', rates: { EUR: 1, USD: 1.0695, IDR: 19709.66, SGD: 1.3894, MYR: 4.4481, JPY: 173.21 } };

describe('cross rates via the EUR base', () => {
  it('USD → IDR', () => {
    expect(crossRate('USD', 'IDR', ECB)).toBeCloseTo(19709.66 / 1.0695, 6);
    expect(convert(1, 'USD', 'IDR', ECB)).toBeCloseTo(18428.85, 2);
  });
  it('IDR → USD is the inverse', () => {
    expect(convert(18428.85, 'IDR', 'USD', ECB)).toBeCloseTo(1, 4);
  });
  it('between two non-base currencies', () => {
    expect(convert(100, 'SGD', 'MYR', ECB)).toBeCloseTo((100 / 1.3894) * 4.4481, 8);
  });
  it('same currency and the base itself', () => {
    expect(convert(42, 'JPY', 'JPY', ECB)).toBe(42);
    expect(convert(2, 'EUR', 'IDR', ECB)).toBeCloseTo(39419.32, 2);
  });
  it('unknown currency gives null', () => {
    expect(convert(1, 'XYZ', 'IDR', ECB)).toBeNull();
  });
});

describe('withPegs', () => {
  it('derives SAR from the official USD peg when ECB lacks it', () => {
    const r = withPegs(ECB);
    expect(SAR_PER_USD).toBe(3.75);
    expect(r.rates.SAR).toBeCloseTo(1.0695 * 3.75, 10);
    expect(convert(1, 'SAR', 'IDR', r)).toBeCloseTo(18428.85 / 3.75, 2);
    expect(r.derived).toEqual(['SAR']);
  });
  it('keeps a real SAR rate if one is present', () => {
    const r = withPegs({ ...ECB, rates: { ...ECB.rates, SAR: 4 } });
    expect(r.rates.SAR).toBe(4);
    expect(r.derived).toEqual([]);
  });
});

describe('parseRates', () => {
  it('accepts the /api/fx body', () => {
    expect(parseRates(ECB)?.date).toBe('2026-12-24');
  });
  it('rejects junk', () => {
    expect(parseRates(null)).toBeNull();
    expect(parseRates({ base: 'EUR', date: 'x', rates: { USD: 'a' } })).toBeNull();
    expect(parseRates({ base: 'EUR', date: '2026-01-01', rates: { USD: 1 } })).toBeNull(); // no IDR
  });
});

describe('parseAmount', () => {
  it('Indonesian: dots group, comma decimal', () => {
    expect(parseAmount('1.000.000', 'id')).toBe(1_000_000);
    expect(parseAmount('2,5', 'id')).toBe(2.5);
  });
  it('English: commas group, dot decimal', () => {
    expect(parseAmount('1,000,000', 'en')).toBe(1_000_000);
    expect(parseAmount('2.5', 'en')).toBe(2.5);
  });
  it('junk is NaN-free zero', () => {
    expect(parseAmount('', 'en')).toBe(0);
  });
});

describe('formatAmount', () => {
  it('rupiah without decimals in id-ID', () => {
    expect(formatAmount(18428.85, 'IDR', 'id').replace(/\s/g, ' ')).toBe('Rp 18.429');
  });
  it('small values keep significant digits', () => {
    expect(formatAmount(0.0000543, 'USD', 'en')).toBe('$0.0000543');
  });
  it('two decimals for USD', () => {
    expect(formatAmount(1234.5, 'USD', 'en')).toBe('$1,234.50');
  });
});

it('quick list has the ten common currencies', () => {
  expect(QUICK_CURRENCIES).toEqual(['USD', 'SGD', 'MYR', 'EUR', 'JPY', 'CNY', 'SAR', 'AUD', 'KRW', 'GBP']);
});
