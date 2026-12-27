import { describe, it, expect } from 'vitest';
import { outputType, stem, uniqueName } from './batch.lib';

describe('batch names', () => {
  it('numbers files with the same name', () => {
    const used = new Set<string>();
    expect(['a.png', 'a.png', 'a.png', 'b'].map(n => uniqueName(n, used))).toEqual(['a.png', 'a (2).png', 'a (3).png', 'b']);
  });
  it('takes the extension off', () => {
    expect(stem('foto liburan.v2.JPG')).toBe('foto liburan.v2'); expect(stem('.hidden')).toBe('.hidden'); expect(stem('x')).toBe('x');
  });
  it('keeps JPG, WebP and PNG, everything else becomes PNG', () => {
    expect(outputType('same', 'image/jpeg')).toEqual({ mime: 'image/jpeg', ext: 'jpg' });
    expect(outputType('same', 'image/webp').ext).toBe('webp');
    expect(outputType('same', 'image/bmp').ext).toBe('png');
    expect(outputType('same', 'image/heic').ext).toBe('jpg'); // a photo: PNG would be many times bigger
    expect(outputType('jpg', 'image/png').mime).toBe('image/jpeg');
  });
});
