/** Font conversion helpers (fontTools in the Linux engine). Pure parts are unit-tested. */
import type { Lang } from '@/i18n/config';

export type FontTarget = 'ttf' | 'otf' | 'woff' | 'woff2';
export type Outline = 'ttf' | 'otf';

export const FONT_ACCEPT = '.ttf,.otf,.woff,.woff2';
export const isFontName = (name: string): boolean => /\.(ttf|otf|woff2?)$/i.test(name);

/** Longest subset text accepted (characters, UTF-16 units). */
export const SUBSET_MAX = 10000;
/** Printable ASCII, U+0020–U+007E. */
export const BASIC_LATIN = Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i)).join('');

/** Null when `text` is fine to pass as one `--text=` argument, else a message. */
export function validateSubset(text: string): string | null {
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f]/.test(text)) return 'The subset text contains control characters (tabs, line breaks…). Remove them.';
  if (text.length > SUBSET_MAX) return `The subset text can be at most ${SUBSET_MAX} characters.`;
  return null;
}

/**
 * Outline type of a font from its first bytes: sfnt version (`OTTO` = CFF, `0x00010000` or `true` = TrueType),
 * or for WOFF/WOFF2 the wrapped flavor at offset 4. Null when it is not a font.
 */
export function detectOutline(b: Uint8Array): Outline | null {
  if (b.length < 4) return null;
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  let o = 0;
  const head = tag(0);
  if (head === 'wOFF' || head === 'wOF2') { if (b.length < 8) return null; o = 4; }
  const t = tag(o);
  if (t === 'OTTO') return 'otf';
  if (t === 'true' || (b[o] === 0 && b[o + 1] === 1 && b[o + 2] === 0 && b[o + 3] === 0)) return 'ttf';
  return null;
}

/** Output name: the stem with the target extension; `-subset` when subsetting, `-converted` when it would equal the input. */
export function fontOutName(inName: string, to: FontTarget, subset = false): string {
  const stem = inName.replace(/\.[^.]+$/, '') || 'font';
  const out = `${stem}${subset ? '-subset' : ''}.${to}`;
  return out === inName ? `${stem}-converted.${to}` : out;
}

/**
 * Command for the engine (run in the run's working directory, relative names).
 * No subset: `python3 /usr/share/gwt/font.py IN OUT ttf|woff|woff2` (ttf = plain sfnt, also used for .otf).
 * With a subset: `pyftsubset IN --text=… [--flavor=woff|woff2] --output-file=OUT`.
 * Does not convert between TrueType and CFF outlines. Throws when the subset text is invalid.
 */
export function fontArgs(inName: string, to: FontTarget, subset?: string): { cmd: 'python3' | 'pyftsubset'; args: string[]; outName: string } {
  if (subset) {
    const bad = validateSubset(subset);
    if (bad) throw new Error(bad);
    const outName = fontOutName(inName, to, true);
    const args = [inName, `--text=${subset}`];
    if (to === 'woff' || to === 'woff2') args.push(`--flavor=${to}`);
    args.push(`--output-file=${outName}`);
    return { cmd: 'pyftsubset', args, outName };
  }
  const outName = fontOutName(inName, to);
  const flavor = to === 'woff' || to === 'woff2' ? to : 'ttf';
  return { cmd: 'python3', args: ['/usr/share/gwt/font.py', inName, outName, flavor], outName };
}

/** Make names unique within a batch: `a.woff2`, `a-2.woff2`, ... (case-insensitive, unicode kept). */
export function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((n) => {
    const dot = n.lastIndexOf('.');
    const stem = dot > 0 ? n.slice(0, dot) : n;
    const ext = dot > 0 ? n.slice(dot) : '';
    let out = n;
    for (let i = 2; seen.has(out.toLowerCase()); i++) out = `${stem}-${i}${ext}`;
    seen.add(out.toLowerCase());
    return out;
  });
}

/** Percent change from `before` to `after` bytes, rounded; 0 when `before` is 0. */
export function fontSizeDelta(before: number, after: number): number {
  return before > 0 ? Math.round(((after - before) / before) * 100) : 0;
}

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

export interface FontCopy {
  intro: string; drop: string; dropSub: string; format: string; plain: string; woffLabel: string; woff2Label: string;
  subsetTitle: string; subsetHelp: string; subsetPlaceholder: string; basicLatin: string; clear: string; chars: (n: number) => string;
  convert: (n: number) => string; cancel: string; another: string; download: string; downloadZip: string;
  starting: string; downloading: (pct: number) => string; converting: (i: number, n: number, name: string) => string;
  done: (n: number) => string; cancelled: string; notFont: (n: number) => string; failed: (name: string) => string;
  elapsed: (s: number) => string; stderr: string; noOutput: string; note: string; running: string; sizes: (b: string, a: string, pct: number) => string;
}

