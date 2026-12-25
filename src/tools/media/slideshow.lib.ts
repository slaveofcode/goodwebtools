// Photo to Video (Slideshow): photos shown one after another (optionally
// crossfading), fitted into a fixed output size, with optional background
// music trimmed and faded to the video's length. Encoded to H.264 + AAC MP4 on
// mediabunny (WebCodecs) with ffmpeg.wasm as the fallback.
import type { EncodeProgress } from './encode.lib';

export type Transition = 'none' | 'crossfade';
export type FitMode = 'contain' | 'cover';
export interface SizePreset { id: 'story' | 'square' | 'landscape'; width: number; height: number }

export const SIZE_PRESETS: SizePreset[] = [
  { id: 'story', width: 1080, height: 1920 },
  { id: 'square', width: 1080, height: 1080 },
  { id: 'landscape', width: 1920, height: 1080 },
];
export const FPS = 30;
export const MUSIC_FADE_IN = 0.5;
export const MUSIC_FADE_OUT = 2;

export interface Timeline { starts: number[]; overlaps: number[]; total: number }

/** When each photo starts, how long neighbours overlap, and the video's length. */
export function timeline(durations: number[], transition: Transition, seconds: number): Timeline {
  const starts: number[] = [];
  const overlaps: number[] = [];
  let t = 0;
  durations.forEach((d, i) => {
    if (i > 0) {
      const o = transition === 'crossfade' ? Math.max(0, Math.min(seconds, durations[i - 1] / 2, d / 2)) : 0;
      overlaps.push(o);
      t -= o;
    }
    starts.push(t);
    t += d;
  });
  return { starts, overlaps, total: Math.max(0, t) };
}

/** Which photo(s) to draw at time `t`: `b` fades in over `a` by `mix` (0–1). */
export function frameAt(t: number, tl: Timeline): { a: number; b: number | null; mix: number } {
  let i = 0;
  while (i + 1 < tl.starts.length && tl.starts[i + 1] <= t) i++;
  if (i > 0 && tl.overlaps[i - 1] > 0 && t < tl.starts[i] + tl.overlaps[i - 1]) {
    return { a: i - 1, b: i, mix: (t - tl.starts[i]) / tl.overlaps[i - 1] };
  }
  return { a: i, b: null, mix: 0 };
}

export const frameCount = (total: number, fps: number) => Math.max(1, Math.round(total * fps));

/** Where a sw×sh photo goes in a dw×dh frame: whole photo (contain) or filling it (cover). */
export function fitRect(sw: number, sh: number, dw: number, dh: number, mode: FitMode): { x: number; y: number; w: number; h: number } {
  const s = mode === 'cover' ? Math.max(dw / sw, dh / sh) : Math.min(dw / sw, dh / sh);
  const w = Math.round(sw * s), h = Math.round(sh * s);
  return { x: Math.round((dw - w) / 2), y: Math.round((dh - h) / 2), w, h };
}

/** Size to decode a photo at: as drawn, never larger than the photo itself (keeps memory sane). */
export function decodeSize(sw: number, sh: number, dw: number, dh: number, mode: FitMode): { width: number; height: number } {
  const s = Math.min(1, mode === 'cover' ? Math.max(dw / sw, dh / sh) : Math.min(dw / sw, dh / sh));
  return { width: Math.max(1, Math.round(sw * s)), height: Math.max(1, Math.round(sh * s)) };
}

const num = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * ffmpeg arguments for the compatibility path. Inputs are pre-composed frames
 * img0.jpg… (already W×H) and, with music, `music`.
 */
