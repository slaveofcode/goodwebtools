// Change Audio Speed & Pitch: tempo and semitones set independently.
import type { EncodeProgress } from './encode.lib';
import { audioFx, audioTrackEnd } from './audio-fx.lib';
import type { AudioExt } from './loudness.lib';
import { aacBitrate, convertTo } from './mb-media.lib';
import { MediaInputError } from './run-media.lib';
import { TempoPitch, semitonesToRatio } from './time-stretch.lib';
import { atempoChain, clampSpeed } from './video-speed.lib';
import type { Lang } from '@/i18n/config';

export interface SpeedPitch { tempo: number; semitones: number }
export const clampTempo = clampSpeed;
export const clampSemitones = (n: number) => (Number.isFinite(n) ? Math.round(Math.min(12, Math.max(-12, n)) * 10) / 10 : 0);

export function pitchText(semitones: number, lang: Lang): string {
  const s = String(Math.abs(semitones));
  return `${semitones > 0 ? '+' : semitones < 0 ? '−' : ''}${lang === 'id' ? s.replace('.', ',') : s}`;
}

/** ffmpeg arguments for the compatibility path: `in` → out.<ext>. */
export function ffmpegSpeedPitchArgs(o: SpeedPitch, ext: AudioExt, kbps: number): string[] {
  const ratio = semitonesToRatio(o.semitones);
  const shift = o.semitones ? [`asetrate=${Math.round(48_000 * ratio)}`, 'aresample=48000'] : [];
  const af = ['aresample=48000', ...shift, ...atempoChain(o.tempo / ratio)].join(',');
  const codec = ext === 'wav' ? ['-c:a', 'pcm_s16le'] : [...(ext === 'm4a' ? ['-c:a', 'aac'] : ['-c:a', 'libmp3lame']), '-b:a', `${kbps}k`];
  return ['-i', 'in', '-vn', '-af', af, ...codec, `out.${ext}`];
}

export function speedPitchName(name: string, o: SpeedPitch, ext: string): string {
  const pitch = o.semitones ? `${o.semitones > 0 ? '+' : ''}${o.semitones}st` : '';
  return `${name.replace(/\.[^.]+$/, '') || 'audio'}${o.tempo !== 1 ? `-${o.tempo}x` : ''}${pitch}.${ext}`;
}

export async function mbSpeedPitch(file: Blob, o: SpeedPitch, ext: AudioExt, kbps: number, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny, ensureAudioEncoder } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  const track = await audioTrackEnd(file, false);
  if (!track) throw new MediaInputError('no-audio');
  const codec = ext === 'mp3' ? 'mp3' : ext === 'm4a' ? 'aac' : 'pcm-s16';
  if (codec !== 'pcm-s16') await ensureAudioEncoder(codec);
  return convertTo(file, ext, {
    video: { discard: true },
    audio: {
      codec, forceTranscode: true, ...(codec === 'pcm-s16' ? {} : { bitrate: codec === 'aac' ? aacBitrate(kbps * 1000, track.channels) : kbps * 1000 }),
      process: audioFx(mb.AudioSample, (rate, ch) => new TempoPitch(rate, ch, o.tempo, o.semitones), { tempo: o.tempo, endSec: track.endSec }),
    },
  }, onProgress, signal);
}
