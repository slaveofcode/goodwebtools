/** Ghostscript argument building and copy for PDF to PDF/A and Compress PDF (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export type PdfaLevel = '1b' | '2b' | '3b';
export type GsPreset = 'screen' | 'ebook' | 'printer';

/** Compress PDF's "Maximum" level uses Ghostscript's smallest preset (72 dpi images). */
export const GS_MAX_PRESET: GsPreset = 'screen';

export const PDFA_LEVELS: PdfaLevel[] = ['1b', '2b', '3b'];

/** File name without a trailing `.pdf` (any case). */
const stemOf = (name: string) => name.replace(/\.pdf$/i, '') || 'file';

/**
 * Arguments for `gs` (run in /mnt/io, input and output both there). The input comes last.
 * `-dPDFACompatibilityPolicy=1` drops features that PDF/A forbids instead of aborting.
 * Ghostscript 10 is already sandboxed by default; `-dSAFER` just makes that explicit.
 */
export function pdfaArgs(inName: string, level: PdfaLevel): { args: string[]; outName: string } {
  const outName = `${stemOf(inName)}-pdfa.pdf`;
  const args = [
    `-dPDFA=${level[0]}`,
    '-dPDFACompatibilityPolicy=1',
    '-dBATCH',
    '-dNOPAUSE',
    '-dSAFER',
    '-sDEVICE=pdfwrite',
    '-sColorConversionStrategy=RGB',
    `-sOutputFile=${outName}`,
    inName,
  ];
  return { args, outName };
}

/** Arguments for `gs` to recompress a PDF with a `-dPDFSETTINGS` preset, optionally in grayscale. */
export function gsCompressArgs(inName: string, preset: GsPreset, gray: boolean): { args: string[]; outName: string } {
  const outName = `${stemOf(inName)}-compressed.pdf`;
  const args = [`-dPDFSETTINGS=/${preset}`, '-dBATCH', '-dNOPAUSE', '-dSAFER', '-sDEVICE=pdfwrite'];
  if (gray) args.push('-sColorConversionStrategy=Gray', '-dProcessColorModel=/DeviceGray');
  args.push(`-sOutputFile=${outName}`, inName);
  return { args, outName };
}

/** Ghostscript can make a PDF bigger; only a strictly smaller output replaces the original. */
export function pickSmaller(originalBytes: number, outputBytes: number): 'output' | 'original' {
  return outputBytes < originalBytes ? 'output' : 'original';
}

export interface PdfaCopy {
  intro: string; drop: string; dropSub: string; level: string; levelHelp: string;
  l1b: string; l2b: string; l3b: string;
  convert: string; cancel: string; another: string; download: string;
  starting: string; downloading: (pct: number) => string; converting: string; done: (name: string) => string;
  note: string; cancelled: string; notPdf: string; failed: string; stderr: string; noOutput: string;
}

export const pdfaCopy: Record<Lang, PdfaCopy> = {
  en: {
    intro: 'Convert a PDF to PDF/A, the archival PDF format, with Ghostscript running in a Linux system inside your browser tab. Your file stays on your device.',
    drop: 'Drop a PDF to convert', dropSub: 'Converted on your device — no upload.',
    level: 'PDF/A level', levelHelp: 'PDF/A-2b suits most uses. Pick 1b for older archives that require it, or 3b if the PDF carries embedded files.',
    l1b: 'PDF/A-1b (oldest, most widely accepted)', l2b: 'PDF/A-2b (recommended)', l3b: 'PDF/A-3b (allows embedded files)',
    convert: 'Convert to PDF/A', cancel: 'Cancel', another: 'Convert another', download: 'Download',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, converting: 'Converting with Ghostscript…', done: n => `Converted: ${n}`,
    note: 'Ghostscript converts the file and drops what PDF/A does not allow. The result is not checked with a PDF/A validator, so run one if an archive requires proof of conformance.',
    cancelled: 'Cancelled.', notPdf: 'This is not a PDF file.', failed: 'Ghostscript could not convert this file.', stderr: 'Ghostscript output', noOutput: 'Ghostscript finished but produced no file.',
  },
  id: {
    intro: 'Konversi PDF ke PDF/A, format PDF untuk pengarsipan, dengan Ghostscript yang berjalan di sistem Linux di dalam tab browser Anda. File Anda tetap di perangkat.',
    drop: 'Letakkan PDF untuk dikonversi', dropSub: 'Dikonversi di perangkat Anda — tanpa unggahan.',
    level: 'Tingkat PDF/A', levelHelp: 'PDF/A-2b cocok untuk kebanyakan keperluan. Pilih 1b untuk arsip lama yang mewajibkannya, atau 3b jika PDF membawa file tersemat.',
    l1b: 'PDF/A-1b (tertua, paling banyak diterima)', l2b: 'PDF/A-2b (disarankan)', l3b: 'PDF/A-3b (mengizinkan file tersemat)',
    convert: 'Konversi ke PDF/A', cancel: 'Batal', another: 'Konversi yang lain', download: 'Unduh',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, converting: 'Mengonversi dengan Ghostscript…', done: n => `Selesai: ${n}`,
    note: 'Ghostscript mengonversi file dan membuang hal yang tidak diizinkan PDF/A. Hasilnya tidak diperiksa dengan validator PDF/A, jadi jalankan validator jika arsip Anda mensyaratkan bukti kesesuaian.',
    cancelled: 'Dibatalkan.', notPdf: 'Ini bukan file PDF.', failed: 'Ghostscript tidak bisa mengonversi file ini.', stderr: 'Keluaran Ghostscript', noOutput: 'Ghostscript selesai tetapi tidak menghasilkan file.',
  },
};

export interface CompressGsCopy {
  level: string; standard: string; maximum: string; grayscale: string; maximumHelp: string;
  starting: string; downloading: (pct: number) => string; running: string; cancel: string; cancelled: string;
  keptOriginal: string; failed: string; stderr: string; noOutput: string;
}

export const compressGsCopy: Record<Lang, CompressGsCopy> = {
  en: {
    level: 'Compression level', standard: 'Standard', maximum: 'Maximum (Ghostscript, beta)', grayscale: 'Grayscale',
    maximumHelp: 'Runs Ghostscript in a Linux system inside your tab and downsamples images to about 72 dpi. Much smaller, lower image quality.',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, running: 'Compressing with Ghostscript…', cancel: 'Cancel', cancelled: 'Cancelled.',
    keptOriginal: 'Ghostscript could not make this PDF smaller, so the original is kept.',
    failed: 'Ghostscript could not compress this file.', stderr: 'Ghostscript output', noOutput: 'Ghostscript finished but produced no file.',
  },
  id: {
    level: 'Tingkat kompresi', standard: 'Standar', maximum: 'Maksimum (Ghostscript, beta)', grayscale: 'Skala abu-abu',
    maximumHelp: 'Menjalankan Ghostscript di sistem Linux di dalam tab Anda dan menurunkan resolusi gambar menjadi sekitar 72 dpi. Jauh lebih kecil, kualitas gambar lebih rendah.',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, running: 'Mengompres dengan Ghostscript…', cancel: 'Batal', cancelled: 'Dibatalkan.',
    keptOriginal: 'Ghostscript tidak bisa memperkecil PDF ini, jadi file asli dipertahankan.',
    failed: 'Ghostscript tidak bisa mengompres file ini.', stderr: 'Keluaran Ghostscript', noOutput: 'Ghostscript selesai tetapi tidak menghasilkan file.',
  },
};
