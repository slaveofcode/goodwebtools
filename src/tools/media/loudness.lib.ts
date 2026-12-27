// Volume Booster & Normalizer: measures loudness the way streaming services do
// (ITU-R BS.1770-4 integrated loudness, gated), then applies one gain with a
// look-ahead limiter so nothing clips.
import type { EncodeProgress } from './encode.lib';
import { audioFx, audioTrackEnd, samplePlanes } from './audio-fx.lib';
import { aacBitrate, convertTo, type OutExt } from './mb-media.lib';
import { MediaInputError } from './run-media.lib';
import type { PcmProcessor, Planes } from './time-stretch.lib';

export const dbToGain = (db: number) => 10 ** (db / 20);
const toDb = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
export const CEILING_DB = -1;
export const BOOST_MAX_DB = 30;
const NORMALIZE_MAX_DB = 40;

export interface Loudness { lufs: number; peakDb: number }
export interface VolumeOptions { mode: 'boost' | 'normalize'; boostDb: number; targetLufs: number }

class Biquad {
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}
  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** The two K-weighting filters of BS.1770, computed for any sample rate. */
function kWeighting(rate: number): [Biquad, Biquad] {
  const k1 = Math.tan((Math.PI * 1681.974450955533) / rate), q1 = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20), vb = vh ** 0.4996667741545416;
  const n1 = 1 + k1 / q1 + k1 * k1;
  const shelf = new Biquad((vh + (vb * k1) / q1 + k1 * k1) / n1, (2 * (k1 * k1 - vh)) / n1, (vh - (vb * k1) / q1 + k1 * k1) / n1, (2 * (k1 * k1 - 1)) / n1, (1 - k1 / q1 + k1 * k1) / n1);
  const k2 = Math.tan((Math.PI * 38.13547087602444) / rate), q2 = 0.5003270373238773;
  const n2 = 1 + k2 / q2 + k2 * k2;
  return [shelf, new Biquad(1, -2, 1, (2 * (k2 * k2 - 1)) / n2, (1 - k2 / q2 + k2 * k2) / n2)];
}

const loudnessOf = (power: number) => (power > 0 ? -0.691 + 10 * Math.log10(power) : -Infinity);

/** Integrated loudness and sample peak of a stream. */
export class LoudnessMeter {
  private readonly filters: [Biquad, Biquad][];
  private readonly step: number;
  /** Power of each finished 100 ms step; blocks are four steps long. */
  private readonly steps: number[] = [];
  private sum = 0;
  private filled = 0;
  private peak = 0;
  constructor(rate: number, private readonly channels: number) {
    this.filters = Array.from({ length: channels }, () => kWeighting(rate));
    this.step = Math.max(1, Math.round(rate / 10));
  }
  push(chunk: Planes): void {
    const n = chunk[0]?.length ?? 0;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < this.channels; c++) {
        const x = chunk[c][i];
        const a = Math.abs(x);
        if (a > this.peak) this.peak = a;
        const y = this.filters[c][1].run(this.filters[c][0].run(x));
        this.sum += y * y;
      }
      if (++this.filled === this.step) { this.steps.push(this.sum / this.step); this.sum = 0; this.filled = 0; }
    }
  }
  result(): Loudness {
    const s = this.steps;
    let blocks: number[] = [];
    for (let i = 0; i + 4 <= s.length; i++) blocks.push((s[i] + s[i + 1] + s[i + 2] + s[i + 3]) / 4);
    if (!blocks.length) {
      // Shorter than one block: use what there is.
      const n = s.length * this.step + this.filled;
      if (n) blocks = [(s.reduce((a, b) => a + b, 0) * this.step + this.sum) / n];
    }
    const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0);
    const loud = blocks.filter(p => loudnessOf(p) > -70);
    const gate = loudnessOf(mean(loud)) - 10;
    return { lufs: loudnessOf(mean(loud.filter(p => loudnessOf(p) > gate))), peakDb: toDb(this.peak) };
  }
}

