// Merge Audio Files: join tracks one after another, with an optional gap or
// crossfade. MP3s that share a sample rate and channel count are joined by
// copying their frames (instant, lossless). Anything else is decoded, joined
// as 44.1 kHz stereo and encoded to MP3, M4A (AAC) or WAV — on mediabunny
// (WebCodecs) with ffmpeg.wasm as the fallback.
import type { EncodeProgress } from './encode.lib';

export type JoinKind = 'none' | 'gap' | 'crossfade';
export interface Join { kind: JoinKind; seconds: number }
export type AudioOutExt = 'mp3' | 'm4a' | 'wav';
export const MERGE_RATE = 44_100;

export interface Mp3Info {
  version: 1 | 2 | 2.5;
  layer: 1 | 2 | 3;
  sampleRate: number;
  channels: 1 | 2;
  bitrateKbps: number;
  /** Byte offset of the first frame. */
  offset: number;
  frameLength: number;
}

const BITRATES = {
  // [version 1, version 2/2.5] × layer 1..3
  v1: [[0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]],
  v2: [[0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]],
};
const RATES: Record<string, number[]> = { '1': [44100, 48000, 32000], '2': [22050, 24000, 16000], '2.5': [11025, 12000, 8000] };

/** Size of the ID3v2 tag at the start (0 when there is none). */
function id3v2Size(b: Uint8Array): number {
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0;
  const size = ((b[6] & 0x7f) << 21) | ((b[7] & 0x7f) << 14) | ((b[8] & 0x7f) << 7) | (b[9] & 0x7f);
  return 10 + size + (b[5] & 0x10 ? 10 : 0);
}

/** Decode a frame header at `o`, or null. */
function headerAt(b: Uint8Array, o: number): Omit<Mp3Info, 'offset'> | null {
  if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
  const vBits = (b[o + 1] >> 3) & 3, lBits = (b[o + 1] >> 1) & 3;
  if (vBits === 1 || lBits === 0) return null;
  const version = vBits === 3 ? 1 : vBits === 2 ? 2 : 2.5;
  const layer = (4 - lBits) as 1 | 2 | 3;
  const bIdx = b[o + 2] >> 4, rIdx = (b[o + 2] >> 2) & 3, pad = (b[o + 2] >> 1) & 1;
  if (bIdx === 0 || bIdx === 15 || rIdx === 3) return null;
  const bitrateKbps = (version === 1 ? BITRATES.v1 : BITRATES.v2)[layer - 1][bIdx];
  const sampleRate = RATES[String(version)][rIdx];
  const channels = ((b[o + 3] >> 6) & 3) === 3 ? 1 : 2;
  let frameLength: number;
  if (layer === 1) frameLength = (Math.floor((12 * bitrateKbps * 1000) / sampleRate) + pad) * 4;
  else frameLength = Math.floor(((layer === 3 && version !== 1 ? 72 : 144) * bitrateKbps * 1000) / sampleRate) + pad;
  return { version, layer, sampleRate, channels, bitrateKbps, frameLength };
}

/** The first MPEG audio frame of a file (after any ID3v2 tag), or null when it isn't an MP3. */
export function parseMp3Header(bytes: Uint8Array): Mp3Info | null {
  const start = id3v2Size(bytes);
  // Some encoders leave junk before the first frame; accept a header only when the next frame follows it.
  const limit = Math.min(bytes.length - 4, start + 64 * 1024);
  for (let o = start; o <= limit; o++) {
    const h = headerAt(bytes, o);
    if (!h) continue;
    const next = o + h.frameLength;
    if (next + 4 <= bytes.length && !headerAt(bytes, next)) continue;
    return { ...h, offset: o };
  }
  return null;
}

/** Whether every file is an MP3 with the same MPEG version, layer, sample rate and channels. */
export function mp3CopyCompatible(infos: (Mp3Info | null)[]): boolean {
  if (infos.length < 2 || infos.some(i => !i)) return false;
  const [a, ...rest] = infos as Mp3Info[];
  return rest.every(i => i.version === a.version && i.layer === a.layer && i.sampleRate === a.sampleRate && i.channels === a.channels);
}

const hasTagAt = (b: Uint8Array, o: number, tag: string) => tag.split('').every((c, i) => b[o + i] === c.charCodeAt(0));

/** The audio frames of an MP3: without ID3v1/v2 tags or the Xing/Info/VBRI header frame. */
export function stripMp3(bytes: Uint8Array): Uint8Array {
  const info = parseMp3Header(bytes);
  if (!info) return bytes;
  let start = info.offset;
  let end = bytes.length;
  if (end - 128 >= start && hasTagAt(bytes, end - 128, 'TAG')) end -= 128;
  // The VBR header frame describes the file it came from; in a joined file it would lie about the length.
  const scan = Math.min(start + info.frameLength, end) - 4;
  for (let o = start + 4; o < scan && o < start + 64; o++) {
    if (hasTagAt(bytes, o, 'Xing') || hasTagAt(bytes, o, 'Info') || hasTagAt(bytes, o, 'VBRI')) { start += info.frameLength; break; }
  }
  return bytes.subarray(start, end);
}

