import { describe, it, expect } from 'vitest';
import { fontArgs, detectOutline, isFontName, fontOutName, validateSubset, SUBSET_MAX, BASIC_LATIN, fontSizeDelta, dedupeNames } from './font.lib';

const ascii = (s: string) => [...s].map(c => c.charCodeAt(0));
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

describe('isFontName', () => {
  it('accepts the four font extensions, any case', () => {
    for (const n of ['a.ttf', 'a.OTF', 'a.woff', 'a.WOFF2']) expect(isFontName(n)).toBe(true);
    for (const n of ['a.ttc', 'a.png', 'ttf']) expect(isFontName(n)).toBe(false);
  });
});

describe('fontOutName', () => {
  it('swaps the extension', () => expect(fontOutName('Inter.ttf', 'woff2')).toBe('Inter.woff2'));
  it('never equals the input name', () => expect(fontOutName('Inter.ttf', 'ttf')).toBe('Inter-converted.ttf'));
  it('adds the subset marker', () => expect(fontOutName('Inter.ttf', 'woff', true)).toBe('Inter-subset.woff'));
});

describe('fontArgs', () => {
  it('runs font.py without a subset', () => {
    expect(fontArgs('a.ttf', 'woff2')).toEqual({ cmd: 'python3', args: ['/usr/share/gwt/font.py', 'a.ttf', 'a.woff2', 'woff2'], outName: 'a.woff2' });
    expect(fontArgs('a.woff', 'woff').args.at(-1)).toBe('woff');
  });
  it('maps plain ttf and otf to the ttf (no flavor) mode', () => {
    expect(fontArgs('a.woff2', 'ttf')).toEqual({ cmd: 'python3', args: ['/usr/share/gwt/font.py', 'a.woff2', 'a.ttf', 'ttf'], outName: 'a.ttf' });
    expect(fontArgs('a.woff2', 'otf').args).toEqual(['/usr/share/gwt/font.py', 'a.woff2', 'a.otf', 'ttf']);
  });
  it('uses pyftsubset with one --text argument and a flavor', () => {
    expect(fontArgs('a.ttf', 'woff2', 'Hello wor ld')).toEqual({
      cmd: 'pyftsubset', args: ['a.ttf', '--text=Hello wor ld', '--flavor=woff2', '--output-file=a-subset.woff2'], outName: 'a-subset.woff2',
    });
  });
  it('omits --flavor for plain outputs', () => {
    expect(fontArgs('a.otf', 'otf', 'ab').args).toEqual(['a.otf', '--text=ab', '--output-file=a-subset.otf']);
  });
  it('treats an empty subset as none', () => expect(fontArgs('a.ttf', 'woff', '').cmd).toBe('python3'));
  it('rejects an invalid subset', () => {
    expect(() => fontArgs('a.ttf', 'woff', 'a\nb')).toThrow(/control/i);
  });
});

describe('validateSubset', () => {
  it('accepts normal and non-Latin text, and spaces', () => {
    expect(validateSubset('Hello 世界 ✓')).toBeNull();
  });
  it('rejects control characters', () => {
    expect(validateSubset('a\u0000b')).toMatch(/control/i);
    expect(validateSubset('a\tb')).toMatch(/control/i);
    expect(validateSubset('a\u007fb')).toMatch(/control/i);
  });
  it('caps the length', () => {
    expect(validateSubset('a'.repeat(SUBSET_MAX))).toBeNull();
    expect(validateSubset('a'.repeat(SUBSET_MAX + 1))).toMatch(/at most/);
  });
  it('has a printable basic Latin preset within the cap', () => {
    expect(BASIC_LATIN).toHaveLength(95);
    expect(validateSubset(BASIC_LATIN)).toBeNull();
  });
});

describe('detectOutline', () => {
  it('reads sfnt versions', () => {
    expect(detectOutline(new Uint8Array(u32(0x00010000)))).toBe('ttf');
    expect(detectOutline(new Uint8Array(ascii('true')))).toBe('ttf');
    expect(detectOutline(new Uint8Array(ascii('OTTO')))).toBe('otf');
  });
  it('reads the flavor inside WOFF and WOFF2', () => {
    expect(detectOutline(new Uint8Array([...ascii('wOFF'), ...ascii('OTTO')]))).toBe('otf');
    expect(detectOutline(new Uint8Array([...ascii('wOF2'), ...u32(0x00010000)]))).toBe('ttf');
  });
  it('returns null for anything else', () => {
    expect(detectOutline(new Uint8Array(ascii('hello world')))).toBeNull();
    expect(detectOutline(new Uint8Array([1, 2]))).toBeNull();
  });
});

describe('fontSizeDelta', () => {
  it('describes smaller, larger and equal', () => {
    expect(fontSizeDelta(1000, 250)).toBe(-75);
    expect(fontSizeDelta(1000, 1500)).toBe(50);
    expect(fontSizeDelta(0, 10)).toBe(0);
  });
});

describe('dedupeNames', () => {
  it('numbers repeated names and leaves others alone', () => {
    expect(dedupeNames(['a.woff2', 'b.woff2', 'a.woff2', 'A.woff2'])).toEqual(['a.woff2', 'b.woff2', 'a-2.woff2', 'A-3.woff2']);
  });
});
