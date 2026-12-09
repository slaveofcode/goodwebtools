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

/**
 * Pixels a phone may develop: a 24 MP photo needs about 72 MB of PPM, 96 MB of RGBA and
 * a canvas of the same size on top of the RAW itself. Above it, phones develop at half
 * size (a quarter of the pixels) or refuse.
 */
export const MOBILE_PIXEL_BUDGET = 24_000_000;

export interface PixelSize { width: number; height: number }

/** Arguments for LibRaw's `raw-identify`, which prints `name\tmake\tmodel\twidth\theight` (output size). */
export const identifyArgs = (inName: string): string[] => ['-s', inName];

/** Output size from `raw-identify -s` stdout, or null when it cannot be read. */
export function parseIdentifySize(stdout: string): PixelSize | null {
  const line = stdout.trim().split('\n').pop() ?? '';
  const f = line.split('\t');
  if (f.length < 3) return null;
  const width = Number(f[f.length - 2]);
  const height = Number(f[f.length - 1]);
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 ? { width, height } : null;
}

/** Megapixels, one decimal (for messages). */
export const megapixels = (s: PixelSize): number => Math.round((s.width * s.height) / 1e5) / 10;

/**
 * Whether to develop at half size: as the user chose, except that a phone switches to
 * half size when the photo (from raw-identify; null when unknown) exceeds the budget.
 */
export function chooseHalf(size: PixelSize | null, mobile: boolean, half: boolean): { half: boolean; auto: boolean } {
  if (half || !mobile || !size || size.width * size.height <= MOBILE_PIXEL_BUDGET) return { half, auto: false };
  return { half: true, auto: true };
}

/** Whether a developed image of `size` is too large to turn into pixels on this device. */
export const exceedsPixelBudget = (size: PixelSize, mobile: boolean): boolean =>
  mobile && size.width * size.height > MOBILE_PIXEL_BUDGET;

/** Width and height from a P6 PPM header without decoding it, or null when it is not one. */
export function ppmSize(bytes: Uint8Array): PixelSize | null {
  try {
    const { width, height } = ppmHeader(bytes);
    return { width, height };
  } catch {
    return null;
  }
}

function ppmHeader(bytes: Uint8Array): { width: number; height: number; maxval: number; offset: number } {
  let p = 0;
  const isWs = (c: number) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d;
  const token = (): string => {
    for (;;) {
      while (p < bytes.length && isWs(bytes[p])) p++;
      if (bytes[p] === 0x23) { while (p < bytes.length && bytes[p] !== 0x0a) p++; } else break;
    }
    const start = p;
    while (p < bytes.length && !isWs(bytes[p]) && p - start < 32) p++;
    return String.fromCharCode(...bytes.subarray(start, p));
  };
  if (token() !== 'P6') throw new Error('Not a PPM image');
  const width = Number(token());
  const height = Number(token());
  const maxval = Number(token());
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) throw new Error('Not a PPM image');
  return { width, height, maxval, offset: p + 1 }; // the single whitespace byte after maxval
}

/** Decode a binary P6 PPM (maxval 255) into RGBA pixels. Throws `Not a PPM image` for anything else. */
export function decodePpm(bytes: Uint8Array): ImageData {
  const { width, height, maxval, offset: p } = ppmHeader(bytes);
  if (maxval !== 255) throw new Error('Unsupported PPM: only 8-bit images are supported');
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
  /** A phone switched a large photo to half size. */
  autoHalf: (name: string, mp: number) => string;
  /** Too many pixels for this device even so. */
  tooManyPixels: (name: string, mp: number) => string;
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
    autoHalf: (name, mp) => `${name} is a large photo (${mp} MP), so it was converted at half size to fit this device's memory.`,
    tooManyPixels: (name, mp) => `${name} is too large to convert on this device (${mp} MP; the limit is ${MOBILE_PIXEL_BUDGET / 1e6} MP). Use a computer.`,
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
    autoHalf: (name, mp) => `${name} adalah foto besar (${mp} MP), jadi dikonversi setengah ukuran agar muat di memori perangkat ini.`,
    tooManyPixels: (name, mp) => `${name} terlalu besar untuk dikonversi di perangkat ini (${mp} MP; batasnya ${MOBILE_PIXEL_BUDGET / 1e6} MP). Gunakan komputer.`,
  },
};

/** The developed image has more pixels than this device can hold (see MOBILE_PIXEL_BUDGET). */
export class RawTooLargeError extends Error {
  size: PixelSize;
  constructor(size: PixelSize) {
    super(`Too many pixels for this device (${megapixels(size)} MP)`);
    this.name = 'RawTooLargeError';
    this.size = size;
  }
}

type RawRun = (cmd: string, args: string[], io: {
  files: Record<string, Uint8Array>; outputs?: string[]; signal?: AbortSignal;
}) => Promise<{ stdout: string; stderr: string; exitCode: number; files: Record<string, Uint8Array> }>;

/**
 * Develop one RAW with dcraw_emu. On a phone it first asks raw-identify for the size and
 * switches to half size above the pixel budget; whatever the size, it reads the PPM
 * header before decoding and throws RawTooLargeError rather than allocating pixels a
 * phone cannot hold. `run` throws on a non-zero exit (runOrThrow). Returns null when
 * dcraw_emu wrote no image (`stderr` says why).
 */
export async function developRaw(
  run: RawRun,
  inName: string,
  bytes: Uint8Array,
  opts: { half: boolean; wb: 'camera' | 'auto'; mobile: boolean; signal?: AbortSignal },
): Promise<{ image: ImageData; autoHalf: number | null } | { image: null; stderr: string }> {
  let size: PixelSize | null = null;
  if (opts.mobile && !opts.half) {
    try {
      const id = await run('raw-identify', identifyArgs(inName), { files: { [inName]: bytes }, signal: opts.signal });
      size = parseIdentifySize(id.stdout);
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      /* unknown size: the PPM header check below still applies */
    }
  }
  const choice = chooseHalf(size, opts.mobile, opts.half);
  const { args, outName } = dcrawArgs(inName, { half: choice.half, wb: opts.wb });
  const r = await run('dcraw_emu', args, { files: { [inName]: bytes }, outputs: [outName], signal: opts.signal });
  const ppm = r.files[outName];
  if (!ppm || ppm.length === 0) return { image: null, stderr: r.stderr };
  const out = ppmSize(ppm);
  if (out && exceedsPixelBudget(out, opts.mobile)) throw new RawTooLargeError(out);
  return { image: decodePpm(ppm), autoHalf: choice.auto && size ? megapixels(size) : null };
}
