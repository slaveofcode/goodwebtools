// Reverse & Loop Video. Playing backwards needs frames in the wrong order, so
// the part is decoded in short windows from the end to the start: only one
// window of frames is ever in memory. ffmpeg (the fallback) has to hold every
// raw frame at once, so it gets a much lower limit.
import type { EncodeProgress } from './encode.lib';
import { runFFmpeg } from './encode.lib';
import { aacBitrate } from './mb-media.lib';
import { MediaInputError } from './run-media.lib';
import { samplePlanes } from './audio-fx.lib';
import type { TimeRange } from './video-overlay.lib';

export type ReverseMode = 'reverse' | 'boomerang' | 'loop';
export type Pass = 'forward' | 'back';
export const MAX_PART_SEC = 60;
export const MAX_OUTPUT_SEC = 300;
export const MAX_REPEATS = 10;

/** The clip is too big for ffmpeg to reverse in memory. */
export class ReverseTooBigError extends Error {}

export function passes(mode: ReverseMode, repeats: number): Pass[] {
  const n = Math.min(MAX_REPEATS, Math.max(1, Math.floor(repeats) || 1));
  const one: Pass[] = mode === 'reverse' ? ['back'] : mode === 'loop' ? ['forward'] : ['forward', 'back'];
  return Array.from({ length: n }, () => one).flat();
}

/** When a source frame shows in the output, for a pass that begins at `offset`. */
export function passTime(pass: Pass, seg: TimeRange, ts: number, dur: number, offset: number): { at: number; dur: number } {
  const a = Math.max(seg.start, ts), b = Math.min(seg.end, ts + dur);
  return { at: offset + (pass === 'back' ? seg.end - b : a - seg.start), dur: Math.max(0, b - a) };
}

/** Pieces of the part, last first, each holding at most `budget` bytes of decoded frames. */
export function windowsBack(seg: TimeRange, w: number, h: number, fps: number, budget: number): [number, number][] {
  const frames = Math.max(2, Math.floor(budget / (w * h * 4)));
  const len = frames / Math.max(1, fps);
  const out: [number, number][] = [];
  for (let end = seg.end; end > seg.start + 1e-6;) {
    let from = end - len;
    if (from < seg.start + 1e-3) from = seg.start;
    out.push([from, end]);
    end = from;
  }
  return out;
}

export function reversed(x: Float32Array): Float32Array { return x.slice().reverse(); }

export function checkReverse(seg: TimeRange, mode: ReverseMode, repeats: number): 'empty' | 'too-long' | 'output-too-long' | null {
  const len = seg.end - seg.start;
  if (!(len > 0.05)) return 'empty';
  if (len > MAX_PART_SEC + 0.05) return 'too-long';
  if (len * passes(mode, repeats).length > MAX_OUTPUT_SEC + 0.05) return 'output-too-long';
  return null;
}

/** Whether ffmpeg.wasm can hold the whole part as raw 4:2:0 frames (at 30 fps). */
export const compatFits = (w: number, h: number, seconds: number) => w * h * 1.5 * 30 * seconds < 700e6;