export function ffmpegSlideshowArgs(durations: number[], transition: Transition, seconds: number, o: { width: number; height: number; fps: number; music: boolean }): string[] {
  const tl = timeline(durations, transition, seconds);
  const n = durations.length;
  const inputs = durations.flatMap((d, i) => ['-loop', '1', '-framerate', String(o.fps), '-t', num(d), '-i', `img${i}.jpg`]);
  const parts = durations.map((_, i) => `[${i}:v]scale=${o.width}:${o.height},setsar=1,format=yuv420p[v${i}]`);
  if (n === 1) parts.push('[v0]null[vout]');
  else if (transition === 'crossfade' && tl.overlaps.some(x => x > 0)) {
    let prev = '[v0]';
    for (let i = 1; i < n; i++) {
      const label = i === n - 1 ? '[vout]' : `[x${i}]`;
      parts.push(`${prev}[v${i}]xfade=transition=fade:duration=${num(Math.max(tl.overlaps[i - 1], 0.001))}:offset=${num(tl.starts[i])}${label}`);
      prev = label;
    }
  } else parts.push(`${durations.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0[vout]`);
  const audio: string[] = [];
  if (o.music) {
    inputs.push('-stream_loop', '-1', '-i', 'music');
    const out = Math.max(0, tl.total - MUSIC_FADE_OUT);
    parts.push(`[${n}:a]atrim=0:${num(tl.total)},asetpts=PTS-STARTPTS,afade=t=in:d=${MUSIC_FADE_IN},afade=t=out:st=${num(out)}:d=${MUSIC_FADE_OUT}[aout]`);
    audio.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '160k');
  } else audio.push('-an');
  return [...inputs, '-filter_complex', parts.join(';'), '-map', '[vout]', ...audio,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(o.fps), '-t', num(tl.total), '-movflags', '+faststart', 'out.mp4'];
}

// ── Browser side ────────────────────────────────────────────────────────────

export interface SlideInput { file: Blob; durationSec: number }
export interface SlideshowOptions { width: number; height: number; fit: FitMode; transition: Transition; transitionSec: number; music: Blob | null }

type Canvas2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
const abortError = () => new DOMException('Cancelled', 'AbortError');

function makeCanvas(w: number, h: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** Decode a photo downscaled to the size it will be drawn at (EXIF orientation applied). */
async function decodePhoto(file: Blob, W: number, H: number, fit: FitMode): Promise<ImageBitmap> {
  const probe = await createImageBitmap(file);
  const { width, height } = decodeSize(probe.width, probe.height, W, H, fit);
  if (width === probe.width && height === probe.height) return probe;
  probe.close();
  return createImageBitmap(file, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
}

/** One slide as a finished W×H frame: the photo fitted, with a blurred copy behind it for "contain". */
export async function composeSlide(file: Blob, W: number, H: number, fit: FitMode): Promise<OffscreenCanvas | HTMLCanvasElement> {
  const img = await decodePhoto(file, W, H, fit);
  const canvas = makeCanvas(W, H);
  const ctx = canvas.getContext('2d') as Canvas2D;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (fit === 'contain') {
    // Blur by shrinking a cover-fitted copy to a few pixels and stretching it back (works in every browser).
    const small = makeCanvas(32, Math.max(1, Math.round((32 * H) / W)));
    const sctx = small.getContext('2d') as Canvas2D;
    const c = fitRect(img.width, img.height, small.width, small.height, 'cover');
    sctx.drawImage(img, c.x, c.y, c.w, c.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(0, 0, W, H);
  }
  const r = fitRect(img.width, img.height, W, H, fit);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  img.close();
  return canvas;
}

/** Background music as `seconds` of 48 kHz stereo: looped if short, faded in and out. */
async function musicBuffer(mb: typeof import('mediabunny'), file: Blob, seconds: number, signal?: AbortSignal): Promise<AudioBuffer> {
  const rate = 48_000;
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  let decoded: AudioBuffer;
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('mb-no-audio');
    if (!(await track.canDecode())) throw new Error('mb-cannot-decode');
    const start = await track.getFirstTimestamp();
    const length = Math.min(await input.computeDuration(), seconds);
    const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(length * rate)), rate);
    for await (const s of new mb.AudioSampleSink(track).samples(start, start + length)) {
      if (signal?.aborted) { s.close(); throw abortError(); }
      const src = ctx.createBufferSource();
      src.buffer = s.toAudioBuffer();
      src.connect(ctx.destination);
      src.start(Math.max(0, s.timestamp - start));
      s.close();
    }
    decoded = await ctx.startRendering();
  } finally {
    input.dispose?.();
  }
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(seconds * rate)), rate);
  const src = ctx.createBufferSource();
  src.buffer = decoded;
  src.loop = decoded.duration < seconds - 0.05;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, 0);
  gain.gain.linearRampToValueAtTime(1, Math.min(MUSIC_FADE_IN, seconds / 2));
  gain.gain.setValueAtTime(1, Math.max(MUSIC_FADE_IN, seconds - MUSIC_FADE_OUT));
  gain.gain.linearRampToValueAtTime(0, seconds);
  src.connect(gain).connect(ctx.destination);
  src.start(0);
  return ctx.startRendering();
}

