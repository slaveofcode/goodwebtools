import { describe, it, expect } from 'vitest';
import { decodeGif, encodeGif } from './gif.lib';
import { delayTicks, frameOrder, gifSize, MAX_PIXELS, place } from './gif-maker.lib';

describe('gifSize', () => {
  it('follows the first picture or a fixed shape; the longest side is what was asked', () => {
    expect(gifSize('first', 480, 4000, 3000, 5)).toEqual({ width: 480, height: 360, capped: false });
    expect(gifSize('first', 480, 3000, 4000, 5)).toEqual({ width: 360, height: 480, capped: false });
    expect(gifSize('1:1', 300, 4000, 3000, 5)).toEqual({ width: 300, height: 300, capped: false });
    expect(gifSize('9:16', 640, 10, 10, 5)).toEqual({ width: 360, height: 640, capped: false });
  });
  it('gets smaller when there are so many frames that memory would run out', () => {
    const s = gifSize('1:1', 1000, 1, 1, 300);
    expect(s.capped).toBe(true); expect(s.width * s.height * 300).toBeLessThanOrEqual(MAX_PIXELS);
  });
  it('never becomes zero', () => expect(gifSize('first', 480, 10000, 1, 2).height).toBe(1));
});

describe('place', () => {
  it('contain, cover and stretch', () => {
    expect(place('contain', 200, 100, 100, 100)).toEqual({ x: 0, y: 25, w: 100, h: 50 });
    expect(place('cover', 200, 100, 100, 100)).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    expect(place('stretch', 200, 100, 100, 100)).toEqual({ x: 0, y: 0, w: 100, h: 100 });
  });
});

describe('order and time', () => {
  it('there and back does not repeat the ends', () => {
    expect(frameOrder(4, false)).toEqual([0, 1, 2, 3]);
    expect(frameOrder(4, true)).toEqual([0, 1, 2, 3, 2, 1]);
    expect(frameOrder(2, true)).toEqual([0, 1]); expect(frameOrder(1, true)).toEqual([0]); expect(frameOrder(0, true)).toEqual([]);
  });
  it('seconds become hundredths, inside what browsers play', () => {
    expect(delayTicks(0.5)).toBe(50); expect(delayTicks(0.001)).toBe(2); expect(delayTicks(1e9)).toBe(6000); expect(delayTicks(NaN)).toBe(50); expect(delayTicks(-3)).toBe(50);
  });
});

it('a GIF built from two pictures keeps order, time and loops', () => {
  const solid = (r: number, g: number, b: number) => new Uint8ClampedArray(8 * 6 * 4).map((_, i) => [r, g, b, 255][i % 4]);
  const gif = decodeGif(encodeGif([{ data: solid(255, 0, 0), delay: 50 }, { data: solid(0, 0, 255), delay: 120 }], { width: 8, height: 6, plays: 3, colors: 256, lossy: 0 }));
  expect([gif.width, gif.height, gif.plays]).toEqual([8, 6, 3]); expect(gif.frames.map(f => f.delay)).toEqual([50, 120]);
});
