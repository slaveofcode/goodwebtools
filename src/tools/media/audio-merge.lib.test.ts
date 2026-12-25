import { describe, it, expect } from 'vitest';
import { parseMp3Header, mp3CopyCompatible, stripMp3, concatMp3, Joiner, mergedDuration, ffmpegAudioMergeArgs, outputName } from './audio-merge.lib';

/** One MPEG-1 Layer III frame: 128 kbps, 44.1 kHz (417 bytes), stereo or mono. */
function frame(mono = false, fill = 0x11, tag = '') {
  const f = new Uint8Array(417).fill(fill);
  f.set([0xff, 0xfb, 0x90, mono ? 0xc0 : 0x00]);
  if (tag) f.set(new TextEncoder().encode(tag), 36);
  return f;
}
/** MPEG-2 Layer III, 64 kbps, 22.05 kHz: 72 * 64000 / 22050 = 208 bytes. */
function frameMpeg2() {
  const f = new Uint8Array(208).fill(0x22);
  f.set([0xff, 0xf3, 0x80, 0x00]);
  return f;
}
function id3v2(size: number) {
  const h = new Uint8Array(10 + size);
  h.set([0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 0x7f, (size >> 14) & 0x7f, (size >> 7) & 0x7f, size & 0x7f]);
  return h;
}
function id3v1() {
  const t = new Uint8Array(128);
  t.set([0x54, 0x41, 0x47]);
  return t;
}
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

describe('parseMp3Header', () => {
  it('reads the first frame after an ID3v2 tag', () => {
    expect(parseMp3Header(cat(id3v2(300), frame(), frame()))).toEqual({ version: 1, layer: 3, sampleRate: 44100, channels: 2, bitrateKbps: 128, offset: 310, frameLength: 417 });
  });
  it('reads mono and MPEG-2 files', () => {
    expect(parseMp3Header(frame(true))?.channels).toBe(1);
    expect(parseMp3Header(cat(frameMpeg2(), frameMpeg2()))).toMatchObject({ version: 2, sampleRate: 22050, bitrateKbps: 64, frameLength: 208 });
  });
  it('returns null for something that is not an MP3', () => {
    expect(parseMp3Header(new TextEncoder().encode('RIFF....WAVEfmt '))).toBeNull();
  });
});

describe('mp3CopyCompatible', () => {
  const a = parseMp3Header(frame())!;
  it('accepts MP3s with the same rate and channels, whatever the bitrate', () => {
    expect(mp3CopyCompatible([a, { ...a, bitrateKbps: 320 }])).toBe(true);
  });
  it('refuses mixed rates, channels, a non-MP3 or a single file', () => {
    expect(mp3CopyCompatible([a, { ...a, sampleRate: 48000 }])).toBe(false);
    expect(mp3CopyCompatible([a, { ...a, channels: 1 }])).toBe(false);
    expect(mp3CopyCompatible([a, null])).toBe(false);
    expect(mp3CopyCompatible([a])).toBe(false);
  });
});

describe('stripMp3 / concatMp3', () => {
  it('drops ID3 tags and the Xing/Info frame, keeps the audio frames', () => {
    const audio = cat(frame(false, 0x33), frame(false, 0x44));
    const out = stripMp3(cat(id3v2(50), frame(false, 0, 'Xing'), audio, id3v1()));
    expect(out).toEqual(audio);
  });
  it('joins stripped files one after another', () => {
    const a = cat(id3v2(20), frame(false, 0x01));
    const b = cat(frame(false, 0, 'Info'), frame(false, 0x02), id3v1());
    expect(concatMp3([a, b])).toEqual(cat(frame(false, 0x01), frame(false, 0x02)));
  });
});

const ch = (n: number, v: number) => new Float32Array(n).fill(v);
const flat = (chunks: Float32Array[][], c = 0) => chunks.flatMap(k => Array.from(k[c]));

