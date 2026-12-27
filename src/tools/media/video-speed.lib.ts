// Change Video Speed: every frame's time divided by the speed, and the sound
// time-stretched (same pitch) or read faster/slower (pitch follows the speed).
import type { EncodeProgress } from './encode.lib';
import { audioFx, audioTrackEnd } from './audio-fx.lib';
import { convertTo, probeMedia, aacBitrate } from './mb-media.lib';
import { MediaInputError } from './run-media.lib';
import { Resampler, TimeStretch } from './time-stretch.lib';

export const SPEED_MIN = 0.25;
export const SPEED_MAX = 4;
export const SPEED_PRESETS = [0.25, 0.5, 0.75, 1.25, 1.5, 2, 3, 4];
const MAX_FPS = 60;

export interface SpeedOptions { speed: number; keepPitch: boolean; mute: boolean }

export function clampSpeed(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, n)) * 100) / 100;
}

/** Decides which frames survive, so 30 fps at 4× doesn't become 120 fps. Takes source times in order. */
export function frameKeeper(speed: number): (sourceSec: number) => boolean {
  let next = -Infinity; // earliest output time for the next frame
  return t => {
    const at = t / speed;
    if (at < next - 0.001) return false;
    if (next === -Infinity) next = at;
    // Stay on a steady grid instead of drifting with each kept frame.
    next = Math.max(next, at - 0.5 / MAX_FPS) + 1 / MAX_FPS;
    return true;
  };
}

/** atempo filters for a factor; each one stays within 0.5–2. */
export function atempoChain(factor: number): string[] {
  const out: number[] = [];
  let f = factor;
  while (f > 2 + 1e-9) { out.push(2); f /= 2; }
  while (f < 0.5 - 1e-9) { out.push(0.5); f /= 0.5; }
  out.push(f);
  return out.map(x => `atempo=${Math.round(x * 1e6) / 1e6}`);
}

/** ffmpeg arguments for the compatibility path: `in` → out.mp4. */
export function ffmpegSpeedArgs(o: SpeedOptions): string[] {
  const audio = o.mute ? ['-an'] : ['-af', o.keepPitch ? atempoChain(o.speed).join(',') : `aresample=48000,asetrate=${Math.round(48_000 * o.speed)},aresample=48000`, '-c:a', 'aac', '-b:a', '128k'];
  return ['-i', 'in', '-vf', `setpts=PTS/${o.speed}`, ...audio, '-fpsmax', String(MAX_FPS), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'out.mp4'];
}

export function speedName(name: string, speed: number): string {
  return `${name.replace(/\.[^.]+$/, '') || 'video'}-${speed}x.mp4`;
}

/** Change the speed on mediabunny → MP4 (H.264 + AAC). */
export async function mbSpeed(file: Blob, o: SpeedOptions, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const probe = await probeMedia(file);
  if (!probe.video) throw new MediaInputError('no-video');
  const track = o.mute ? null : await audioTrackEnd(file, true);
  if (track) await ensureAudioEncoder('aac');
  const keep = frameKeeper(o.speed);
  return convertTo(file, 'mp4', {
    video: {
      codec: 'avc', bitrate: mb.QUALITY_HIGH, forceTranscode: true,
      process: sample => {
        if (!keep(sample.timestamp)) return null;
        sample.setTimestamp(sample.timestamp / o.speed);
        sample.setDuration(sample.duration / o.speed);
        return sample;
      },
    },
    audio: track ? {
      codec: 'aac', bitrate: aacBitrate(160_000, track.channels), forceTranscode: true,
      process: audioFx(mb.AudioSample, (rate, ch) => (o.keepPitch ? new TimeStretch(rate, ch, o.speed) : new Resampler(ch, o.speed)), { tempo: o.speed, endSec: track.endSec }),
    } : { discard: true },
  }, onProgress, signal);
}