/** The gain in dB that a file needs. */
export function planGain(o: VolumeOptions, l: Loudness): number {
  if (o.mode === 'boost') return o.boostDb;
  if (!Number.isFinite(l.lufs)) return 0;
  return Math.round(Math.min(NORMALIZE_MAX_DB, o.targetLufs - l.lufs) * 100) / 100;
}

/** Gain with a brick-wall limiter: looks 5 ms ahead, so it turns down before a peak instead of clipping it. */
export class GainLimiter implements PcmProcessor {
  private readonly ahead: number;
  private readonly release: number;
  /** Delayed sound, a ring as long as the look-ahead. */
  private readonly ring: Planes;
  /** Gain wanted by each delayed sample. */
  private readonly want: Float32Array;
  private readonly smooth: Float32Array;
  private smoothSum: number;
  private env = 1;
  private at = 0;
  private seen = 0;
  constructor(rate: number, private readonly channels: number, private readonly gain: number, private readonly ceiling: number) {
    this.ahead = Math.max(1, Math.round(rate * 0.005));
    this.release = 1 - Math.exp(-1 / (rate * 0.12));
    this.ring = Array.from({ length: channels }, () => new Float32Array(this.ahead));
    this.want = new Float32Array(this.ahead + 1).fill(1);
    this.smooth = new Float32Array(this.ahead).fill(1);
    this.smoothSum = this.ahead;
  }

  /** The lowest gain needed in the look-ahead window; scans again only when the old minimum leaves it. */
  private minAt = 0;
  private min = 1;
  private lowest(i: number, value: number): number {
    const n = this.ahead + 1;
    this.want[i % n] = value;
    if (value <= this.min) { this.min = value; this.minAt = i; }
    else if (this.minAt <= i - n) {
      this.min = Infinity;
      for (let j = Math.max(0, i - n + 1); j <= i; j++) if (this.want[j % n] <= this.min) { this.min = this.want[j % n]; this.minAt = j; }
    }
    return this.min;
  }

  private run(chunk: Planes, n: number): Planes {
    const { ahead, channels, gain, ceiling } = this;
    const out = Array.from({ length: channels }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) {
      let peak = 0;
      for (let c = 0; c < channels; c++) { const a = Math.abs(chunk[c]?.[i] ?? 0) * gain; if (a > peak) peak = a; }
      const need = this.lowest(this.seen + i, peak > ceiling ? ceiling / peak : 1);
      // Down at once (the moving average below makes it gradual), up slowly.
      this.env = need < this.env ? need : this.env + (need - this.env) * this.release;
      this.smoothSum += this.env - this.smooth[this.at];
      this.smooth[this.at] = this.env;
      const g = (this.smoothSum / ahead) * gain;
      for (let c = 0; c < channels; c++) {
        const y = this.ring[c][this.at] * g;
        out[c][i] = y > ceiling ? ceiling : y < -ceiling ? -ceiling : y;
        this.ring[c][this.at] = chunk[c]?.[i] ?? 0;
      }
      this.at = (this.at + 1) % ahead;
    }
    const lead = Math.max(0, Math.min(n, ahead - this.seen)); // the delay's empty start
    this.seen += n;
    return lead ? out.map(p => p.subarray(lead)) : out;
  }

  push(chunk: Planes): Planes { return this.run(chunk, chunk[0]?.length ?? 0); }
  flush(): Planes {
    const pending = Math.min(this.seen, this.ahead);
    const tail = this.run([], this.ahead);
    return tail.map(p => p.subarray(p.length - pending));
  }
}

export type AudioExt = 'mp3' | 'm4a' | 'wav';
export interface VolumeTarget { ext: 'mp4' | 'mov' | 'webm' | 'mkv' | AudioExt; codec: 'aac' | 'opus' | 'mp3' | 'pcm-s16' }

