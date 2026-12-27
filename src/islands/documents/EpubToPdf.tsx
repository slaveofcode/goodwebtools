import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ResultActions } from '@/components/ui/ResultActions';
import { inspectEpub, type EpubFacts, type EpubPdfOptions } from '@/tools/documents/epub-pdf.lib';
import type { EpubPdfRequest } from '@/tools/documents/epub-pdf.worker';
import EpubPdfWorker from '@/tools/documents/epub-pdf.worker?worker';
import { formatBytes } from '@/tools/image/canvas.lib';
import { workerJob } from '@/tools/worker-job';
import { localizePath, type Lang } from '@/i18n/config';

type Paper = 'a4' | 'a5' | 'b5' | 'letter' | 'book';
type Margin = 'small' | 'normal' | 'wide';
const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; opening: string; clear: string; bad: string; locked: string; fixed: string; scripts: (s: string) => string; names: Record<string, string>; reader: string; by: string;
  paper: string; papers: Record<Paper, string>; size: string; font: string; fonts: Record<EpubPdfOptions['font'], string>; margin: string; margins: Record<Margin, string>; spacing: string; asBook: string; numbers: string;
  run: string; working: string; cancel: string; failed: string; done: (pages: number, size: string) => string; note: string;
}> = {
  en: {
    intro: 'Turn an EPUB e-book into a PDF you can print or open anywhere. The text stays real text, with chapters as bookmarks. Made on your device; nothing is uploaded.', drop: 'Drop an EPUB here or click to browse', dropSub: 'The first use loads the page engine once (about 10 MB)',
    opening: 'Opening…', clear: 'Another book', bad: 'This is not an EPUB, or the file is damaged.', locked: 'This book has a copy lock (DRM) from the shop that sold it. It can only be read in that shop’s app and can’t be converted here.',
    fixed: 'Every page of this book has a fixed design (often comics and children’s books). The pages will be laid out again, so they can look different.', scripts: s => `This book contains ${s}. The PDF engine has no letters for that, so those parts may be missing unless the book brings its own font. Check the PDF.`,
    names: { Arabic: 'Arabic', Hebrew: 'Hebrew', Thai: 'Thai', 'Hindi and other Indian scripts': 'Hindi or another Indian script', 'Javanese and Balinese script': 'Javanese or Balinese script', emoji: 'emoji' }, reader: 'Read the book in EPUB Reader instead', by: 'by',
    paper: 'Page size', papers: { a4: 'A4', a5: 'A5 (half of A4)', b5: 'B5', letter: 'US Letter', book: 'Book 6 × 9 inch' }, size: 'Letter size', font: 'Letters', fonts: { book: 'As in the book', serif: 'Serif (Times style)', sans: 'Sans-serif (Helvetica style)' }, margin: 'Margins', margins: { small: 'Small', normal: 'Normal', wide: 'Wide' }, spacing: 'Line spacing', asBook: 'As in the book', numbers: 'Page numbers',
    run: 'Make the PDF', working: 'Laying out the pages…', cancel: 'Stop', failed: 'This book could not be converted. The file may be damaged or too big for this device.', done: (p, s) => `Done: ${p} page${p === 1 ? '' : 's'}, ${s}.`,
    note: 'Convert only books you may use this way: your own work, free books, or as the shop and the law allow.',
  },
  id: {
    intro: 'Ubah e-book EPUB menjadi PDF yang bisa dicetak atau dibuka di mana saja. Teksnya tetap teks asli, dengan bab sebagai bookmark. Dibuat di perangkat Anda; tidak ada yang diunggah.', drop: 'Letakkan EPUB di sini atau klik untuk memilih', dropSub: 'Pemakaian pertama memuat mesin halaman sekali (sekitar 10 MB)',
    opening: 'Membuka…', clear: 'Buku lain', bad: 'Ini bukan EPUB, atau berkasnya rusak.', locked: 'Buku ini dikunci (DRM) oleh toko yang menjualnya. Buku hanya bisa dibaca di aplikasi toko itu dan tidak bisa diubah di sini.',
    fixed: 'Setiap halaman buku ini punya desain tetap (biasanya komik dan buku anak). Halamannya akan disusun ulang, jadi tampilannya bisa berbeda.', scripts: s => `Buku ini memuat ${s}. Mesin PDF tidak punya hurufnya, jadi bagian itu bisa hilang kecuali bukunya membawa font sendiri. Periksa PDF-nya.`,
    names: { Arabic: 'huruf Arab', Hebrew: 'huruf Ibrani', Thai: 'huruf Thai', 'Hindi and other Indian scripts': 'huruf Hindi atau aksara India lain', 'Javanese and Balinese script': 'aksara Jawa atau Bali', emoji: 'emoji' }, reader: 'Baca bukunya di Pembaca EPUB saja', by: 'oleh',
    paper: 'Ukuran halaman', papers: { a4: 'A4', a5: 'A5 (setengah A4)', b5: 'B5', letter: 'US Letter', book: 'Buku 6 × 9 inci' }, size: 'Ukuran huruf', font: 'Huruf', fonts: { book: 'Seperti di buku', serif: 'Berkait (gaya Times)', sans: 'Tanpa kait (gaya Helvetica)' }, margin: 'Margin', margins: { small: 'Kecil', normal: 'Normal', wide: 'Lebar' }, spacing: 'Jarak baris', asBook: 'Seperti di buku', numbers: 'Nomor halaman',
    run: 'Buat PDF', working: 'Menyusun halaman…', cancel: 'Hentikan', failed: 'Buku ini tidak bisa diubah. Berkasnya mungkin rusak atau terlalu besar untuk perangkat ini.', done: (p, s) => `Selesai: ${p} halaman, ${s}.`,
    note: 'Ubah hanya buku yang memang boleh Anda pakai seperti ini: karya sendiri, buku gratis, atau sesuai aturan toko dan hukum.',
  },
};

