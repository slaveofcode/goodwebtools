// Merge Videos: join clips one after another. When every clip has the same
// format (same camera, same settings) the packets are copied — instant and
// lossless. Otherwise each frame is decoded and re-encoded into one H.264 MP4
// the size of the first clip (others are letterboxed), and the sound is
// resampled to 48 kHz stereo; a clip without sound gets silence.
import { loadMediabunny, ensureAudioEncoder } from '@/services/media/mediabunny.service';
import type { EncodeProgress } from './encode.lib';
import { STALL_MS, FIRST_PROGRESS_MS } from './mb-media.lib';
import { SparseFileWriter } from './sparse-writer.lib';

export interface ClipInfo {
  durationSec: number;
  video: { codec: string; width: number; height: number; rotation: number; config: string } | null;
  audio: { codec: string; sampleRate: number; channels: number; config: string } | null;
}

/** Whether the clips can be joined by copying (no re-encode). */
export function copyCompatible(clips: ClipInfo[]): boolean {
  if (clips.length < 2 || clips.some(c => !c.video)) return false;
  const [a, ...rest] = clips;
  return rest.every(c => {
    const v = c.video!, va = a.video!;
    const sameVideo = v.codec === va.codec && v.width === va.width && v.height === va.height && v.rotation === va.rotation && v.config === va.config;
    const sameAudio = !c.audio && !a.audio
      || (!!c.audio && !!a.audio && c.audio.codec === a.audio.codec && c.audio.sampleRate === a.audio.sampleRate && c.audio.channels === a.audio.channels && c.audio.config === a.audio.config);
    return sameVideo && sameAudio;
  });
}

/** WebM for VP8/VP9/AV1 with Opus (or no) sound; MP4 for everything else. */
export function mergeContainer(videoCodec: string, audioCodec: string | null): 'mp4' | 'webm' {
  return ['vp8', 'vp9', 'av1'].includes(videoCodec) && (!audioCodec || audioCodec === 'opus' || audioCodec === 'vorbis') ? 'webm' : 'mp4';
}

/** ffmpeg arguments that letterbox every clip into W×H and join them (compatibility path). */
export function ffmpegMergeArgs(clips: ClipInfo[], W: number, H: number): string[] {
  const inputs: string[] = clips.flatMap((_, i) => ['-i', `in${i}`]);
  const anyAudio = clips.some(c => c.audio);
  const parts: string[] = [];
  let silent = clips.length;
  const pairs = clips.map((c, i) => {
    parts.push(`[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`);
    if (!anyAudio) return `[v${i}]`;
    if (c.audio) {
      parts.push(`[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]`);
    } else {
      inputs.push('-f', 'lavfi', '-t', String(c.durationSec), '-i', 'anullsrc=r=48000:cl=stereo');
      parts.push(`[${silent++}:a]anull[a${i}]`);
    }
    return `[v${i}][a${i}]`;
  });
  parts.push(`${pairs.join('')}concat=n=${clips.length}:v=1:a=${anyAudio ? 1 : 0}[v]${anyAudio ? '[a]' : ''}`);
  return [...inputs, '-filter_complex', parts.join(';'), '-map', '[v]', ...(anyAudio ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '128k'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'out.mp4'];
}

const b64 = (d: AllowSharedBufferSource | undefined) => {
  if (!d) return '';
  const u = d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array((d as ArrayBufferView).buffer, (d as ArrayBufferView).byteOffset, (d as ArrayBufferView).byteLength);
  let s = '';
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s);
};

/** Format details of a clip (no decoding). */
export async function readClipInfo(file: Blob): Promise<ClipInfo> {
  const mb = await loadMediabunny();
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const [v, a] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    return {
      durationSec: await input.computeDuration(),
      video: v ? {
        codec: (await v.getCodec()) ?? 'unknown', width: await v.getCodedWidth(), height: await v.getCodedHeight(),
        rotation: await v.getRotation(), config: b64((await v.getDecoderConfig())?.description),
      } : null,
      audio: a ? {
        codec: (await a.getCodec()) ?? 'unknown', sampleRate: await a.getSampleRate(), channels: await a.getNumberOfChannels(),
        config: b64((await a.getDecoderConfig())?.description),
      } : null,
    };
  } finally {
    input.dispose?.();
  }
}

