/** Camera RAW decoding helpers (dcraw_emu in the Linux engine → PPM → canvas). Pure parts are unit-tested. */
import type { Lang } from '@/i18n/config';
import { RAW_EXT } from './decode.lib';

export type RawFormat = 'jpg' | 'png';

export const isRawName = (name: string): boolean => RAW_EXT.test(name);

/** Accept list for the file picker (RAW extensions). */
export const RAW_ACCEPT = '.dng,.arw,.cr2,.cr3,.nef,.nrw,.orf,.raf,.rw2,.pef,.srw';

/** Output file name: the RAW name with its extension swapped. */
export function rawOutName(name: string, format: RawFormat): string {
  const stem = name.replace(/\.[^.]+$/, '') || 'image';
  return `${stem}.${format}`;
}

/**
 * Arguments for `dcraw_emu` (run in /mnt/io). It writes an 8-bit PPM named `<inName>.ppm`
 * (TIFF is not decodable outside Safari, so not `-T`). `-w` camera white balance, `-a` auto, `-h` half size.
 */
export function dcrawArgs(inName: string, opts: { half?: boolean; wb: 'camera' | 'auto' }): { args: string[]; outName: string } {
  const args = [opts.wb === 'auto' ? '-a' : '-w'];
  if (opts.half) args.push('-h');
  args.push(inName);
  return { args, outName: `${inName}.ppm` };
}

/** Decode a binary P6 PPM (maxval 255) into RGBA pixels. Throws `Not a PPM image` for anything else. */
export function decodePpm(bytes: Uint8Array): ImageData {
  let p = 0;
  const isWs = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d;
  const token = (): string => {
    for (;;) {
      while (p < bytes.length && isWs(bytes[p])) p++;
      if (bytes[p] === 0x23) { while (p < bytes.length && bytes[p] !== 0x0a) p++; } else break;
    }
    const start = p;
    while (p < bytes.length && !isWs(bytes[p])) p++;
    return String.fromCharCode(...bytes.subarray(start, p));
  };
  if (token() !== 'P6') throw new Error('Not a PPM image');
  const width = Number(token());
  const height = Number(token());
  const maxval = Number(token());
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('Not a PPM image');
  if (maxval !== 255) throw new Error('Unsupported PPM: only 8-bit images are supported');
  p++; // the single whitespace byte after maxval
  const n = width * height;
  if (bytes.length - p < n * 3) throw new Error('The PPM image is truncated');
  const data = new Uint8ClampedArray(n * 4);
  for (let i = 0, s = p, d = 0; i < n; i++) {
    data[d++] = bytes[s++]; data[d++] = bytes[s++]; data[d++] = bytes[s++]; data[d++] = 255;
  }
  if (typeof ImageData !== 'undefined') return new ImageData(data, width, height);
  return { data, width, height, colorSpace: 'srgb' } as ImageData; // non-browser (unit tests)
}

/** Encode pixels to JPG (quality 0.92) or PNG through a canvas. Browser-only. */
export async function encodeImageData(img: ImageData, format: RawFormat): Promise<Blob> {
  const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpg' ? 0.92 : undefined;
  if (typeof OffscreenCanvas !== 'undefined') {
    const c = new OffscreenCanvas(img.width, img.height);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.putImageData(img, 0, 0);
      return c.convertToBlob({ type: mime, quality });
    }
  }
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas is not supported in this browser');
  ctx.putImageData(img, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(b => (b ? resolve(b) : reject(new Error('Failed to encode the image (it may be too large for this device)'))), mime, quality));
}

export interface RawCopy {
  intro: string; drop: string; dropSub: string; format: string; half: string; wb: string; wbCamera: string; wbAuto: string;
  convert: (n: number) => string; cancel: string; another: string; download: string; downloadZip: string;
  starting: string; downloading: (pct: number) => string; converting: (i: number, n: number, name: string) => string;
  done: (n: number) => string; cancelled: string; notRaw: (n: number) => string; failed: (name: string) => string;
  stderr: string; noOutput: string; note: string;
}

export const rawCopy: Record<Lang, RawCopy> = {
  en: {
    intro: 'Convert Camera RAW photos (DNG, ARW, CR2, CR3, NEF, ORF, RAF, RW2 and more) to JPG or PNG with LibRaw, running in a Linux system inside your browser tab. Your files stay on your device.',
    drop: 'Drop RAW photos to convert', dropSub: 'Converted on your device — no upload. Several files download as one ZIP.',
    format: 'Output format', half: 'Half size (faster, a quarter of the pixels)', wb: 'White balance', wbCamera: 'As shot (camera)', wbAuto: 'Automatic',
    convert: n => (n > 1 ? `Convert ${n} photos` : 'Convert photo'), cancel: 'Cancel', another: 'Start over', download: 'Download', downloadZip: 'Download all as ZIP',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`,
    converting: (i, n, name) => `Converting ${i} of ${n}: ${name}`,
    done: n => `Converted ${n} ${n === 1 ? 'photo' : 'photos'}.`, cancelled: 'Cancelled.',
    notRaw: n => `${n} ${n === 1 ? 'file was' : 'files were'} skipped because it is not a supported Camera RAW file.`,
    failed: name => `Could not convert ${name}.`, stderr: 'LibRaw output', noOutput: 'LibRaw finished but produced no image.',
    note: 'A plain conversion with default settings; it is not a replacement for a RAW editor.',
  },
  id: {
    intro: 'Konversi foto Camera RAW (DNG, ARW, CR2, CR3, NEF, ORF, RAF, RW2, dan lainnya) ke JPG atau PNG dengan LibRaw yang berjalan di sistem Linux di dalam tab browser Anda. File Anda tetap di perangkat.',
    drop: 'Letakkan foto RAW untuk dikonversi', dropSub: 'Dikonversi di perangkat Anda — tanpa unggahan. Beberapa file diunduh sebagai satu ZIP.',
    format: 'Format keluaran', half: 'Setengah ukuran (lebih cepat, seperempat piksel)', wb: 'White balance', wbCamera: 'Sesuai kamera', wbAuto: 'Otomatis',
    convert: n => (n > 1 ? `Konversi ${n} foto` : 'Konversi foto'), cancel: 'Batal', another: 'Mulai ulang', download: 'Unduh', downloadZip: 'Unduh semua sebagai ZIP',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`,
    converting: (i, n, name) => `Mengonversi ${i} dari ${n}: ${name}`,
    done: n => `${n} foto selesai dikonversi.`, cancelled: 'Dibatalkan.',
    notRaw: n => `${n} file dilewati karena bukan file Camera RAW yang didukung.`,
    failed: name => `Tidak bisa mengonversi ${name}.`, stderr: 'Keluaran LibRaw', noOutput: 'LibRaw selesai tetapi tidak menghasilkan gambar.',
    note: 'Konversi biasa dengan pengaturan bawaan; bukan pengganti editor RAW.',
  },
};
