import { describe, it, expect } from 'vitest';
import { SIZE_PRESETS, timeline, frameAt, fitRect, decodeSize, ffmpegSlideshowArgs, frameCount } from './slideshow.lib';

describe('SIZE_PRESETS', () => {
  it('has Story, square and landscape sizes', () => {
    expect(SIZE_PRESETS.map(p => [p.id, p.width, p.height])).toEqual([['story', 1080, 1920], ['square', 1080, 1080], ['landscape', 1920, 1080]]);
  });
});

describe('timeline', () => {
  it('plays photos back to back without a transition', () => {
    expect(timeline([3, 2, 4], 'none', 1)).toEqual({ starts: [0, 3, 5], overlaps: [0, 0], total: 9 });
  });
  it('overlaps neighbours by the crossfade length', () => {
    expect(timeline([3, 2, 4], 'crossfade', 1)).toEqual({ starts: [0, 2, 3], overlaps: [1, 1], total: 7 });
  });
  it('never crossfades longer than half a photo', () => {
    expect(timeline([1, 4], 'crossfade', 2).overlaps).toEqual([0.5]);
  });
});

describe('frameAt', () => {
  const tl = timeline([3, 2, 4], 'crossfade', 1);
  it('shows one photo outside transitions', () => {
    expect(frameAt(0.5, tl)).toEqual({ a: 0, b: null, mix: 0 });
    expect(frameAt(4.5, tl)).toEqual({ a: 2, b: null, mix: 0 }); // after the second crossfade
    expect(frameAt(100, tl)).toEqual({ a: 2, b: null, mix: 0 });
  });
  it('blends during a crossfade', () => {
    const f = frameAt(2.5, tl);
    expect(f.a).toBe(0);
    expect(f.b).toBe(1);
    expect(f.mix).toBeCloseTo(0.5);
  });
  it('without a transition switches at the boundary', () => {
    const t2 = timeline([1, 1], 'none', 0);
    expect(frameAt(0.99, t2).a).toBe(0);
    expect(frameAt(1, t2).a).toBe(1);
  });
});

describe('frameCount', () => {
  it('rounds the total to whole frames', () => {
    expect(frameCount(7, 30)).toBe(210);
    expect(frameCount(0.01, 30)).toBe(1);
  });
});

describe('fitRect', () => {
  it('contains a landscape photo in a portrait frame', () => {
    expect(fitRect(2000, 1000, 1080, 1920, 'contain')).toEqual({ x: 0, y: 690, w: 1080, h: 540 });
  });
  it('covers by cropping the long side', () => {
    expect(fitRect(2000, 1000, 1080, 1920, 'cover')).toEqual({ x: -1380, y: 0, w: 3840, h: 1920 });
  });
});

describe('decodeSize', () => {
  it('decodes a big photo only as large as it will be drawn', () => {
    expect(decodeSize(4000, 3000, 1080, 1080, 'contain')).toEqual({ width: 1080, height: 810 });
    expect(decodeSize(4000, 3000, 1080, 1080, 'cover')).toEqual({ width: 1440, height: 1080 });
  });
  it('never upscales a small photo', () => {
    expect(decodeSize(400, 300, 1080, 1080, 'contain')).toEqual({ width: 400, height: 300 });
  });
});

describe('ffmpegSlideshowArgs', () => {
  it('loops each pre-composed photo for its duration and concatenates', () => {
    const args = ffmpegSlideshowArgs([2, 3], 'none', 1, { width: 1080, height: 1080, fps: 30, music: false });
    expect(args.slice(0, 16)).toEqual(['-loop', '1', '-framerate', '30', '-t', '2', '-i', 'img0.jpg', '-loop', '1', '-framerate', '30', '-t', '3', '-i', 'img1.jpg']);
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain('[0:v]scale=1080:1080,setsar=1,format=yuv420p[v0]');
    expect(graph).toContain('[v0][v1]concat=n=2:v=1:a=0[vout]');
    expect(args).toContain('-an');
    expect(args.slice(-1)).toEqual(['out.mp4']);
  });
  it('chains xfade at each photo start and fades the music', () => {
    const args = ffmpegSlideshowArgs([3, 2, 4], 'crossfade', 1, { width: 1080, height: 1920, fps: 30, music: true });
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain('[v0][v1]xfade=transition=fade:duration=1:offset=2[x1]');
    expect(graph).toContain('[x1][v2]xfade=transition=fade:duration=1:offset=3[vout]');
    expect(args.join(' ')).toContain('-stream_loop -1 -i music');
    expect(graph).toContain('[3:a]atrim=0:7,asetpts=PTS-STARTPTS,afade=t=in:d=0.5,afade=t=out:st=5:d=2[aout]');
    expect(args.join(' ')).toContain('-c:a aac');
    expect(args.join(' ')).toContain('-t 7');
  });
});