const abortError = () => new DOMException('Cancelled', 'AbortError');
const MIME = { mp4: 'video/mp4', webm: 'video/webm' } as const;

/** Rejects with mb-stalled when `tick` isn't called for a while, or AbortError on cancel. */
function stallGuard(signal?: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fail: (e: Error) => void = () => {};
  const failed = new Promise<never>((_, reject) => { fail = reject; });
  const arm = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => fail(new Error('mb-stalled')), ms); };
  const onAbort = () => fail(abortError());
  signal?.addEventListener('abort', onAbort, { once: true });
  arm(FIRST_PROGRESS_MS);
  return {
    failed,
    tick: () => arm(STALL_MS),
    done: () => { clearTimeout(timer); signal?.removeEventListener('abort', onAbort); },
  };
}

function streamOutput(mb: typeof import('mediabunny'), ext: 'mp4' | 'webm') {
  const out = new SparseFileWriter();
  const output = new mb.Output({
    format: ext === 'webm' ? new mb.WebMOutputFormat() : new mb.Mp4OutputFormat({ fastStart: false }),
    target: new mb.StreamTarget(new WritableStream({ write(c) { out.write(c.data, c.position); } })),
  });
  return { out, output };
}

/** Join same-format clips by copying their packets (no re-encode). */
export async function mbMergeCopy(files: Blob[], infos: ClipInfo[], onProgress?: EncodeProgress, signal?: AbortSignal): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const mb = await loadMediabunny();
  const first = infos[0];
  const ext = mergeContainer(first.video!.codec, first.audio?.codec ?? null);
  const { out, output } = streamOutput(mb, ext);
  const vSource = new mb.EncodedVideoPacketSource(first.video!.codec as import('mediabunny').VideoCodec);
  output.addVideoTrack(vSource, { rotation: first.video!.rotation as 0 });
  const aSource = first.audio ? new mb.EncodedAudioPacketSource(first.audio.codec as import('mediabunny').AudioCodec) : null;
  if (aSource) output.addAudioTrack(aSource);
  await output.start();
  const guard = stallGuard(signal);
  const total = infos.reduce((s, c) => s + c.durationSec, 0) || 1;
  const work = (async () => {
    let offset = 0;
    for (let i = 0; i < files.length; i++) {
      const input = new mb.Input({ source: new mb.BlobSource(files[i]), formats: mb.ALL_FORMATS });
      // The next clip starts where this one's last packet ends (not at its rounded length).
      let end = offset;
      try {
        const v = (await input.getPrimaryVideoTrack())!;
        const a = aSource ? await input.getPrimaryAudioTrack() : null;
        const start = Math.min(await v.getFirstTimestamp(), a ? await a.getFirstTimestamp() : Infinity);
        const copy = async (track: import('mediabunny').InputVideoTrack | import('mediabunny').InputAudioTrack, source: { add: (p: import('mediabunny').EncodedPacket, m?: object) => Promise<void> }, video: boolean) => {
          const config = i === 0 ? await track.getDecoderConfig() : null;
          let firstPacket = true;
          for await (const p of new mb.EncodedPacketSink(track).packets()) {
            if (signal?.aborted) throw abortError();
            const ts = offset + p.timestamp - start;
            await source.add(p.clone({ timestamp: ts }), firstPacket && config ? { decoderConfig: config } : undefined);
            end = Math.max(end, ts + p.duration);
            firstPacket = false;
            guard.tick();
            if (video) onProgress?.(Math.min(0.99, (offset + p.timestamp - start) / total));
          }
        };
        await Promise.all([copy(v, vSource, true), a && aSource ? copy(a, aSource, false) : Promise.resolve()]);
        offset = end;
      } finally {
        input.dispose?.();
      }
    }
    vSource.close();
    aSource?.close();
    await output.finalize();
  })();
  try {
    await Promise.race([work, guard.failed]);
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    guard.done();
  }
  if (out.size === 0) throw new Error('mb-empty');
  onProgress?.(1);
  return { blob: out.toBlob(MIME[ext]), ext };
}