/** Render the slideshow on mediabunny: canvas frames → H.264, music → AAC. */
export async function mbSlideshow(slides: SlideInput[], o: SlideshowOptions, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const { SparseFileWriter } = await import('./sparse-writer.lib');
  const mb = await loadMediabunny();
  if (o.music) await ensureAudioEncoder('aac');
  const tl = timeline(slides.map(s => s.durationSec), o.transition, o.transitionSec);
  const frame = document.createElement('canvas');
  frame.width = o.width; frame.height = o.height;
  const ctx = frame.getContext('2d')!;
  const writer = new SparseFileWriter();
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target: new mb.StreamTarget(new WritableStream({ write(c) { writer.write(c.data, c.position); } })) });
  const video = new mb.CanvasSource(frame, { codec: 'avc', bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = o.music ? new mb.AudioBufferSource({ codec: 'aac', bitrate: 160_000 }) : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();
  // At most two slides are alive at a time (the one showing and the one fading in).
  const cache = new Map<number, OffscreenCanvas | HTMLCanvasElement>();
  const slide = async (i: number) => {
    let c = cache.get(i);
    if (!c) {
      c = await composeSlide(slides[i].file, o.width, o.height, o.fit);
      cache.set(i, c);
    }
    for (const k of [...cache.keys()]) if (k < i - 1) cache.delete(k);
    return c;
  };
  try {
    if (audio && o.music) await audio.add(await musicBuffer(mb, o.music, tl.total, signal));
    const frames = frameCount(tl.total, FPS);
    for (let f = 0; f < frames; f++) {
      if (signal?.aborted) throw abortError();
      const { a, b, mix } = frameAt(f / FPS, tl);
      ctx.globalAlpha = 1;
      ctx.drawImage(await slide(a), 0, 0);
      if (b !== null) {
        ctx.globalAlpha = mix;
        ctx.drawImage(await slide(b), 0, 0);
        ctx.globalAlpha = 1;
      }
      await video.add(f / FPS, 1 / FPS);
      onProgress?.(Math.min(0.99, (f + 1) / frames));
    }
    video.close();
    audio?.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  if (writer.size === 0) throw new Error('mb-empty');
  onProgress?.(1);
  return writer.toBlob('video/mp4');
}

/** Pre-composed JPEG frames for the ffmpeg path. */
export async function composeJpegs(slides: SlideInput[], o: SlideshowOptions): Promise<Blob[]> {
  const out: Blob[] = [];
  for (const s of slides) {
    const c = await composeSlide(s.file, o.width, o.height, o.fit);
    out.push(c instanceof HTMLCanvasElement
      ? await new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.92))
      : await c.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
  }
  return out;
}

export function slideshowName(firstName: string): string {
  return `${firstName.replace(/\.[^.]+$/, '') || 'photos'}-slideshow.mp4`;
}
