import { describe, it, expect } from 'vitest';
import { dcrawArgs, decodePpm, rawOutName, isRawName } from './raw.lib';

const ascii = (s: string) => [...new TextEncoder().encode(s)];

describe('dcrawArgs', () => {
  it('uses camera white balance and names the PPM after the input', () => {
    expect(dcrawArgs('a.dng', { wb: 'camera' })).toEqual({ args: ['-w', 'a.dng'], outName: 'a.dng.ppm' });
  });
  it('supports auto white balance and half size', () => {
    expect(dcrawArgs('a.dng', { half: true, wb: 'auto' }).args).toEqual(['-a', '-h', 'a.dng']);
  });
});

describe('decodePpm', () => {
  it('decodes a binary P6 into RGBA with opaque alpha', () => {
    const img = decodePpm(new Uint8Array([...ascii('P6\n2 1\n255\n'), 1, 2, 3, 4, 5, 6]));
    expect(img.width).toBe(2);
    expect(img.height).toBe(1);
    expect([...img.data]).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
  });
  it('skips header comments', () => {
    const img = decodePpm(new Uint8Array([...ascii('P6\n# made by dcraw\n1 1\n255\n'), 9, 8, 7]));
    expect([...img.data]).toEqual([9, 8, 7, 255]);
  });
  it('throws on a P3 header', () => {
    expect(() => decodePpm(new Uint8Array(ascii('P3\n1 1\n255\n1 2 3')))).toThrow('Not a PPM image');
  });
  it('throws when the pixel data is truncated', () => {
    expect(() => decodePpm(new Uint8Array([...ascii('P6\n2 2\n255\n'), 1, 2, 3]))).toThrow(/truncated/i);
  });
});

describe('names', () => {
  it('recognises RAW names and swaps the extension', () => {
    expect(isRawName('IMG_0001.CR2')).toBe(true);
    expect(isRawName('photo.jpg')).toBe(false);
    expect(rawOutName('IMG_0001.CR2', 'jpg')).toBe('IMG_0001.jpg');
    expect(rawOutName('a.dng', 'png')).toBe('a.png');
  });
});
