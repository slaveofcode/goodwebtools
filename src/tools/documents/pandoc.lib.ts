/** Pandoc argument building and copy for the Document Converter (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export type PandocTarget = 'docx' | 'odt' | 'epub' | 'html' | 'md' | 'rst' | 'latex' | 'txt';

export const PANDOC_TARGETS: { value: PandocTarget; label: string; ext: string }[] = [
  { value: 'docx', label: 'Word (.docx)', ext: 'docx' },
  { value: 'odt', label: 'OpenDocument (.odt)', ext: 'odt' },
  { value: 'epub', label: 'EPUB (.epub)', ext: 'epub' },
  { value: 'html', label: 'HTML (.html)', ext: 'html' },
  { value: 'md', label: 'Markdown (.md)', ext: 'md' },
  { value: 'rst', label: 'reStructuredText (.rst)', ext: 'rst' },
  { value: 'latex', label: 'LaTeX (.tex)', ext: 'tex' },
  { value: 'txt', label: 'Plain text (.txt)', ext: 'txt' },
];

const INPUT_EXTS = ['md', 'markdown', 'docx', 'odt', 'epub', 'html', 'htm', 'rst', 'tex', 'txt'];
export const PANDOC_INPUT_ACCEPT = INPUT_EXTS.map(e => `.${e}`).join(',');

const extOf = (name: string) => (name.match(/\.([^./\\]+)$/)?.[1] ?? '').toLowerCase();

export function isPandocInput(name: string): boolean {
  return INPUT_EXTS.includes(extOf(name));
}

/**
 * Arguments for `pandoc` (run in /mnt/io). Pandoc infers the input format from the
 * extension; `.txt` has no pandoc reader of its own, so it is read as Markdown.
 * The output never takes the input's name (`a.md` -> md gives `a-converted.md`).
 */
export function pandocArgs(
  inName: string,
  to: PandocTarget,
  opts: { toc?: boolean; standalone?: boolean },
): { args: string[]; outName: string } {
  const target = PANDOC_TARGETS.find(t => t.value === to) ?? PANDOC_TARGETS[0];
  const dot = inName.lastIndexOf('.');
  const stem = dot > 0 ? inName.slice(0, dot) : inName;
  let outName = `${stem}.${target.ext}`;
  if (outName === inName) outName = `${stem}-converted.${target.ext}`;

  const args = [inName];
  if (extOf(inName) === 'txt') args.push('-f', 'markdown');
  args.push('-o', outName);
  if (to === 'txt') args.push('-t', 'plain');
  // A table of contents in HTML only renders in a full document.
  const standalone = !!opts.standalone || (!!opts.toc && to === 'html');
  if (standalone) args.push('-s');
  if (standalone && to === 'html') args.push('--embed-resources');
  if (opts.toc) args.push('--toc');
  return { args, outName };
}

export interface ConvertCopy {
  intro: string; drop: string; dropSub: string; formats: string;
  to: string; toc: string; standalone: string; standaloneHint: string;
  convert: string; cancel: string; another: string; download: string;
  starting: string; downloading: (pct: number) => string; converting: string; done: (name: string) => string;
  cancelled: string; unsupported: string; failed: string; stderr: string; noOutput: string;
}

export const convertCopy: Record<Lang, ConvertCopy> = {
  en: {
    intro: 'Convert documents between Markdown, Word, OpenDocument, EPUB, HTML, reStructuredText, LaTeX and plain text with Pandoc, running in a Linux system inside your browser tab. Your file stays on your device.',
    drop: 'Drop a document to convert', dropSub: 'Converted on your device — no upload.',
    formats: 'Accepted: .md, .markdown, .docx, .odt, .epub, .html, .htm, .rst, .tex, .txt',
    to: 'Convert to', toc: 'Add a table of contents', standalone: 'Standalone document', standaloneHint: 'Adds a full header (HTML also embeds images and styles).',
    convert: 'Convert', cancel: 'Cancel', another: 'Convert another', download: 'Download',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, converting: 'Converting with Pandoc…', done: n => `Converted: ${n}`,
    cancelled: 'Cancelled.', unsupported: 'This file type is not supported. Use one of the accepted types.', failed: 'Pandoc could not convert this file.', stderr: 'Pandoc output', noOutput: 'Pandoc finished but produced no file.',
  },
  id: {
    intro: 'Konversi dokumen antara Markdown, Word, OpenDocument, EPUB, HTML, reStructuredText, LaTeX, dan teks biasa dengan Pandoc, yang berjalan di sistem Linux di dalam tab browser Anda. File Anda tetap di perangkat.',
    drop: 'Letakkan dokumen untuk dikonversi', dropSub: 'Dikonversi di perangkat Anda — tanpa unggahan.',
    formats: 'Didukung: .md, .markdown, .docx, .odt, .epub, .html, .htm, .rst, .tex, .txt',
    to: 'Konversi ke', toc: 'Tambahkan daftar isi', standalone: 'Dokumen mandiri', standaloneHint: 'Menambahkan header lengkap (HTML juga menyematkan gambar dan gaya).',
    convert: 'Konversi', cancel: 'Batal', another: 'Konversi yang lain', download: 'Unduh',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, converting: 'Mengonversi dengan Pandoc…', done: n => `Selesai: ${n}`,
    cancelled: 'Dibatalkan.', unsupported: 'Jenis file ini tidak didukung. Pakai salah satu jenis yang didukung.', failed: 'Pandoc tidak bisa mengonversi file ini.', stderr: 'Keluaran Pandoc', noOutput: 'Pandoc selesai tetapi tidak menghasilkan file.',
  },
};
