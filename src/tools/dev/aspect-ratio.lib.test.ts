import { describe, it, expect } from 'vitest';
import { simplify, nearestCommon, scaleTo, fitInto, screen, parseRatio } from './aspect-ratio.lib';

describe('simplify', () => {
  it('finds the smallest whole numbers', () => {
    expect(simplify(1920, 1080)).toEqual([16, 9]);
    expect(simplify(1080, 1920)).toEqual([9, 16]);
    expect(simplify(1366, 768)).toEqual([683, 384]);
    expect(simplify(2.35, 1)).toEqual([47, 20]);
    expect(simplify(8.5, 11)).toEqual([17, 22]);
    expect(simplify(7, 7)).toEqual([1, 1]);
  });
  it('has no answer for zero, negative or huge nonsense', () => {
    for (const [w, h] of [[0, 1], [1, 0], [-1, 2], [NaN, 1], [Infinity, 1]]) expect(simplify(w, h)).toBeNull();
  });
});

describe('nearestCommon', () => {
  it('names a close standard ratio and how far off it is', () => {
    expect(nearestCommon(1366 / 768)).toMatchObject({ name: '16:9', exact: false });
    expect(nearestCommon(1920 / 1080)).toMatchObject({ name: '16:9', exact: true });
    expect(nearestCommon(3440 / 1440)).toMatchObject({ name: '21:9' }); // sold as 21:9, really 43:18
    expect(nearestCommon(1170 / 2532)).toMatchObject({ name: '9:19.5' });
    expect(nearestCommon(5)).toBeNull();
  });
});

describe('scaleTo and fitInto', () => {
  it('works out the missing side', () => {
    expect(scaleTo([16, 9], { width: 1280 })).toEqual({ width: 1280, height: 720 });
    expect(scaleTo([16, 9], { height: 1080 })).toEqual({ width: 1920, height: 1080 });
    expect(scaleTo([4, 5], { width: 1080 })).toEqual({ width: 1080, height: 1350 });
  });
  it('fits with bars and fills with a crop', () => {
    // A 4:3 picture on a 1920 × 1080 screen: 1440 × 1080 with 240 px bars left and right.
    expect(fitInto(4 / 3, 1920, 1080)).toEqual({ fit: { width: 1440, height: 1080 }, barX: 240, barY: 0, fill: { width: 1920, height: 1440 }, lost: 25 });
    expect(fitInto(16 / 9, 1920, 1080)).toMatchObject({ barX: 0, barY: 0, lost: 0 });
  });
});

describe('screen', () => {
  it('PPI of well-known screens', () => {
    expect(screen(1920, 1080, 24)!.ppi).toBeCloseTo(91.79, 2);
    expect(screen(3840, 2160, 27)!.ppi).toBeCloseTo(163.18, 2);
    expect(screen(2560, 1440, 27)!.ppi).toBeCloseTo(108.79, 2);
  });
  it('size, dot pitch, megapixels and viewing distance', () => {
    const s = screen(1920, 1080, 24)!;
    expect(s.widthCm).toBeCloseTo(53.13, 2);
    expect(s.heightCm).toBeCloseTo(29.89, 2);
    expect(s.pitchMm).toBeCloseTo(0.2767, 4);
    expect(s.megapixels).toBeCloseTo(2.0736, 4);
    // One pixel per arc minute: 3438 / ppi inches.
    expect(s.sharpCm).toBeCloseTo(95.1, 1);
    expect(screen(0, 1080, 24)).toBeNull();
    expect(screen(1920, 1080, 0)).toBeNull();
    expect(screen(1920, 1080, NaN)).toBeNull();
  });
});

describe('parseRatio', () => {
  it('reads what people type', () => {
    expect(['16:9', '16/9', ' 4 x 5 ', '1,85:1', '1.5', '9:19,5', '1920×1080'].map(parseRatio)).toEqual([[16, 9], [16, 9], [4, 5], [1.85, 1], [1.5, 1], [9, 19.5], [1920, 1080]]);
    expect(['', 'a:b', '0:1', '1:0', '-1:2', '1:2:3'].map(parseRatio)).toEqual([null, null, null, null, null, null]);
  });
});