/** Join MP3 files frame by frame (lossless). */
export function concatMp3(files: Uint8Array[]): Uint8Array {
  const parts = files.map(stripMp3);
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Overlap (seconds) of a crossfade between tracks of length `a` and `b`. */
const overlapOf = (seconds: number, a: number, b: number) => Math.max(0, Math.min(seconds, a / 2, b / 2));

/** Length of the merged result. */
export function mergedDuration(durations: number[], join: Join): number {
  const sum = durations.reduce((s, d) => s + d, 0);
  const joints = Math.max(0, durations.length - 1);
  if (join.kind === 'gap') return sum + joints * Math.max(0, join.seconds);
  if (join.kind === 'crossfade') {
    let total = sum;
    for (let i = 1; i < durations.length; i++) total -= overlapOf(join.seconds, durations[i - 1], durations[i]);
    return total;
  }
  return sum;
}

type Chunk = Float32Array[];

/**
 * Streams tracks (planar channel data at one sample rate) into one: push each
 * track in order, emit what comes back, then emit end(). Only the crossfade
 * tail of the previous track is held, so memory stays at about one track.
 */
export class Joiner {
  private tail: Chunk | null = null;
  private count = 0;
  constructor(private rate: number, private channels: number, private join: Join) {}

  push(track: Chunk): Chunk[] {
    const out: Chunk[] = [];
    const len = track[0]?.length ?? 0;
    const slice = (c: Chunk, a: number, b: number) => c.map(x => x.subarray(a, b));
    let from = 0;
    if (this.count > 0 && this.join.kind === 'gap' && this.join.seconds > 0) {
      const n = Math.round(this.join.seconds * this.rate);
      out.push(Array.from({ length: this.channels }, () => new Float32Array(n)));
    }
    if (this.tail) {
      const tl = this.tail[0].length;
      const ov = Math.min(tl, Math.floor(len / 2));
      if (tl > ov) out.push(slice(this.tail, 0, tl - ov));
      if (ov > 0) {
        const mixed = this.tail.map((t, c) => {
          const m = new Float32Array(ov);
          for (let i = 0; i < ov; i++) {
            const x = ((i + 0.5) / ov) * (Math.PI / 2);
            m[i] = t[tl - ov + i] * Math.cos(x) + track[c][i] * Math.sin(x);
          }
          return m;
        });
        out.push(mixed);
      }
      from = ov;
      this.tail = null;
    }
    let hold = 0;
    if (this.join.kind === 'crossfade') hold = Math.min(Math.round(this.join.seconds * this.rate), Math.floor(len / 2), len - from);
    if (len - hold > from) out.push(slice(track, from, len - hold));
    // Copy the held tail: the caller may reuse the track's buffers.
    if (hold > 0) this.tail = track.map(x => x.slice(len - hold));
    this.count++;
    return out;
  }

  end(): Chunk[] {
    const t = this.tail;
    this.tail = null;
    return t ? [t] : [];
  }
}

/** ffmpeg arguments for the compatibility path: inputs in0…inN-1, result out.<ext>. */
export function ffmpegAudioMergeArgs(durations: number[], join: Join, out: { ext: AudioOutExt; kbps: number }): string[] {
  const n = durations.length;
  const inputs = durations.flatMap((_, i) => ['-i', `in${i}`]);
  const parts = durations.map((_, i) => `[${i}:a]aresample=${MERGE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
  if (join.kind === 'crossfade' && join.seconds > 0 && n > 1) {
    let prev = '[a0]';
    for (let i = 1; i < n; i++) {
      const d = Math.round(overlapOf(join.seconds, durations[i - 1], durations[i]) * 1000) / 1000;
      const label = i === n - 1 ? '[out]' : `[x${i}]`;
      parts.push(`${prev}[a${i}]acrossfade=d=${d}${label}`);
      prev = label;
    }
  } else {
    const seq: string[] = [];
    let silent = n;
    durations.forEach((_, i) => {
      if (i > 0 && join.kind === 'gap' && join.seconds > 0) {
        inputs.push('-f', 'lavfi', '-t', String(join.seconds), '-i', `anullsrc=r=${MERGE_RATE}:cl=stereo`);
        seq.push(`[${silent++}:a]`);
      }
      seq.push(`[a${i}]`);
    });
    parts.push(`${seq.join('')}concat=n=${seq.length}:v=0:a=1[out]`);
  }
  const codec = out.ext === 'wav' ? ['-c:a', 'pcm_s16le'] : out.ext === 'm4a' ? ['-c:a', 'aac', '-b:a', `${out.kbps}k`] : ['-c:a', 'libmp3lame', '-b:a', `${out.kbps}k`];
  return [...inputs, '-filter_complex', parts.join(';'), '-map', '[out]', ...codec, `out.${out.ext}`];
}

export const AUDIO_MIME: Record<AudioOutExt, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav' };

export function outputName(firstName: string, ext: AudioOutExt): string {
  return `${firstName.replace(/\.[^.]+$/, '') || 'audio'}-merged.${ext}`;
}

// ── Browser side (mediabunny) ────────────────────────────────────────────────

const abortError = () => new DOMException('Cancelled', 'AbortError');

/** Duration and MP3 details of a file, without decoding it. */
export async function readTrackInfo(file: File): Promise<{ durationSec: number; mp3: Mp3Info | null }> {
  const { loadMediabunny } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('no-audio');
    const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
    return { durationSec: await input.computeDuration(), mp3: (await track.getCodec()) === 'mp3' ? parseMp3Header(head) : null };
  } finally {
    input.dispose?.();
  }
}

/** Lossless join of MP3 files. */
export async function mergeMp3Copy(files: Blob[]): Promise<Blob> {
  const bytes = await Promise.all(files.map(async f => new Uint8Array(await f.arrayBuffer())));
  return new Blob([concatMp3(bytes) as BlobPart], { type: AUDIO_MIME.mp3 });
}

/** Decode a whole track to 44.1 kHz stereo planar data. */
async function decodeTrack(mb: typeof import('mediabunny'), file: Blob, seconds: number, signal?: AbortSignal): Promise<Chunk> {
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error('mb-no-audio');
    if (!(await track.canDecode())) throw new Error('mb-cannot-decode');
    const start = await track.getFirstTimestamp();
    const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(seconds * MERGE_RATE)), MERGE_RATE);
    for await (const s of new mb.AudioSampleSink(track).samples()) {
      if (signal?.aborted) { s.close(); throw abortError(); }
      const src = ctx.createBufferSource();
      src.buffer = s.toAudioBuffer();
      src.connect(ctx.destination);
      src.start(Math.max(0, s.timestamp - start));
      s.close();
    }
    const buf = await ctx.startRendering();
    return [buf.getChannelData(0), buf.getChannelData(1)];
  } finally {
    input.dispose?.();
  }
}

/** Decode, join (gap/crossfade) and encode on mediabunny. */
export async function mbMergeAudio(files: Blob[], durations: number[], join: Join, out: { ext: AudioOutExt; kbps: number }, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const { SparseFileWriter } = await import('./sparse-writer.lib');
  const mb = await loadMediabunny();
  if (out.ext !== 'wav') await ensureAudioEncoder(out.ext === 'mp3' ? 'mp3' : 'aac');
  const writer = new SparseFileWriter();
  const output = new mb.Output({
    format: out.ext === 'mp3' ? new mb.Mp3OutputFormat() : out.ext === 'wav' ? new mb.WavOutputFormat() : new mb.Mp4OutputFormat({ fastStart: false }),
    target: new mb.StreamTarget(new WritableStream({ write(c) { writer.write(c.data, c.position); } })),
  });
  const codec = out.ext === 'mp3' ? 'mp3' : out.ext === 'wav' ? 'pcm-s16' : 'aac';
  const source = new mb.AudioSampleSource(out.ext === 'wav' ? { codec } : { codec, bitrate: Math.min(out.kbps, out.ext === 'm4a' ? 256 : 320) * 1000 });
  output.addAudioTrack(source);
  await output.start();
  const total = mergedDuration(durations, join) || 1;
  let written = 0; // samples
  const emit = async (chunks: Chunk[]) => {
    for (const c of chunks) {
      // Feed the encoder about a second at a time.
      for (let o = 0; o < c[0].length; o += MERGE_RATE) {
        if (signal?.aborted) throw abortError();
        const n = Math.min(MERGE_RATE, c[0].length - o);
        const data = new Float32Array(n * 2);
        data.set(c[0].subarray(o, o + n), 0);
        data.set(c[1].subarray(o, o + n), n);
        const sample = new mb.AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: MERGE_RATE, timestamp: written / MERGE_RATE });
        try { await source.add(sample); } finally { sample.close(); }
        written += n;
        onProgress?.(Math.min(0.99, written / MERGE_RATE / total));
      }
    }
  };
  try {
    const joiner = new Joiner(MERGE_RATE, 2, join);
    for (let i = 0; i < files.length; i++) await emit(joiner.push(await decodeTrack(mb, files[i], durations[i], signal)));
    await emit(joiner.end());
    source.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  if (writer.size === 0) throw new Error('mb-empty');
  onProgress?.(1);
  return writer.toBlob(AUDIO_MIME[out.ext]);
}
