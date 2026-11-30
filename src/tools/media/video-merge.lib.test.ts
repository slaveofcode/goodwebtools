import { describe, it, expect } from 'vitest';
import { copyCompatible, mergeContainer, ffmpegMergeArgs, type ClipInfo } from './video-merge.lib';

const clip = (o: Partial<ClipInfo> = {}): ClipInfo => ({
  durationSec: 3, video: { codec: 'avc', width: 640, height: 360, rotation: 0, config: 'AAEC' }, audio: { codec: 'aac', sampleRate: 48000, channels: 2, config: 'EhA=' }, ...o,
});

describe('copyCompatible — can the clips be joined without re-encoding?', () => {
  it('yes when every clip has the same video and audio format', () => {
    expect(copyCompatible([clip(), clip()])).toBe(true);
  });
  it('no when the size, codec, rotation or encoder settings differ', () => {
    expect(copyCompatible([clip(), clip({ video: { codec: 'avc', width: 1280, height: 720, rotation: 0, config: 'AAEC' } })])).toBe(false);
    expect(copyCompatible([clip(), clip({ video: { codec: 'hevc', width: 640, height: 360, rotation: 0, config: 'AAEC' } })])).toBe(false);
    expect(copyCompatible([clip(), clip({ video: { codec: 'avc', width: 640, height: 360, rotation: 90, config: 'AAEC' } })])).toBe(false);
    expect(copyCompatible([clip(), clip({ video: { codec: 'avc', width: 640, height: 360, rotation: 0, config: 'ZZZZ' } })])).toBe(false);
  });
  it('no when one clip has sound and another doesn’t, or the sound differs', () => {
    expect(copyCompatible([clip(), clip({ audio: null })])).toBe(false);
    expect(copyCompatible([clip(), clip({ audio: { codec: 'aac', sampleRate: 44100, channels: 2, config: 'EhA=' } })])).toBe(false);
  });
  it('needs at least two clips with video', () => {
    expect(copyCompatible([clip()])).toBe(false);
    expect(copyCompatible([clip({ video: null }), clip({ video: null })])).toBe(false);
  });
});

describe('mergeContainer', () => {
  it('keeps WebM for VP8/VP9/AV1 with Opus or no audio, MP4 otherwise', () => {
    expect(mergeContainer('vp9', 'opus')).toBe('webm');
    expect(mergeContainer('av1', null)).toBe('webm');
    expect(mergeContainer('vp9', 'aac')).toBe('mp4');
    expect(mergeContainer('avc', 'aac')).toBe('mp4');
  });
});

describe('ffmpegMergeArgs', () => {
  it('scales every clip into the first one’s frame and joins video and audio', () => {
    const a = ffmpegMergeArgs([clip(), clip({ video: { codec: 'avc', width: 1280, height: 720, rotation: 0, config: '' } })], 640, 360);
    expect(a.slice(0, 4)).toEqual(['-i', 'in0', '-i', 'in1']);
    const graph = a[a.indexOf('-filter_complex') + 1];
    expect(graph).toContain('[0:v]scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v0]');
    expect(graph).toContain('[v0][a0][v1][a1]concat=n=2:v=1:a=1[v][a]');
    expect(a.at(-1)).toBe('out.mp4');
  });
  it('fills a silent clip with silence so the sound stays in sync', () => {
    const a = ffmpegMergeArgs([clip(), clip({ audio: null, durationSec: 2 })], 640, 360);
    expect(a).toEqual(expect.arrayContaining(['-f', 'lavfi', '-t', '2', '-i', 'anullsrc=r=48000:cl=stereo']));
  });
  it('leaves sound out when no clip has any', () => {
    const a = ffmpegMergeArgs([clip({ audio: null }), clip({ audio: null })], 640, 360);
    expect(a[a.indexOf('-filter_complex') + 1]).toContain('concat=n=2:v=1:a=0[v]');
  });
});
