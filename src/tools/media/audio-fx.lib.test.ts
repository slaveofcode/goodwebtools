import { describe, it, expect } from 'vitest';
import { audioFx, type SampleInit, type SampleLike } from './audio-fx.lib';
import { TempoPitch, type Planes } from './time-stretch.lib';

class FakeSample implements SampleLike {
  numberOfFrames: number; numberOfChannels: number; sampleRate: number; timestamp: number;
  constructor(public init: SampleInit) {
    this.numberOfChannels = init.numberOfChannels; this.sampleRate = init.sampleRate; this.timestamp = init.timestamp;
    this.numberOfFrames = init.data.length / init.numberOfChannels;
  }
  copyTo(dest: Float32Array, o: { planeIndex: number }) { dest.set(this.init.data.subarray(o.planeIndex * this.numberOfFrames, (o.planeIndex + 1) * this.numberOfFrames)); }
}
const block = (ts: number, frames: number, v = 0.25) => new FakeSample({ data: new Float32Array(frames).fill(v), format: 'f32-planar', numberOfChannels: 1, sampleRate: 1000, timestamp: ts });
const passthrough = () => ({ push: (c: Planes) => c.map(x => x.slice()), flush: () => [new Float32Array(0)] });
const collect = (fx: (s: SampleLike) => FakeSample[] | null, input: FakeSample[]) => input.flatMap(s => fx(s) ?? []);

describe('audioFx', () => {
  it('flushes at the end of the track so nothing is lost', () => {
    const out = collect(audioFx(FakeSample, (r, c) => new TempoPitch(r, c, 2, 0), { tempo: 2, endSec: 1 }), Array.from({ length: 10 }, (_, i) => block(i / 10, 100)));
    expect(out.reduce((s, x) => s + x.numberOfFrames, 0)).toBe(500);
    out.reduce((at, x) => { expect(x.timestamp).toBeCloseTo(at, 6); return at + x.numberOfFrames / 1000; }, 0);
  });
  it('starts a late track late, scaled by the speed', () => {
    const out = collect(audioFx(FakeSample, passthrough, { tempo: 2, endSec: 0.6 }), [block(0.5, 100)]);
    expect(out[0].timestamp).toBeCloseTo(0.25, 6);
  });
  it('fills a hole in the input with silence so sound and picture stay together', () => {
    const out = collect(audioFx(FakeSample, passthrough, { tempo: 1, endSec: 0.5 }), [block(0, 100), block(0.3, 100)]);
    expect(out.reduce((s, x) => s + x.numberOfFrames, 0)).toBe(400);
    const all = out.flatMap(x => [...x.init.data]);
    expect(all[150]).toBe(0);
    expect(all[350]).toBeCloseTo(0.25, 6);
  });
  it('drops samples when the processor has nothing ready yet', () => {
    const fx = audioFx(FakeSample, () => ({ push: () => [new Float32Array(0)], flush: () => [new Float32Array(3)] }), { tempo: 1, endSec: 0.2 });
    expect(fx(block(0, 100))).toBeNull();
    expect(fx(block(0.1, 100))?.[0].numberOfFrames).toBe(3);
  });
});