describe('Joiner', () => {
  it('plays files back to back', () => {
    const j = new Joiner(10, 2, { kind: 'none', seconds: 0 });
    const out = [...j.push([ch(3, 1), ch(3, 1)]), ...j.push([ch(2, 2), ch(2, 2)]), ...j.end()];
    expect(flat(out)).toEqual([1, 1, 1, 2, 2]);
    expect(flat(out, 1)).toEqual([1, 1, 1, 2, 2]);
  });
  it('puts silence between files', () => {
    const j = new Joiner(10, 1, { kind: 'gap', seconds: 0.2 });
    const out = [...j.push([ch(2, 1)]), ...j.push([ch(2, 2)]), ...j.end()];
    expect(flat(out)).toEqual([1, 1, 0, 0, 2, 2]);
  });
  it('crossfades the end of one file into the start of the next', () => {
    const j = new Joiner(10, 1, { kind: 'crossfade', seconds: 0.2 });
    const out = flat([...j.push([ch(6, 1)]), ...j.push([ch(6, 0)]), ...j.end()]);
    expect(out).toHaveLength(10); // 6 + 6 − 2 overlapping samples
    expect(out.slice(0, 4)).toEqual([1, 1, 1, 1]);
    expect(out[4]).toBeGreaterThan(out[5]); // fading out
    expect(out[5]).toBeGreaterThan(0);
    expect(out.slice(6)).toEqual([0, 0, 0, 0]);
  });
  it('matches mergedDuration when a middle track is short', () => {
    const j = new Joiner(10, 1, { kind: 'crossfade', seconds: 1 });
    const out = flat([...j.push([ch(30, 1)]), ...j.push([ch(20, 1)]), ...j.push([ch(20, 1)]), ...j.end()]);
    expect(out).toHaveLength(mergedDuration([3, 2, 2], { kind: 'crossfade', seconds: 1 }) * 10);
  });
  it('never overlaps more than half of a short file', () => {
    const j = new Joiner(10, 1, { kind: 'crossfade', seconds: 5 });
    const out = flat([...j.push([ch(4, 1)]), ...j.push([ch(4, 1)]), ...j.end()]);
    expect(out).toHaveLength(6);
  });
});

describe('mergedDuration', () => {
  it('adds gaps and subtracts crossfades', () => {
    expect(mergedDuration([10, 20, 30], { kind: 'none', seconds: 0 })).toBe(60);
    expect(mergedDuration([10, 20, 30], { kind: 'gap', seconds: 2 })).toBe(64);
    expect(mergedDuration([10, 20, 30], { kind: 'crossfade', seconds: 3 })).toBe(54);
    expect(mergedDuration([2, 20], { kind: 'crossfade', seconds: 3 })).toBe(21);
  });
});

describe('ffmpegAudioMergeArgs', () => {
  it('concatenates normalised inputs to MP3 at the chosen bitrate', () => {
    const args = ffmpegAudioMergeArgs([5, 6], { kind: 'none', seconds: 0 }, { ext: 'mp3', kbps: 192 });
    expect(args.slice(0, 4)).toEqual(['-i', 'in0', '-i', 'in1']);
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain('[0:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo[a0]');
    expect(graph).toContain('[a0][a1]concat=n=2:v=0:a=1[out]');
    expect(args.slice(-5)).toEqual(['-c:a', 'libmp3lame', '-b:a', '192k', 'out.mp3']);
  });
  it('adds silent inputs for gaps', () => {
    const args = ffmpegAudioMergeArgs([5, 6, 7], { kind: 'gap', seconds: 1.5 }, { ext: 'wav', kbps: 0 });
    expect(args.join(' ')).toContain('-f lavfi -t 1.5 -i anullsrc=r=44100:cl=stereo');
    expect(args[args.indexOf('-filter_complex') + 1]).toContain('[a0][3:a][a1][4:a][a2]concat=n=5:v=0:a=1[out]');
    expect(args.slice(-3)).toEqual(['-c:a', 'pcm_s16le', 'out.wav']);
  });
  it('chains crossfades, clamped to half of the shorter neighbour', () => {
    const args = ffmpegAudioMergeArgs([4, 10, 10], { kind: 'crossfade', seconds: 3 }, { ext: 'm4a', kbps: 128 });
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain('[a0][a1]acrossfade=d=2[x1]');
    expect(graph).toContain('[x1][a2]acrossfade=d=3[out]');
    expect(args.slice(-5)).toEqual(['-c:a', 'aac', '-b:a', '128k', 'out.m4a']);
  });
});

describe('outputName', () => {
  it('names the result after the first file', () => {
    expect(outputName('My Song.flac', 'mp3')).toBe('My Song-merged.mp3');
    expect(outputName('', 'wav')).toBe('audio-merged.wav');
  });
});
