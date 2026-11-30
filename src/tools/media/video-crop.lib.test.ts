import { describe, it, expect } from 'vitest';
import { defaultCrop, clampCrop, ffmpegCropArgs, ASPECTS } from './video-crop.lib';

describe('defaultCrop', () => {
  it('centres the largest 9:16 box in a landscape video', () => {
    expect(defaultCrop('9:16', 1920, 1080)).toEqual({ left: 656, top: 0, width: 608, height: 1080 });
  });
  it('centres the largest square', () => {
    expect(defaultCrop('1:1', 640, 360)).toEqual({ left: 140, top: 0, width: 360, height: 360 });
  });
  it('keeps the whole frame for "free"', () => {
    expect(defaultCrop('free', 640, 360)).toEqual({ left: 0, top: 0, width: 640, height: 360 });
  });
  it('fits 16:9 inside a portrait video', () => {
    expect(defaultCrop('16:9', 1080, 1920)).toEqual({ left: 0, top: 656, width: 1080, height: 608 });
  });
  it('offers the social formats', () => {
    expect(ASPECTS.map(a => a.id)).toEqual(['free', '9:16', '1:1', '4:5', '16:9']);
  });
});

describe('clampCrop', () => {
  it('keeps the box inside the frame, on even pixels, at least 16 px', () => {
    expect(clampCrop({ left: -10, top: 5.4, width: 2000, height: 3 }, 640, 360)).toEqual({ left: 0, top: 4, width: 640, height: 16 });
    expect(clampCrop({ left: 630, top: 350, width: 100, height: 100 }, 640, 360)).toEqual({ left: 540, top: 260, width: 100, height: 100 });
  });
});

describe('ffmpegCropArgs', () => {
  it('crops with the crop filter and keeps the audio', () => {
    expect(ffmpegCropArgs({ left: 656, top: 0, width: 608, height: 1080 })).toEqual(
      ['-vf', 'crop=608:1080:656:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k']);
  });
});