export const fontCopy: Record<Lang, FontCopy> = {
  en: {
    intro: 'Convert fonts between TTF, OTF, WOFF and WOFF2, and optionally keep only the characters you need, with fontTools running in a Linux system inside your browser tab. Your fonts stay on your device.',
    drop: 'Drop fonts to convert', dropSub: 'TTF, OTF, WOFF or WOFF2. Converted on your device, no upload. Several files download as one ZIP.',
    format: 'Output format', plain: 'Plain font file (.ttf for TrueType, .otf for CFF)', woffLabel: 'WOFF (web font)', woff2Label: 'WOFF2 (smallest web font)',
    subsetTitle: 'Keep only some characters (subset)', subsetHelp: 'Type or paste the characters to keep. Everything else is removed from the font, which makes the file much smaller. Leave empty to keep the whole font.',
    subsetPlaceholder: 'e.g. ABCabc 0123456789', basicLatin: 'Keep basic Latin', clear: 'Clear', chars: n => `${n} characters`,
    convert: n => (n > 1 ? `Convert ${n} fonts` : 'Convert font'), cancel: 'Cancel', another: 'Start over', download: 'Download', downloadZip: 'Download all as ZIP',
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`,
    converting: (i, n, name) => `Converting ${i} of ${n}: ${name}`,
    done: n => `Converted ${n} ${n === 1 ? 'font' : 'fonts'}.`, cancelled: 'Cancelled.',
    notFont: n => `${n} ${n === 1 ? 'file was' : 'files were'} skipped because it is not a TTF, OTF, WOFF or WOFF2 font.`,
    failed: name => `Could not convert ${name}.`, stderr: 'fontTools output', noOutput: 'fontTools finished but produced no font.',
    note: 'Wrapping and unwrapping only: this does not convert TrueType outlines (.ttf) into CFF outlines (.otf) or back. A plain output keeps the font\'s own type, so a TrueType font saves as .ttf and a CFF font as .otf.',
    elapsed: s => `${s}s elapsed`,
    running: 'Large fonts can take up to a minute each.',
    sizes: (b, a, pct) => `${b} → ${a} (${pct > 0 ? '+' : ''}${pct}%)`,
  },
  id: {
    intro: 'Konversi font antara TTF, OTF, WOFF, dan WOFF2, dan bila perlu simpan hanya karakter yang dibutuhkan, dengan fontTools yang berjalan di sistem Linux di dalam tab browser Anda. Font Anda tetap di perangkat.',
    drop: 'Letakkan font untuk dikonversi', dropSub: 'TTF, OTF, WOFF, atau WOFF2. Dikonversi di perangkat Anda, tanpa unggahan. Beberapa file diunduh sebagai satu ZIP.',
    format: 'Format keluaran', plain: 'File font biasa (.ttf untuk TrueType, .otf untuk CFF)', woffLabel: 'WOFF (font web)', woff2Label: 'WOFF2 (font web terkecil)',
    subsetTitle: 'Simpan hanya sebagian karakter (subset)', subsetHelp: 'Ketik atau tempel karakter yang ingin disimpan. Karakter lain dibuang dari font sehingga file jauh lebih kecil. Kosongkan untuk menyimpan seluruh font.',
    subsetPlaceholder: 'mis. ABCabc 0123456789', basicLatin: 'Simpan Latin dasar', clear: 'Hapus', chars: n => `${n} karakter`,
    convert: n => (n > 1 ? `Konversi ${n} font` : 'Konversi font'), cancel: 'Batal', another: 'Mulai ulang', download: 'Unduh', downloadZip: 'Unduh semua sebagai ZIP',
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`,
    converting: (i, n, name) => `Mengonversi ${i} dari ${n}: ${name}`,
    done: n => `${n} font selesai dikonversi.`, cancelled: 'Dibatalkan.',
    notFont: n => `${n} file dilewati karena bukan font TTF, OTF, WOFF, atau WOFF2.`,
    failed: name => `Tidak bisa mengonversi ${name}.`, stderr: 'Keluaran fontTools', noOutput: 'fontTools selesai tetapi tidak menghasilkan font.',
    note: 'Hanya membungkus dan membuka bungkus: ini tidak mengubah outline TrueType (.ttf) menjadi outline CFF (.otf) atau sebaliknya. Keluaran biasa mempertahankan jenis font aslinya, jadi font TrueType disimpan sebagai .ttf dan font CFF sebagai .otf.',
    elapsed: s => `${s} detik berlalu`,
    running: 'Font besar bisa memakan waktu hingga satu menit per file.',
    sizes: (b, a, pct) => `${b} → ${a} (${pct > 0 ? '+' : ''}${pct}%)`,
  },
};
