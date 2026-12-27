// Runs a sound processor (time-stretch, limiter…) over the samples of a
// mediabunny conversion: planar floats in, contiguous samples out, and the
// processor's tail written before the track ends.
import { joinPlanes, type PcmProcessor, type Planes } from './time-stretch.lib';

export interface SampleInit { data: Float32Array; format: 'f32-planar'; numberOfChannels: number; sampleRate: number; timestamp: number }
export interface SampleLike {
  numberOfFrames: number; numberOfChannels: number; sampleRate: number; timestamp: number;
  copyTo(dest: Float32Array, o: { planeIndex: number; format: 'f32-planar' }): void;
}
export type MakeProcessor = (rate: number, channels: number) => PcmProcessor;

/** A sample's channels as floats. */
export function samplePlanes(s: SampleLike): Planes {
  return Array.from({ length: s.numberOfChannels }, (_, planeIndex) => {
    const p = new Float32Array(s.numberOfFrames);
    s.copyTo(p, { planeIndex, format: 'f32-planar' });
    return p;
  });
}

/** Holes shorter than this are timestamp rounding, not missing sound. */
const GAP_SEC = 0.05;

/**
 * A `process` callback for a conversion's audio track. `endSec` is where the
 * track ends in the conversion's own clock: the processor is flushed there.
 */
export function audioFx<T extends SampleLike>(Sample: new (init: SampleInit) => T, make: MakeProcessor, o: { tempo: number; endSec: number }): (s: SampleLike) => T[] | null {
  let proc: PcmProcessor | null = null;
  let startOut = 0;
  let expected = 0;
  let written = 0;
  let done = false;
  return s => {
    if (done || !s.numberOfFrames) return null;
    const { sampleRate: rate, numberOfChannels: channels } = s;
    const parts: Planes[] = [];
    if (!proc) { proc = make(rate, channels); startOut = s.timestamp / o.tempo; expected = s.timestamp; }
    const hole = s.timestamp - expected;
    if (hole > GAP_SEC) parts.push(proc.push(Array.from({ length: channels }, () => new Float32Array(Math.round(hole * rate)))));
    parts.push(proc.push(samplePlanes(s)));
    expected = s.timestamp + s.numberOfFrames / rate;
    if (expected >= o.endSec - 0.002) { parts.push(proc.flush()); done = true; }
    const frames = parts.reduce((n, p) => n + p[0].length, 0);
    if (!frames) return null;
    const planes = joinPlanes(parts, channels, frames);
    const data = new Float32Array(frames * channels);
    planes.forEach((p, c) => data.set(p, c * frames));
    const out = new Sample({ data, format: 'f32-planar', numberOfChannels: channels, sampleRate: rate, timestamp: startOut + written / rate });
    written += frames;
    return [out];
  };
}

/** Where the audio track ends and what it is, in the clock a conversion of these tracks uses. */
export async function audioTrackEnd(file: Blob, withVideo: boolean): Promise<{ endSec: number; channels: number; sampleRate: number } | null> {
  const { loadMediabunny } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const a = await input.getPrimaryAudioTrack();
    if (!a) return null;
    const v = withVideo ? await input.getPrimaryVideoTrack() : null;
    const start = Math.max(0, Math.min(await a.getFirstTimestamp(), v ? await v.getFirstTimestamp() : Infinity));
    return { endSec: (await a.computeDuration()) - start, channels: await a.getNumberOfChannels(), sampleRate: await a.getSampleRate() };
  } finally {
    input.dispose?.();
  }
}
