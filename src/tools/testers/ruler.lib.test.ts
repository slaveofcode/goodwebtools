import { describe, it, expect } from 'vitest';
import { ticks, cssPerMm, deviceFromDiagonal, angleAt, REFERENCES, inchText } from './ruler.lib';

describe('scale', () => {
  it('keeps the real size when the browser zooms', () => {
    // 8 device pixels per mm: 4 CSS pixels at 200 %, 8 at 100 %.
    expect(cssPerMm(8, 2)).toBe(4);
    expect(cssPerMm(8, 1)).toBe(8);
  });
  it('works from the diagonal of the screen', () => {
    // 24 inch Full HD is 91.79 PPI, so 3.614 px per mm.
    expect(deviceFromDiagonal(1920, 1080, 24, 1)).toBeCloseTo(3.614, 3);
    expect(deviceFromDiagonal(960, 540, 24, 2)).toBeCloseTo(3.614, 3);
    expect(deviceFromDiagonal(1920, 1080, 0, 1)).toBeNull();
  });
  it('knows the sizes of a bank card and of coins', () => {
    expect(REFERENCES.card).toMatchObject({ width: 85.6, height: 53.98 }); // ISO/IEC 7810 ID-1
    expect(REFERENCES.rp1000.width).toBe(24.1);
    expect(REFERENCES.rp500.width).toBe(27.2);
  });
});

describe('ticks', () => {
  it('centimetres', () => {
    const t = ticks(41, 4, 'cm'); // 10.25 mm
    expect(t).toHaveLength(11);
    expect(t[0]).toEqual({ at: 0, size: 2, label: '0' });
    expect(t[1]).toEqual({ at: 4, size: 0 });
    expect(t[5]).toEqual({ at: 20, size: 1 });
    expect(t[10]).toEqual({ at: 40, size: 2, label: '1' });
  });
  it('inches in sixteenths', () => {
    const t = ticks(102, 4, 'in'); // 25.5 mm
    expect(t).toHaveLength(17);
    expect(t[16]).toMatchObject({ size: 2, label: '1' });
    expect(t[16].at).toBeCloseTo(101.6);
    expect(t[8].size).toBe(1);
    expect(t[4].size).toBe(0.6);
    expect(t[1].size).toBe(0);
  });
  it('nothing for impossible sizes, and never endless', () => {
    expect(ticks(-1, 4, 'cm')).toEqual([]);
    expect(ticks(100, 0, 'cm')).toEqual([]);
    expect(ticks(1e9, 1, 'cm').length).toBeLessThanOrEqual(5001);
  });
});

describe('readings', () => {
  it('inches as a fraction', () => {
    expect(inchText(25.4)).toBe('1');
    expect(inchText(38.1)).toBe('1 1/2');
    expect(inchText(4.7625)).toBe('3/16');
    expect(inchText(0)).toBe('0');
    expect(inchText(25.3)).toBe('1');
  });
  it('angle from the right-hand side, upwards, kept between 0 and 180', () => {
    expect(angleAt(0, 0, 10, 0)).toBe(0);
    expect(angleAt(0, 0, 0, -10)).toBe(90);
    expect(angleAt(0, 0, -10, -10)).toBe(135);
    expect(angleAt(0, 0, -10, 0)).toBe(180);
    expect(angleAt(0, 0, 10, 5)).toBe(0);
    expect(angleAt(0, 0, -10, 5)).toBe(180);
  });
});
