// Shared by the image tools that work on several pictures at once.
import { canvasLimitsFor, fitWithin, JPEG_MAX_SIDE, WEBP_MAX_SIDE, ImageDecodeError, type DecodeFailure } from './decode.lib';
import { encodeCanvas } from './canvas.lib';
import type { Lang } from '@/i18n/config';

/** Give each output its own name, so files in a ZIP never overwrite each other. */
export function uniqueName(wanted: string, used: Set<string>): string {
  const dot = wanted.lastIndexOf('.'), at = dot > 0 ? dot : wanted.length;
  let name = wanted;
  for (let i = 2; used.has(name); i++) name = `${wanted.slice(0, at)} (${i})${wanted.slice(at)}`;
  used.add(name);
  return name;
}

/** The file name without its extension. */
export const stem = (name: string) => { const dot = name.lastIndexOf('.'); return dot > 0 ? name.slice(0, dot) : name; };

export type OutFormat = 'same' | 'png' | 'jpg' | 'webp';
const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' } as const;
export function outputType(format: OutFormat, sourceMime: string): { mime: string; ext: string } {
  const ext = format !== 'same' ? format : /jpe?g|hei[cf]/.test(sourceMime) ? 'jpg' : /webp/.test(sourceMime) ? 'webp' : 'png';
  return { mime: TYPES[ext], ext };
}

/** Shrink a wanted size to what this browser can encode in that format. */
export function fitOutput(width: number, height: number, mime: string) {
  const limits = canvasLimitsFor(navigator.userAgent, navigator.maxTouchPoints);
  if (mime === 'image/webp') limits.maxSide = Math.min(limits.maxSide, WEBP_MAX_SIDE);
  if (mime === 'image/jpeg') limits.maxSide = Math.min(limits.maxSide, JPEG_MAX_SIDE);
  return fitWithin(width, height, limits);
}

export function newCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser');
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

export const encode = (canvas: HTMLCanvasElement, mime: string, quality = 0.95) =>
  encodeCanvas(canvas, mime, mime === 'image/png' ? undefined : quality).catch(() => { throw new ImageDecodeError('too-large', 'Failed to encode image'); });

const COPY: Record<Lang, Record<DecodeFailure | 'failed', string>> = {
  en: {
    empty: 'This file is empty. Pick the picture again.', heic: 'This HEIC photo couldn’t be decoded. Try the HEIC to JPG tool first.',
    tiff: 'Your browser can’t open TIFF images. Convert it to PNG or JPG first.', raw: 'Camera RAW files can’t be opened here. Use the Camera RAW to JPG/PNG tool first.',
    unsupported: 'This isn’t a picture your browser can open. It may be damaged or in another format.', 'too-large': 'This picture is too large for your device’s memory. Make it smaller with the Image Resizer first.',
    failed: 'This picture could not be processed.',
  },
  id: {
    empty: 'Berkas ini kosong. Pilih gambarnya lagi.', heic: 'Foto HEIC ini tidak bisa dibaca. Coba tool HEIC ke JPG dulu.',
    tiff: 'Browser Anda tidak bisa membuka gambar TIFF. Ubah dulu ke PNG atau JPG.', raw: 'Berkas RAW kamera tidak bisa dibuka di sini. Gunakan dulu tool Camera RAW ke JPG/PNG.',
    unsupported: 'Berkas ini bukan gambar yang bisa dibuka browser Anda. Mungkin rusak atau berformat lain.', 'too-large': 'Gambar ini terlalu besar untuk memori perangkat Anda. Perkecil dulu dengan Pengubah Ukuran Gambar.',
    failed: 'Gambar ini tidak bisa diproses.',
  },
};
/** Why a picture failed, in the reader's language. */
export const imageError = (e: unknown, lang: Lang) => (COPY[lang] ?? COPY.en)[e instanceof ImageDecodeError ? e.kind : 'failed'];