const PAPERS: Record<Paper, [number, number]> = { a4: [595.28, 841.89], a5: [419.53, 595.28], b5: [498.9, 708.66], letter: [612, 792], book: [432, 648] };
const MARGINS: Record<Margin, number> = { small: 0.05, normal: 0.09, wide: 0.14 };
const select = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';

export default function EpubToPdf({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [book, setBook] = useState<{ name: string; bytes: Uint8Array; facts: EpubFacts } | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [paper, setPaper] = useState<Paper>('a5');
  const [size, setSize] = useState(11);
  const [font, setFont] = useState<EpubPdfOptions['font']>('book');
  const [margin, setMargin] = useState<Margin>('normal');
  const [spacing, setSpacing] = useState('');
  const [numbers, setNumbers] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ blob: Blob; pages: number } | null>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);

  const stop = () => { job.current?.abort(); job.current = null; setProgress(null); };
  const reset = () => { stop(); setBook(null); setError(''); setResult(null); };
  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    reset(); setOpening(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      setBook({ name: f.name, bytes, facts: inspectEpub(bytes) });
    } catch { setError(t.bad); } finally { setOpening(false); }
  };
  const change = <T,>(set: (v: T) => void) => (v: T) => { stop(); setResult(null); setError(''); set(v); };

  const run = async () => {
    if (!book) return;
    stop(); setResult(null); setError(''); setProgress(0);
    const ctl = new AbortController(); job.current = ctl;
    const [width, height] = PAPERS[paper];
    const request: EpubPdfRequest = { bytes: book.bytes, options: { width, height, size, margin: Math.round(width * MARGINS[margin]), font, spacing: spacing ? Number(spacing) : null, numbers } };
    try {
      const out = await workerJob<{ bytes: Uint8Array<ArrayBuffer>; pages: number }>(new EpubPdfWorker(), request, ctl.signal, p => setProgress(p * 100));
      setResult({ blob: new Blob([out.bytes], { type: 'application/pdf' }), pages: out.pages });
    } catch { if (!ctl.signal.aborted) setError(t.failed); } finally { if (job.current === ctl) { job.current = null; setProgress(null); } }
  };

  const facts = book?.facts;
  const list = (s: string[]) => new Intl.ListFormat(lang, { type: 'conjunction' }).format(s.map(x => t.names[x] ?? x));
  const n = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');

  return (
    <div className="space-y-4">
      {!book && !opening && (
        <>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <Dropzone onDrop={f => void open(f)} accept="application/epub+zip,.epub" multiple={false}>
            <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
          </Dropzone>
        </>
      )}
      {opening && <p role="status" className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {book && facts && (
        <>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="min-w-0 break-words text-sm" data-testid="epub-title"><strong>{facts.title || book.name}</strong>{facts.author && ` ${t.by} ${facts.author}`}</p>
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>
          {facts.locked ? <Alert variant="error">{t.locked}</Alert> : (
            <>
              {facts.fixed && <p role="status" className="border-2 border-border bg-muted p-3 text-sm">{t.fixed}</p>}
              {facts.scripts.length > 0 && <p role="status" className="border-2 border-border bg-yellow-300 p-3 text-sm text-black">{t.scripts(list(facts.scripts))} <a className="font-bold underline" href={localizePath('/tools/epub-reader', lang)}>{t.reader}</a>.</p>}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block space-y-1 text-sm font-bold"><span>{t.paper}</span>
                  <select value={paper} onChange={e => change(setPaper)(e.target.value as Paper)} className={select}>{(Object.keys(PAPERS) as Paper[]).map(k => <option key={k} value={k}>{t.papers[k]}</option>)}</select></label>
                <label className="block space-y-1 text-sm font-bold"><span>{t.size}</span>
                  <select value={size} onChange={e => change(setSize)(Number(e.target.value))} className={select}>{[8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24].map(k => <option key={k} value={k}>{k} pt</option>)}</select></label>
                <label className="block space-y-1 text-sm font-bold"><span>{t.font}</span>
                  <select value={font} onChange={e => change(setFont)(e.target.value as EpubPdfOptions['font'])} className={select}>{(['book', 'serif', 'sans'] as const).map(k => <option key={k} value={k}>{t.fonts[k]}</option>)}</select></label>
                <label className="block space-y-1 text-sm font-bold"><span>{t.margin}</span>
                  <select value={margin} onChange={e => change(setMargin)(e.target.value as Margin)} className={select}>{(Object.keys(MARGINS) as Margin[]).map(k => <option key={k} value={k}>{t.margins[k]}</option>)}</select></label>
                <label className="block space-y-1 text-sm font-bold"><span>{t.spacing}</span>
                  <select value={spacing} onChange={e => change(setSpacing)(e.target.value)} className={select}><option value="">{t.asBook}</option>{[1.15, 1.3, 1.5, 1.8, 2].map(k => <option key={k} value={k}>{n(k)}</option>)}</select></label>
                <label className="flex items-center gap-2 self-end py-2 text-sm"><input type="checkbox" checked={numbers} onChange={e => change(setNumbers)(e.target.checked)} />{t.numbers}</label>
              </div>
              {progress === null ? <Button onClick={() => void run()}>{t.run}</Button>
                : <div className="space-y-2"><ProgressBar percent={progress} label={t.working} /><Button variant="secondary" onClick={stop}>{t.cancel}</Button></div>}
              {result && (
                <div className="space-y-2">
                  <p role="status" data-testid="epub-done" className="text-sm font-bold">{t.done(result.pages, formatBytes(result.blob.size))}</p>
                  <ResultActions blob={result.blob} filename={`${book.name.replace(/\.epub$/i, '')}.pdf`} />
                </div>
              )}
            </>
          )}
          <p className="text-xs text-muted-foreground">{t.note}</p>
        </>
      )}
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
