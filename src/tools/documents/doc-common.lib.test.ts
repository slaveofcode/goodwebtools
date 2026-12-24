import { describe, it, expect } from 'vitest';
import { formatTanggal, wrapText, mmToPt, pdfText } from './doc-common.lib';

const mono = (s: string) => s.length; // 1 unit per character

describe('formatTanggal', () => {
  it('formats an ISO date the Indonesian way', () => {
    expect(formatTanggal('2026-12-24')).toBe('24 Desember 2026');
    expect(formatTanggal('2027-01-05')).toBe('5 Januari 2027');
    expect(formatTanggal('2027-08-17')).toBe('17 Agustus 2027');
  });
  it('can format in English', () => {
    expect(formatTanggal('2027-08-17', 'en')).toBe('17 August 2027');
  });
  it('returns an empty string for an empty or bad date', () => {
    expect(formatTanggal('')).toBe('');
    expect(formatTanggal('nope')).toBe('');
  });
});

describe('wrapText', () => {
  it('keeps text that fits on one line', () => {
    expect(wrapText('satu dua tiga', 20, mono)).toEqual(['satu dua tiga']);
  });
  it('breaks on spaces when the line is too wide', () => {
    expect(wrapText('satu dua tiga empat', 9, mono)).toEqual(['satu dua', 'tiga', 'empat']);
  });
  it('keeps hard line breaks and blank lines', () => {
    expect(wrapText('a\n\nb', 10, mono)).toEqual(['a', '', 'b']);
  });
  it('splits a single word that is longer than the line', () => {
    expect(wrapText('abcdefghij', 4, mono)).toEqual(['abcd', 'efgh', 'ij']);
  });
});

describe('mmToPt / pdfText', () => {
  it('converts millimetres to PDF points', () => {
    expect(mmToPt(25.4)).toBeCloseTo(72);
    expect(mmToPt(210)).toBeCloseTo(595.28, 1);
  });
  it('folds characters the standard PDF fonts cannot draw', () => {
    expect(pdfText('Rp 1.000 — “lunas”')).toBe('Rp 1.000 — “lunas”');
    expect(pdfText('tab\there')).toBe('tab here');
    expect(pdfText('emoji 😀 ok')).toBe('emoji ? ok');
  });
});
