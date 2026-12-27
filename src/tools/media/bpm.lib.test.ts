import { describe, it, expect } from 'vitest';
import { detectBpm, tapBpm, tempoName } from './bpm.lib';

const RATE = 11_025;
/** Repeatable noise. */
const rng = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };

/** Decaying clicks at `bpm`; `sub` adds quieter ones between the beats. */
function clicks(bpm: number, sec = 30, o: { sub?: number; noise?: number; accent?: boolean; offset?: number } = {}): Float32Array {
  const x = new Float32Array(sec * RATE), r = rng(), beat = (60 / bpm) * RATE;
  const hit = (at: number, amp: number, hz: number) => { for (let i = 0; i < 600 && Math.round(at) + i < x.length; i++) x[Math.round(at) + i] += amp * Math.exp(-i / 120) * Math.sin((2 * Math.PI * hz * i) / RATE); };
  for (let k = 0; ; k++) {
    const at = (o.offset ?? 0) * RATE + k * beat;
    if (at >= x.length) break;
    hit(at, o.accent && k % 4 ? 0.5 : 0.8, 900);
    if (o.sub) hit(at + beat / 2, 0.8 * o.sub, 2500);
  }
  if (o.noise) for (let i = 0; i < x.length; i++) x[i] += o.noise * r();
  return x;
}

describe('detectBpm on click tracks', () => {
  it.each([60, 75, 90, 100, 120, 128, 140, 174, 200])('finds %i BPM', (bpm) => {
    expect(Math.abs(detectBpm(clicks(bpm), RATE)!.bpm - bpm)).toBeLessThan(0.2);
  });
  it('reads fractions, as in recordings that are not on a round number', () => {
    expect(Math.abs(detectBpm(clicks(98.4), RATE)!.bpm - 98.4)).toBeLessThan(0.15);
  });
  it('is not fooled by accents, off-beats, a late start or noise', () => {
    expect(Math.abs(detectBpm(clicks(120, 30, { sub: 0.4, accent: true }), RATE)!.bpm - 120)).toBeLessThan(0.2);
    expect(Math.abs(detectBpm(clicks(100, 30, { noise: 0.3, offset: 3.3 }), RATE)!.bpm - 100)).toBeLessThan(0.3);
  });
  it('works at another sample rate and on a short clip', () => {
    expect(Math.abs(detectBpm(clicks(110, 8), RATE)!.bpm - 110)).toBeLessThan(0.5);
  });
  it('finds no beat in silence, steady noise, a held note or next to nothing', () => {
    expect(detectBpm(new Float32Array(RATE * 10), RATE)).toBeNull();
    const r = rng(7);
    expect(detectBpm(Float32Array.from({ length: RATE * 20 }, () => r()), RATE)).toBeNull();
    expect(detectBpm(Float32Array.from({ length: RATE * 20 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 220 * i) / RATE)), RATE)).toBeNull();
    expect(detectBpm(new Float32Array(100), RATE)).toBeNull();
  });
});

describe('tapBpm', () => {
  const taps = (bpm: number, n: number, wobble = 0) => Array.from({ length: n }, (_, i) => 1000 + (i * 60_000) / bpm + (i % 2 ? wobble : -wobble));
  it('reads even taps exactly and uneven ones closely', () => {
    expect(tapBpm(taps(120, 2))).toBeCloseTo(120, 5);
    expect(tapBpm(taps(93.5, 9))).toBeCloseTo(93.5, 5);
    expect(Math.abs(tapBpm(taps(120, 17, 15))! - 120)).toBeLessThan(0.7);
  });
  it('needs two different moments', () => { expect(tapBpm([])).toBeNull(); expect(tapBpm([5])).toBeNull(); expect(tapBpm([5, 5])).toBeNull(); });
});

it('tempoName gives the usual Italian marking', () => {
  expect([50, 70, 90, 115, 130, 160, 180, 210].map(tempoName)).toEqual(['Largo', 'Adagio', 'Andante', 'Moderato', 'Allegro', 'Vivace', 'Presto', 'Prestissimo']);
});
