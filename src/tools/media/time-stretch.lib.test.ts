import { describe, it, expect } from 'vitest';
import { TimeStretch, Resampler, TempoPitch, semitonesToRatio } from './time-stretch.lib';

const RATE = 44_100;
const sine = (hz: number, sec: number, rate = RATE) => Float32Array.from({ length: Math.round(sec * rate) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));

/** Run a processor over `x` in chunks of `chunk` samples and join what comes out. */
function run(p: { push(c: Float32Array[]): Float32Array[]; flush(): Float32Array[] }, x: Float32Array[], chunk = 1024): Float32Array[] {
  const parts: Float32Array[][] = [];
  for (let o = 0; o < x[0].length; o += chunk) parts.push(p.push(x.map(c => c.subarray(o, o + chunk))));
  parts.push(p.flush());
  return x.map((_, c) => {
    const out = new Float32Array(parts.reduce((s, q) => s + q[c].length, 0));
    let at = 0;
    for (const q of parts) { out.set(q[c], at); at += q[c].length; }
    return out;
  });
}

/** Frequency from upward zero crossings in the middle of a signal. */
function pitchOf(x: Float32Array, rate = RATE): number {
  const a = Math.floor(x.length * 0.2), b = Math.floor(x.length * 0.8);
  let first = -1, last = -1, n = 0;
  for (let i = a + 1; i < b; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) {
      const at = i - 1 + -x[i - 1] / (x[i] - x[i - 1]);
      if (first < 0) first = at; else n++;
      last = at;
    }
  }
  return (n * rate) / (last - first);
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

describe('semitonesToRatio', () => {
  it('an octave doubles the frequency, a fifth is about 1.498', () => {
    expect(semitonesToRatio(12)).toBeCloseTo(2, 10);
    expect(semitonesToRatio(-12)).toBeCloseTo(0.5, 10);
    expect(semitonesToRatio(7)).toBeCloseTo(1.4983, 4);
  });
});

describe('TimeStretch', () => {
  it('leaves the sound untouched at 1×', () => {
    const x = sine(440, 1);
    const [y] = run(new TimeStretch(RATE, 1, 1), [x]);
    expect(y.length).toBe(x.length);
    for (let i = 0; i < x.length; i += 97) expect(Math.abs(y[i] - x[i])).toBeLessThan(1e-6);
  });
  it.each([[0.25], [0.5], [0.8], [1.5], [2], [4]])('changes the length by %f× and keeps the pitch', (tempo) => {
    const x = sine(440, 2);
    const [y] = run(new TimeStretch(RATE, 1, tempo), [x]);
    expect(y.length).toBe(Math.round(x.length / tempo));
    expect(Math.abs(pitchOf(y) - 440)).toBeLessThan(3);
    expect(rms(y)).toBeCloseTo(rms(x), 1);
  });
  it('gives the same result whatever the chunk size', () => {
    const x = sine(300, 0.7);
    const [a] = run(new TimeStretch(RATE, 1, 1.3), [x], 333);
    const [b] = run(new TimeStretch(RATE, 1, 1.3), [x], x.length);
    expect(a.length).toBe(b.length);
    for (let i = 0; i < a.length; i += 53) expect(a[i]).toBeCloseTo(b[i], 6);
  });
  it('keeps stereo channels apart', () => {
    const [l, r] = run(new TimeStretch(RATE, 2, 1.5), [sine(440, 1), new Float32Array(RATE)]);
    expect(rms(l)).toBeGreaterThan(0.3);
    expect(rms(r)).toBe(0);
  });
  it('copes with a clip shorter than one window and with nothing at all', () => {
    expect(run(new TimeStretch(RATE, 1, 0.5), [new Float32Array(10).fill(0.1)])[0].length).toBe(20);
    expect(new TimeStretch(RATE, 1, 2).flush()[0].length).toBe(0);
  });
});

describe('Resampler', () => {
  it.each([[0.5], [1.5], [2]])('read at %f× moves pitch and length together', (ratio) => {
    const x = sine(500, 1);
    const [y] = run(new Resampler(1, ratio), [x], 777);
    expect(Math.abs(y.length - x.length / ratio)).toBeLessThanOrEqual(1);
    expect(Math.abs(pitchOf(y) - 500 * ratio)).toBeLessThan(2);
    expect(rms(y)).toBeCloseTo(rms(x), 1);
  });
  it('filters what would alias', () => {
    const [y] = run(new Resampler(1, 2), [sine(15_000, 0.5)]);
    expect(rms(y)).toBeLessThan(0.02);
  });
});

describe('TempoPitch', () => {
  it.each([[1, 12, 880], [1, -12, 220], [1.5, 0, 440], [0.75, 7, 659.26], [2, -5, 329.63]])('tempo %f and %i semitones are independent', (tempo, semis, hz) => {
    const x = sine(440, 2);
    const [y] = run(new TempoPitch(RATE, 1, tempo, semis), [x]);
    expect(Math.abs(y.length - x.length / tempo)).toBeLessThanOrEqual(2);
    expect(Math.abs(pitchOf(y) - hz)).toBeLessThan(hz * 0.01);
  });
});