/** A clip's sound as exactly `seconds` of 48 kHz stereo (silence when it has none). */
async function clipAudio(mb: typeof import('mediabunny'), track: import('mediabunny').InputAudioTrack | null, seconds: number, start: number, signal?: AbortSignal): Promise<AudioBuffer> {
  const rate = 48_000;
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(seconds * rate)), rate);
  if (track) {
    for await (const s of new mb.AudioSampleSink(track).samples()) {
      if (signal?.aborted) { s.close(); throw abortError(); }
      const src = ctx.createBufferSource();
      src.buffer = s.toAudioBuffer();
      src.connect(ctx.destination);
      src.start(Math.max(0, s.timestamp - start));
      s.close();
    }
  }
  return ctx.startRendering();
}

/** Join any clips by re-encoding: H.264 at the first clip's size (others letterboxed), AAC 48 kHz stereo. */
export async function mbMergeReencode(files: Blob[], infos: ClipInfo[], onProgress?: EncodeProgress, signal?: AbortSignal): Promise<{ blob: Blob; ext: 'mp4' }> {
  const mb = await loadMediabunny();
  const anyAudio = infos.some(c => c.audio);
  if (anyAudio) await ensureAudioEncoder('aac');
  const { out, output } = streamOutput(mb, 'mp4');
  const vSource = new mb.VideoSampleSource({ codec: 'avc', bitrate: mb.QUALITY_HIGH, sizeChangeBehavior: 'contain' });
  output.addVideoTrack(vSource);
  const aSource = anyAudio ? new mb.AudioBufferSource({ codec: 'aac', bitrate: 128_000 }) : null;
  if (aSource) output.addAudioTrack(aSource);
  await output.start();
  const guard = stallGuard(signal);
  const total = infos.reduce((s, c) => s + c.durationSec, 0) || 1;
  const work = (async () => {
    let offset = 0;
    for (let i = 0; i < files.length; i++) {
      const input = new mb.Input({ source: new mb.BlobSource(files[i]), formats: mb.ALL_FORMATS });
      try {
        const v = await input.getPrimaryVideoTrack();
        if (!v) throw new Error('mb-no-video');
        if (!(await v.canDecode())) throw new Error('mb-cannot-decode');
        const a = await input.getPrimaryAudioTrack();
        const start = await v.getFirstTimestamp();
        const length = infos[i].durationSec;
        // Sound first (it's small once encoded), so the muxer never waits on it while frames stream.
        if (aSource) await aSource.add(await clipAudio(mb, a && (await a.canDecode()) ? a : null, length, start, signal));
        const sink = new mb.CanvasSink(v, { poolSize: 2 });
        for await (const frame of sink.canvases()) {
          if (signal?.aborted) throw abortError();
          const t = frame.timestamp - start;
          if (t >= length) break;
          const sample = new mb.VideoSample(frame.canvas, { timestamp: offset + Math.max(0, t), duration: frame.duration });
          try {
            await vSource.add(sample);
          } finally {
            sample.close();
          }
          guard.tick();
          onProgress?.(Math.min(0.99, (offset + t) / total));
        }
        offset += length;
      } finally {
        input.dispose?.();
      }
    }
    vSource.close();
    aSource?.close();
    await output.finalize();
  })();
  try {
    await Promise.race([work, guard.failed]);
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  } finally {
    guard.done();
  }
  if (out.size === 0) throw new Error('mb-empty');
  onProgress?.(1);
  return { blob: out.toBlob(MIME.mp4), ext: 'mp4' };
}
