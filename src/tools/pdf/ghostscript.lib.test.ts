import { describe, it, expect } from 'vitest';
import { pdfaArgs, gsCompressArgs, GS_MAX_PRESET, pickSmaller, pdfaCopy, compressGsCopy } from './ghostscript.lib';

describe('pdfaArgs', () => {
  it('pins the proven PDF/A flags and puts the input last', () => {
    const { args, outName } = pdfaArgs('a.pdf', '2b');
    expect(outName).toBe('a-pdfa.pdf');
    expect(args).toEqual([
      '-dPDFA=2', '-dPDFACompatibilityPolicy=1', '-dBATCH', '-dNOPAUSE', '-dSAFER',
      '-sDEVICE=pdfwrite', '-sColorConversionStrategy=RGB', '-sOutputFile=a-pdfa.pdf', 'a.pdf',
    ]);
  });
  it('maps levels 1b/2b/3b to -dPDFA=1|2|3', () => {
    expect(pdfaArgs('a.pdf', '1b').args).toContain('-dPDFA=1');
    expect(pdfaArgs('a.pdf', '3b').args).toContain('-dPDFA=3');
  });
  it('names the output after the input base, whatever its case or extension', () => {
    expect(pdfaArgs('Report.PDF', '2b').outName).toBe('Report-pdfa.pdf');
    expect(pdfaArgs('noext', '2b').outName).toBe('noext-pdfa.pdf');
  });
});

describe('gsCompressArgs', () => {
  it('uses the preset and writes <base>-compressed.pdf', () => {
    const { args, outName } = gsCompressArgs('a.pdf', 'screen', false);
    expect(outName).toBe('a-compressed.pdf');
    expect(args).toEqual([
      '-dPDFSETTINGS=/screen', '-dBATCH', '-dNOPAUSE', '-dSAFER',
      '-sDEVICE=pdfwrite', '-sOutputFile=a-compressed.pdf', 'a.pdf',
    ]);
  });
  it('supports every preset', () => {
    expect(gsCompressArgs('a.pdf', 'ebook', false).args).toContain('-dPDFSETTINGS=/ebook');
    expect(gsCompressArgs('a.pdf', 'printer', false).args).toContain('-dPDFSETTINGS=/printer');
  });
  it('grayscale adds the colour conversion flags before the output and input', () => {
    const { args } = gsCompressArgs('a.pdf', 'screen', true);
    expect(args).toContain('-sColorConversionStrategy=Gray');
    expect(args).toContain('-dProcessColorModel=/DeviceGray');
    expect(args[args.length - 1]).toBe('a.pdf');
    expect(gsCompressArgs('a.pdf', 'screen', false).args.join(' ')).not.toContain('Gray');
  });
  it('Maximum maps to the screen preset', () => {
    expect(GS_MAX_PRESET).toBe('screen');
  });
});

describe('pickSmaller', () => {
  it('keeps the output only when strictly smaller', () => {
    expect(pickSmaller(1000, 800)).toBe('output');
    expect(pickSmaller(1000, 1000)).toBe('original');
    expect(pickSmaller(1000, 1200)).toBe('original');
  });
});

describe('copy', () => {
  it('has EN and ID, and Indonesian never says "alat"', () => {
    for (const lang of ['en', 'id'] as const) {
      expect(pdfaCopy[lang].convert).toBeTruthy();
      expect(compressGsCopy[lang].maximum).toBeTruthy();
      expect(JSON.stringify([pdfaCopy[lang], compressGsCopy[lang]])).not.toMatch(/\balat\b/i);
    }
    expect(compressGsCopy.en.maximum).toBe('Maximum (Ghostscript, beta)');
    expect(compressGsCopy.en.grayscale).toBe('Grayscale');
  });
});