export function volumeTarget(inputExt: string, video: boolean, audioExt: AudioExt): VolumeTarget {
  if (!video) return { ext: audioExt, codec: audioExt === 'mp3' ? 'mp3' : audioExt === 'wav' ? 'pcm-s16' : 'aac' };
  if (inputExt === 'webm') return { ext: 'webm', codec: 'opus' };
  return { ext: inputExt === 'mov' || inputExt === 'mkv' ? inputExt : 'mp4', codec: 'aac' };
}

export const MIME: Record<VolumeTarget['ext'], string> = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' };

/** ffmpeg arguments for the compatibility path: `in` → out.<ext>. */
export function ffmpegVolumeArgs(o: VolumeOptions, target: VolumeTarget, video: boolean): string[] {
  const af = o.mode === 'boost'
    ? `volume=${o.boostDb}dB,alimiter=limit=${dbToGain(CEILING_DB).toFixed(3)}:level=0`
    : `loudnorm=I=${o.targetLufs}:TP=${CEILING_DB}:LRA=11,aresample=48000`;
  const codec = { aac: ['-c:a', 'aac', '-b:a', '192k'], opus: ['-c:a', 'libopus', '-b:a', '128k'], mp3: ['-c:a', 'libmp3lame', '-b:a', '192k'], 'pcm-s16': ['-c:a', 'pcm_s16le'] }[target.codec];
  return ['-i', 'in', ...(video ? ['-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy'] : ['-vn']), '-af', af, ...codec, `out.${target.ext}`];
}

export function volumeName(name: string, mode: VolumeOptions['mode'], ext: string): string {
  return `${name.replace(/\.[^.]+$/, '') || 'audio'}-${mode === 'boost' ? 'louder' : 'normalized'}.${ext}`;
}

// ── Browser side ────────────────────────────────────────────────────────────

/** Loudness of a file's sound, and whether it has a picture. */
export async function measureLoudness(file: Blob, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Loudness & { video: boolean; durationSec: number }> {
  const { loadMediabunny } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new MediaInputError('no-audio');
    if (!(await track.canDecode())) throw new Error('mb-cannot-decode');
    const video = !!(await input.getPrimaryVideoTrack());
    const durationSec = await track.computeDuration();
    let meter: LoudnessMeter | null = null;
    let last = performance.now();
    for await (const s of new mb.AudioSampleSink(track).samples()) {
      if (signal?.aborted) { s.close(); throw new DOMException('Cancelled', 'AbortError'); }
      meter ??= new LoudnessMeter(s.sampleRate, s.numberOfChannels);
      meter.push(samplePlanes(s));
      if (durationSec > 0) onProgress?.(Math.min(0.99, s.timestamp / durationSec));
      s.close();
      // Decoding a song is one long burst of work: let the page breathe.
      if (performance.now() - last > 40) { await new Promise(r => setTimeout(r)); last = performance.now(); }
    }
    onProgress?.(1);
    return { ...(meter?.result() ?? { lufs: -Infinity, peakDb: -Infinity }), video, durationSec };
  } finally {
    input.dispose?.();
  }
}

/** Apply `gainDb` with the limiter; a video keeps its picture untouched. */
export async function mbVolume(file: Blob, gainDb: number, target: VolumeTarget, video: boolean, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const track = await audioTrackEnd(file, video);
  if (!track) throw new MediaInputError('no-audio');
  if (target.codec === 'aac' || target.codec === 'mp3') await ensureAudioEncoder(target.codec);
  return convertTo(file, target.ext as OutExt, {
    video: video ? {} : { discard: true },
    audio: {
      codec: target.codec, forceTranscode: true,
      ...(target.codec === 'pcm-s16' ? {} : { bitrate: target.codec === 'aac' ? aacBitrate(192_000, track.channels) : target.codec === 'opus' ? 128_000 : 192_000 }),
      process: audioFx(mb.AudioSample, (rate, ch) => new GainLimiter(rate, ch, dbToGain(gainDb), dbToGain(CEILING_DB)), { tempo: 1, endSec: track.endSec }),
    },
  }, onProgress, signal);
}
