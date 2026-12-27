import { describe, it, expect } from 'vitest';
import { clampSpeed, frameKeeper, ffmpegSpeedArgs, atempoChain, speedName, SPEED_MIN, SPEED_MAX } from './video-speed.lib';

describe('clampSpeed', () => {
  it('stays between 0.25× and 4× and never returns NaN', () => {
    expect(clampSpeed(10)).toBe(SPEED_MAX);
    expect(clampSpeed(0)).toBe(SPEED_MIN);
    expect(clampSpeed(-3)).toBe(SPEED_MIN);
    expect(clampSpeed(NaN)).toBe(1);
    expect(clampSpeed(1.333)).toBe(1.33);
  });
});

describe('frameKeeper', () => {
  it('drops frames so a sped-up video stays at 60 fps or less', () => {
    const keep = frameKeeper(4);
    // 30 fps at 4× would be 120 fps: every other frame goes.
    const kept = Array.from({ length: 120 }, (_, i) => keep(i / 30)).filter(Boolean);
    expect(kept.length).toBe(60);
  });
  it('keeps every frame when slowing down or at normal rates', () => {
    const slow = frameKeeper(0.5), fast = frameKeeper(2);
    expect(Array.from({ length: 60 }, (_, i) => slow(i / 60)).every(Boolean)).toBe(true);
    expect(Array.from({ length: 60 }, (_, i) => fast(i / 30)).every(Boolean)).toBe(true);
  });
});

describe('atempoChain', () => {
  it('splits factors outside 0.5–2, which older ffmpeg refuses', () => {
    expect(atempoChain(1.5)).toEqual(['atempo=1.5']);
    expect(atempoChain(4)).toEqual(['atempo=2', 'atempo=2']);
    expect(atempoChain(3)).toEqual(['atempo=2', 'atempo=1.5']);
    expect(atempoChain(0.25)).toEqual(['atempo=0.5', 'atempo=0.5']);
  });
});

describe('ffmpegSpeedArgs', () => {
  it('keeps the pitch with atempo', () => {
    const a = ffmpegSpeedArgs({ speed: 2, keepPitch: true, mute: false });
    expect(a[a.indexOf('-vf') + 1]).toBe('setpts=PTS/2');
    expect(a[a.indexOf('-af') + 1]).toBe('atempo=2');
  });
  it('moves the pitch by reading at another rate', () => {
    const a = ffmpegSpeedArgs({ speed: 0.5, keepPitch: false, mute: false });
    expect(a[a.indexOf('-af') + 1]).toBe('aresample=48000,asetrate=24000,aresample=48000');
  });
  it('drops the sound when muted', () => {
    const a = ffmpegSpeedArgs({ speed: 2, keepPitch: true, mute: true });
    expect(a).toContain('-an');
    expect(a).not.toContain('-af');
  });
});

it('names the file after its speed', () => {
  expect(speedName('trip.mov', 1.5)).toBe('trip-1.5x.mp4');
  expect(speedName('', 2)).toBe('video-2x.mp4');
});
