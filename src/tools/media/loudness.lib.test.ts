import { describe, it, expect } from 'vitest';
import { GainLimiter, LoudnessMeter, dbToGain, ffmpegVolumeArgs, planGain, volumeName, volumeTarget } from './loudness.lib';

const RATE = 48_000;
const sine = (hz: number, sec: number, amp: number, rate = RATE) => Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));
const measure = (x: Float32Array[], rate = RATE) => { const m = new LoudnessMeter(rate, x.length); for (let i = 0; i < x[0].length; i += 1000) m.push(x.map(c => c.subarray(i, i + 1000))); return m.result(); };
const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('LoudnessMeter (ITU-R BS.1770 / EBU R128)', () => {
  // EBU Tech 3341 case 1 and 2: a 1 kHz stereo sine at -23 dBFS reads -23 LUFS, at -33 dBFS -33 LUFS.
  it.each([[-23], [-33]])('reads a stereo 1 kHz sine at %i dBFS as that many LUFS', (db) => {
    const x = sine(1000, 5, 10 ** (db / 20));
    expect(Math.abs(measure([x, x]).lufs - db)).toBeLessThan(0.1);
  });
  it('is right at 44.1 kHz too, and a mono file is 3 LU lower', () => {
    const x = sine(1000, 5, 10 ** (-23 / 20), 44_100);
    expect(Math.abs(measure([x, x], 44_100).lufs + 23)).toBeLessThan(0.1);
    expect(Math.abs(measure([x], 44_100).lufs + 26.01)).toBeLessThan(0.1);
  });
  it('ignores silence around the sound (gating)', () => {
    const x = new Float32Array(RATE * 20);
    x.set(sine(1000, 5, 10 ** (-23 / 20)), RATE * 5);
    // Blocks half in the silence still count a little; without gating it would read -29.
    expect(Math.abs(measure([x, x]).lufs + 23)).toBeLessThan(0.3);
  });
  it('gives the peak, and no loudness for silence or nothing', () => {
    expect(measure([sine(1000, 1, 0.5)]).peakDb).toBeCloseTo(-6.02, 1);
    expect(measure([new Float32Array(RATE)])).toEqual({ lufs: -Infinity, peakDb: -Infinity });
    expect(new LoudnessMeter(RATE, 1).result().lufs).toBe(-Infinity);
  });
  it('still measures a clip shorter than one 400 ms block', () => {
    const x = sine(1000, 0.2, 0.1);
    expect(measure([x, x]).lufs).toBeGreaterThan(-30);
  });
});

describe('GainLimiter', () => {
  const run = (x: Float32Array, gainDb: number, chunk = 512) => {
    const g = new GainLimiter(RATE, 1, dbToGain(gainDb), dbToGain(-1));
    const parts: Float32Array[] = [];
    for (let i = 0; i < x.length; i += chunk) parts.push(g.push([x.subarray(i, i + chunk)])[0]);
    parts.push(g.flush()[0]);
    const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  };
  it('is a plain gain while nothing reaches the ceiling, sample for sample', () => {
    const x = sine(440, 0.5, 0.1), y = run(x, 6);
    expect(y.length).toBe(x.length);
    for (let i = 0; i < x.length; i += 101) expect(y[i]).toBeCloseTo(x[i] * 1.9953, 4);
  });
  it('never goes over the ceiling, even for a sudden click', () => {
    const x = sine(200, 0.5, 0.4);
    x[12_000] = 0.99;
    const y = run(x, 20);
    expect(peak(y)).toBeLessThanOrEqual(dbToGain(-1) + 1e-6);
    expect(peak(y)).toBeGreaterThan(0.8);
  });
  it('lets go again after a loud part', () => {
    const x = new Float32Array(RATE * 2);
    x.set(sine(440, 0.5, 0.9), 0);
    x.set(sine(440, 1.5, 0.05), RATE / 2);
    const y = run(x, 12);
    expect(peak(y.subarray(RATE * 1.7, RATE * 1.9))).toBeCloseTo(0.05 * dbToGain(12), 2);
  });
});

describe('planGain', () => {
  it('boosts by the amount asked', () => { expect(planGain({ mode: 'boost', boostDb: 9, targetLufs: -14 }, { lufs: -30, peakDb: -12 })).toBe(9); });
  it('brings the loudness to the target, up or down', () => {
    expect(planGain({ mode: 'normalize', boostDb: 0, targetLufs: -14 }, { lufs: -24, peakDb: -12 })).toBe(10);
    expect(planGain({ mode: 'normalize', boostDb: 0, targetLufs: -16 }, { lufs: -8, peakDb: 0 })).toBe(-8);
  });
  it('leaves silence alone and caps what is nearly silent', () => {
    expect(planGain({ mode: 'normalize', boostDb: 0, targetLufs: -14 }, { lufs: -Infinity, peakDb: -Infinity })).toBe(0);
    expect(planGain({ mode: 'normalize', boostDb: 0, targetLufs: -14 }, { lufs: -65, peakDb: -50 })).toBe(40);
  });
});

it('volumeTarget keeps a video a video and turns audio into the chosen format', () => {
  expect(volumeTarget('mp4', true, 'mp3')).toEqual({ ext: 'mp4', codec: 'aac' });
  expect(volumeTarget('webm', true, 'mp3')).toEqual({ ext: 'webm', codec: 'opus' });
  expect(volumeTarget('avi', true, 'mp3')).toEqual({ ext: 'mp4', codec: 'aac' });
  expect(volumeTarget('flac', false, 'wav')).toEqual({ ext: 'wav', codec: 'pcm-s16' });
});

it('ffmpegVolumeArgs copies the picture and limits the sound', () => {
  const v = ffmpegVolumeArgs({ mode: 'boost', boostDb: 6, targetLufs: -14 }, { ext: 'mp4', codec: 'aac' }, true).join(' ');
  expect(v).toContain('-c:v copy');
  expect(v).toContain('volume=6dB,alimiter=');
  const n = ffmpegVolumeArgs({ mode: 'normalize', boostDb: 0, targetLufs: -16 }, { ext: 'mp3', codec: 'mp3' }, false).join(' ');
  expect(n).toContain('loudnorm=I=-16:TP=-1');
  expect(n).toContain('-vn');
});

it('names the file', () => { expect(volumeName('talk.m4a', 'normalize', 'mp3')).toBe('talk-normalized.mp3'); expect(volumeName('a.b.mp4', 'boost', 'mp4')).toBe('a.b-louder.mp4'); });
