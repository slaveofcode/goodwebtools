import { describe, it, expect } from 'vitest';
import { checkReverse, ffmpegReverseArgs, passes, passTime, reverseName, reversed, windowsBack, compatFits } from './video-reverse.lib';

describe('passes', () => {
  it('plays backwards, there and back, or forwards again and again', () => {
    expect(passes('reverse', 1)).toEqual(['back']);
    expect(passes('boomerang', 2)).toEqual(['forward', 'back', 'forward', 'back']);
    expect(passes('loop', 3)).toEqual(['forward', 'forward', 'forward']);
    expect(passes('reverse', 0)).toEqual(['back']);
    expect(passes('reverse', NaN)).toEqual(['back']);
    expect(passes('loop', 99)).toHaveLength(10);
  });
});

describe('passTime', () => {
  const seg = { start: 2, end: 5 };
  it('mirrors a frame inside the part for a backwards pass', () => {
    // The last frame (4.9–5.0) comes first, the first frame (2.0–2.1) last.
    expect(passTime('back', seg, 4.9, 0.1, 0).at).toBeCloseTo(0);
    expect(passTime('back', seg, 2, 0.1, 0).at).toBeCloseTo(2.9);
    expect(passTime('back', seg, 2, 0.1, 3).at).toBeCloseTo(5.9);
  });
  it('shifts it for a forward pass', () => {
    const f = passTime('forward', seg, 2.5, 0.1, 6);
    expect(f.at).toBeCloseTo(6.5); expect(f.dur).toBeCloseTo(0.1);
  });
  it('cuts frames that stick out of the part', () => {
    const f = passTime('back', seg, 1.95, 0.1, 0);
    expect(f.at + f.dur).toBeCloseTo(3);
    expect(f.dur).toBeCloseTo(0.05);
  });
});

describe('windowsBack', () => {
  it('walks from the end to the start in pieces that fit the memory budget', () => {
    // 1920×1080 RGBA is 8.3 MB a frame: 83 MB holds 10 frames, a third of a second at 30 fps.
    const w = windowsBack({ start: 0, end: 1 }, 1920, 1080, 30, 83e6);
    expect(w).toHaveLength(3);
    expect(w[0][1]).toBe(1);
    expect(w[w.length - 1][0]).toBe(0);
    for (let i = 1; i < w.length; i++) expect(w[i][1]).toBe(w[i - 1][0]);
  });
  it('always moves on, even for huge frames', () => {
    expect(windowsBack({ start: 0, end: 1 }, 16_000, 16_000, 30, 1e6).length).toBeLessThanOrEqual(16);
  });
});

it('reversed copies samples backwards', () => {
  expect([...reversed(Float32Array.of(1, 2, 3))]).toEqual([3, 2, 1]);
});

describe('checkReverse', () => {
  it('limits the part and the finished video', () => {
    expect(checkReverse({ start: 0, end: 10 }, 'reverse', 1)).toBeNull();
    expect(checkReverse({ start: 0, end: 61 }, 'reverse', 1)).toBe('too-long');
    expect(checkReverse({ start: 0, end: 60 }, 'boomerang', 5)).toBe('output-too-long');
    expect(checkReverse({ start: 5, end: 5 }, 'reverse', 1)).toBe('empty');
  });
});

it('compatFits guards ffmpeg, which holds every raw frame at once', () => {
  expect(compatFits(640, 360, 20)).toBe(true);
  expect(compatFits(1920, 1080, 20)).toBe(false);
});

describe('ffmpegReverseArgs', () => {
  it('reverses the picture and the sound', () => {
    const a = ffmpegReverseArgs({ start: 1, end: 4 }, 'reverse', true);
    expect(a.slice(0, 6)).toEqual(['-ss', '1', '-t', '3', '-i', 'in']);
    expect(a[a.indexOf('-vf') + 1]).toContain('reverse');
    expect(a[a.indexOf('-af') + 1]).toBe('areverse');
  });
  it('joins forward and backward for a boomerang, and drops the sound on request', () => {
    const a = ffmpegReverseArgs({ start: 0, end: 4 }, 'boomerang', false);
    expect(a[a.indexOf('-vf') + 1]).toContain('concat=n=2:v=1:a=0');
    expect(a).toContain('-an');
  });
});

it('names the result after what was done', () => {
  expect(reverseName('jump.mov', 'boomerang')).toBe('jump-boomerang.mp4');
  expect(reverseName('', 'reverse')).toBe('video-reversed.mp4');
});