/** ffmpeg arguments for one round (repeats are joined afterwards by copying). */
export function ffmpegReverseArgs(seg: TimeRange, mode: ReverseMode, sound: boolean): string[] {
  const even = 'crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p';
  const vf = mode === 'reverse' ? `${even},reverse` : mode === 'loop' ? even : `${even},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0`;
  const af = mode === 'reverse' ? 'areverse' : mode === 'loop' ? 'anull' : 'asplit[a][b];[b]areverse[r];[a][r]concat=n=2:v=0:a=1';
  return ['-ss', String(seg.start), '-t', String(Math.round((seg.end - seg.start) * 1000) / 1000), '-i', 'in', '-vf', vf,
    ...(sound ? ['-af', af, '-c:a', 'aac', '-b:a', '128k'] : ['-an']),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-movflags', '+faststart', 'out.mp4'];
}

export function reverseName(name: string, mode: ReverseMode): string {
  return `${name.replace(/\.[^.]+$/, '') || 'video'}-${mode === 'reverse' ? 'reversed' : mode === 'loop' ? 'looped' : 'boomerang'}.mp4`;
}

export interface ReverseOptions { seg: TimeRange; mode: ReverseMode; repeats: number; sound: boolean }

export async function ffmpegReverse(file: Blob, o: ReverseOptions, size: { w: number; h: number }, onProgress?: EncodeProgress): Promise<Blob> {
  if (o.mode !== 'loop' && !compatFits(size.w, size.h, o.seg.end - o.seg.start)) throw new ReverseTooBigError('reverse-too-big');
  const mime = { name: 'out.mp4', mime: 'video/mp4' };
  const round = await runFFmpeg({ in: file }, ffmpegReverseArgs(o.seg, o.mode, o.sound), mime, onProgress);
  const n = passes(o.mode, o.repeats).length / passes(o.mode, 1).length;
  return n === 1 ? round : runFFmpeg({ round }, ['-stream_loop', String(n - 1), '-i', 'round', '-c', 'copy', '-movflags', '+faststart', 'out.mp4'], mime);
}

// ── Browser side ────────────────────────────────────────────────────────────

const abortError = () => new DOMException('Cancelled', 'AbortError');
type Mb = typeof import('mediabunny');

/** The part's sound, exactly as long as the part. */
async function partSound(mb: Mb, input: InstanceType<Mb['Input']>, seg: TimeRange, signal?: AbortSignal): Promise<{ planes: Float32Array[]; rate: number } | null> {
  const track = await input.getPrimaryAudioTrack();
  if (!track) return null;
  if (!(await track.canDecode())) throw new Error('mb-cannot-decode');
  let out: { planes: Float32Array[]; rate: number } | null = null;
  for await (const s of new mb.AudioSampleSink(track).samples(seg.start, seg.end)) {
    if (signal?.aborted) { s.close(); throw abortError(); }
    const planes = samplePlanes(s).slice(0, 2);
    out ??= { rate: s.sampleRate, planes: planes.map(() => new Float32Array(Math.max(1, Math.round((seg.end - seg.start) * s.sampleRate)))) };
    const at = Math.round((s.timestamp - seg.start) * out.rate);
    out.planes.forEach((dst, c) => {
      const src = planes[c] ?? planes[0];
      const from = Math.max(0, -at), n = Math.min(src.length - from, dst.length - at - from);
      if (n > 0) dst.set(src.subarray(from, from + n), at + from);
    });
    s.close();
  }
  return out;
}

export async function mbReverse(file: Blob, o: ReverseOptions, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const { SparseFileWriter } = await import('./sparse-writer.lib');
  const { isMobileDevice } = await import('./run-media.lib');
  const mb = await loadMediabunny();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new MediaInputError('no-video');
    if (!(await track.canDecode())) throw new Error('mb-cannot-decode');
    const first = await track.getFirstTimestamp();
    const seg = { start: Math.max(o.seg.start, first), end: Math.min(o.seg.end, await track.computeDuration()) };
    if (seg.end - seg.start < 0.02) throw new MediaInputError('empty-part');
    const w = Math.max(2, Math.floor((await track.getDisplayWidth()) / 2) * 2), h = Math.max(2, Math.floor((await track.getDisplayHeight()) / 2) * 2);
    const fps = Math.min(240, Math.max(1, (await track.computePacketStats(100)).averagePacketRate || 30));
    const sound = o.sound ? await partSound(mb, input, seg, signal) : null;
    if (sound) await ensureAudioEncoder('aac');

    const writer = new SparseFileWriter();
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target: new mb.StreamTarget(new WritableStream({ write(c) { writer.write(c.data, c.position); } })) });
    const vOut = new mb.VideoSampleSource({ codec: 'avc', bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(vOut);
    const aOut = sound ? new mb.AudioSampleSource({ codec: 'aac', bitrate: aacBitrate(160_000, sound.planes.length) }) : null;
    if (aOut) output.addAudioTrack(aOut);
    await output.start();

    const list = passes(o.mode, o.repeats);
    const len = seg.end - seg.start, total = len * list.length;
    const sink = new mb.VideoSampleSink(track);
    const pool: (OffscreenCanvas | HTMLCanvasElement)[] = [];
    const canvasAt = (i: number) => (pool[i] ??= typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
    const emit = async (canvas: OffscreenCanvas | HTMLCanvasElement, t: { at: number; dur: number }) => {
      if (signal?.aborted) throw abortError();
      if (t.dur <= 0) return;
      const s = new mb.VideoSample(canvas, { timestamp: t.at, duration: t.dur });
      try { await vOut.add(s); } finally { s.close(); }
      onProgress?.(Math.min(0.99, (t.at + t.dur) / total));
    };
    const paint = (s: { draw: InstanceType<Mb['VideoSample']>['draw'] }, i: number) => {
      const c = canvasAt(i);
      s.draw(c.getContext('2d') as CanvasRenderingContext2D, 0, 0, w, h);
      return c;
    };
    const writeSound = async (pass: Pass, offset: number) => {
      if (!sound || !aOut) return;
      const { rate } = sound;
      const planes = pass === 'back' ? sound.planes.map(reversed) : sound.planes;
      const n = planes[0].length;
      for (let i = 0; i < n; i += rate) {
        const k = Math.min(rate, n - i);
        const data = new Float32Array(k * planes.length);
        planes.forEach((p, c) => data.set(p.subarray(i, i + k), c * k));
        const s = new mb.AudioSample({ data, format: 'f32-planar', numberOfChannels: planes.length, sampleRate: rate, timestamp: offset + i / rate });
        try { await aOut.add(s); } finally { s.close(); }
      }
    };
    try {
      for (const [k, pass] of list.entries()) {
        const offset = k * len;
        await writeSound(pass, offset);
        if (pass === 'forward') {
          for await (const s of sink.samples(seg.start, seg.end)) {
            const t = passTime('forward', seg, s.timestamp, s.duration, offset);
            const c = paint(s, 0);
            s.close();
            await emit(c, t);
          }
          continue;
        }
        const budget = (isMobileDevice() ? 120 : 300) * 1e6;
        for (const [from, to] of windowsBack(seg, w, h, fps, budget)) {
          const times: { at: number; dur: number }[] = [];
          for await (const s of sink.samples(from, to)) {
            if (signal?.aborted) { s.close(); throw abortError(); }
            // The frame already showing when the window opens belongs to the window before it.
            if (s.timestamp >= from - 1e-6 || from === seg.start) {
              paint(s, times.length);
              times.push(passTime('back', seg, s.timestamp, s.duration, offset));
            }
            s.close();
          }
          for (let i = times.length - 1; i >= 0; i--) await emit(pool[i], times[i]);
        }
      }
      vOut.close();
      aOut?.close();
      await output.finalize();
    } catch (e) {
      await output.cancel().catch(() => {});
      throw e;
    }
    if (writer.size === 0) throw new Error('mb-empty');
    onProgress?.(1);
    return writer.toBlob('video/mp4');
  } finally {
    input.dispose?.();
  }
}
