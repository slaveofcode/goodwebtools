// Crop Video: keep a rectangle of the picture (e.g. 9:16 for TikTok/Reels).
// The rectangle is in the video's displayed orientation; mediabunny and
// ffmpeg both apply a phone's rotation before cropping.
import type { EncodeProgress } from './encode.lib';
import { convertTo } from './mb-media.lib';

export interface CropRect { left: number; top: number; width: number; height: number }
export type AspectId = 'free' | '9:16' | '1:1' | '4:5' | '16:9';

export const ASPECTS: { id: AspectId; ratio: number | null }[] = [
  { id: 'free', ratio: null },
  { id: '9:16', ratio: 9 / 16 },
  { id: '1:1', ratio: 1 },
  { id: '4:5', ratio: 4 / 5 },
  { id: '16:9', ratio: 16 / 9 },
];

const even = (n: number) => Math.round(n / 2) * 2;
const evenDown = (n: number) => Math.floor(n / 2) * 2;
export const MIN_CROP = 16;

/** The largest box of the aspect, centred in a w×h frame (even pixels — H.264 needs them). */
export function defaultCrop(aspect: AspectId, w: number, h: number): CropRect {
  const ratio = ASPECTS.find(a => a.id === aspect)?.ratio ?? null;
  if (!ratio) return { left: 0, top: 0, width: evenDown(w), height: evenDown(h) };
  let width = w, height = w / ratio;
  if (height > h) { height = h; width = h * ratio; }
  width = Math.min(evenDown(w), even(width));
  height = Math.min(evenDown(h), even(height));
  return { left: evenDown((w - width) / 2), top: evenDown((h - height) / 2), width, height };
}

/** Keep a box inside the w×h frame, on even pixels, at least MIN_CROP in each direction. */
export function clampCrop(r: CropRect, w: number, h: number): CropRect {
  const width = Math.min(evenDown(w), Math.max(MIN_CROP, even(r.width)));
  const height = Math.min(evenDown(h), Math.max(MIN_CROP, even(r.height)));
  const left = Math.max(0, Math.min(evenDown(r.left), evenDown(w - width)));
  const top = Math.max(0, Math.min(evenDown(r.top), evenDown(h - height)));
  return { left, top, width, height };
}

/** ffmpeg arguments (between input and output) for the same crop; audio goes to AAC for MP4. */
export function ffmpegCropArgs(r: CropRect): string[] {
  return ['-vf', `crop=${r.width}:${r.height}:${r.left}:${r.top}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k'];
}

/** Crop with mediabunny: re-encodes the picture (H.264, high quality) to MP4; the sound is copied when it fits. */
export async function mbCrop(file: Blob, r: CropRect, onProgress?: EncodeProgress, signal?: AbortSignal): Promise<Blob> {
  const { loadMediabunny } = await import('@/services/media/mediabunny.service');
  const mb = await loadMediabunny();
  return convertTo(file, 'mp4', {
    video: { crop: r, codec: 'avc', bitrate: mb.QUALITY_HIGH, forceTranscode: true },
    audio: {},
  }, onProgress, signal);
}
