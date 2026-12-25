import { useEffect, useRef, useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ResultActions } from '@/components/ui/ResultActions';
import { TextArea } from '@/components/ui/TextArea';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { normalizePdf } from '@/tools/pdf/mupdf.client';
import { isPasswordError, loadEditablePdf } from '@/tools/pdf/page-view.lib';
import { addTextLayers, countText, HAS_TEXT_CHARS, pagesToRead, toViewLines, type ViewLine } from '@/tools/pdf/pdf-ocr.lib';
import { getEngine, OcrError, recognize, type OcrReason } from '@/tools/image/ocr.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; opening: string; clear: string; failed: string; password: string; passwordLink: string;
  summary: (pages: number, withText: number) => string; range: string; rangePh: string; rangeBad: string; force: string; forceHint: string;
  direction: string; directions: Record<Direction, string>; directionHint: string; nothing: string; run: string; cancel: string; cancelled: string;
  loading: string; reading: (n: number, total: number, page: number) => string; writing: string;
  done: (read: number, words: number) => string; skipped: (pages: string) => string; empty: (pages: string) => string;
  text: string; page: (n: number) => string; limits: string; wasm: string; noWords: string; errors: Partial<Record<OcrReason, string>>;
}> = {
  en: {
    intro: 'Make a scanned PDF searchable. The words on each page are read on your device and added as an invisible layer, so you can search, select and copy them. The pages themselves look exactly the same. Nothing is uploaded.',
    drop: 'Drop a scanned PDF here or click to browse', dropSub: 'The first use downloads the text reader once (about 6 MB)',
    opening: 'Checking the pages…', clear: 'Start over', failed: 'Could not process this PDF.',
    password: 'This PDF is protected with a password or has editing locked. Remove the protection first with', passwordLink: 'Unlock PDF',
    summary: (pages, withText) => `${pages} page${pages === 1 ? '' : 's'}, ${withText ? `${withText} already with text` : 'none with text yet'}`,
    range: 'Pages to read', rangePh: 'All, or e.g. 1-3, 5', rangeBad: 'No such pages in this PDF. Use e.g. 1-3, 5.',
    force: 'Also read pages that already have text', forceHint: 'Turn this on when the text in the PDF is wrong or unreadable. The old text stays, so searches can find words twice.',
    direction: 'Text direction on the pages', directions: { 0: 'Upright', 90: 'Sideways, reads after turning right', 270: 'Sideways, reads after turning left', 180: 'Upside down' },
    directionHint: 'The text has to be upright for the reader. The pages in the result are not turned.',
    nothing: 'All chosen pages already have text. Tick the box above to read them anyway.',
    run: 'Make it searchable', cancel: 'Cancel', cancelled: 'Cancelled. Nothing was changed.',
    loading: 'Loading the text reader…', reading: (n, total, page) => `Reading page ${page} (${n} of ${total})`, writing: 'Writing the PDF…',
    done: (read, words) => `Done: ${read} page${read === 1 ? '' : 's'} read, ${words} words found.`,
    skipped: p => `Skipped, already with text: page ${p}.`, empty: p => `No text found on page ${p}.`, noWords: 'No text was found on these pages, so there is nothing to add. Check the text direction above, or try a sharper scan.',
    text: 'Text found', page: n => `Page ${n}`,
    limits: 'Best with printed text in Latin letters (English, Indonesian and similar) on a clear scan of about 200 dpi or more. Handwriting, stamps and blurry photos often come out wrong, so check important text such as names and amounts.',
    wasm: 'Running in the slower CPU mode, because this browser has no WebGPU.',
    errors: { 'model-download': 'The text reader could not be downloaded. Check your connection and try again.', 'engine-unsupported': 'This browser can’t run the text reader (WebAssembly SIMD is missing).' },
  },
  id: {
    intro: 'Jadikan PDF hasil scan bisa dicari. Kata-kata di tiap halaman dibaca di perangkat Anda dan ditambahkan sebagai lapisan tak terlihat, sehingga bisa dicari, dipilih, dan disalin. Tampilan halamannya tetap sama persis. Tidak ada yang diunggah.',
    drop: 'Letakkan PDF hasil scan di sini atau klik untuk memilih', dropSub: 'Pemakaian pertama mengunduh pembaca teks sekali (sekitar 6 MB)',
    opening: 'Memeriksa halaman…', clear: 'Mulai lagi', failed: 'PDF ini tidak bisa diproses.',
    password: 'PDF ini dilindungi kata sandi atau dikunci dari pengeditan. Hapus dulu perlindungannya dengan', passwordLink: 'Buka Kunci PDF',
    summary: (pages, withText) => `${pages} halaman, ${withText ? `${withText} sudah berisi teks` : 'belum ada yang berisi teks'}`,
    range: 'Halaman yang dibaca', rangePh: 'Semua, atau mis. 1-3, 5', rangeBad: 'Halaman itu tidak ada di PDF ini. Tulis mis. 1-3, 5.',
    force: 'Baca juga halaman yang sudah berisi teks', forceHint: 'Nyalakan bila teks di PDF salah atau tidak terbaca. Teks lamanya tetap ada, jadi pencarian bisa menemukan kata dua kali.',
    direction: 'Arah teks di halaman', directions: { 0: 'Tegak', 90: 'Menyamping, terbaca setelah diputar ke kanan', 270: 'Menyamping, terbaca setelah diputar ke kiri', 180: 'Terbalik' },
    directionHint: 'Teks harus tegak agar bisa dibaca. Halaman pada hasilnya tidak ikut diputar.',
    nothing: 'Semua halaman yang dipilih sudah berisi teks. Centang kotak di atas untuk tetap membacanya.',
    run: 'Jadikan bisa dicari', cancel: 'Batal', cancelled: 'Dibatalkan. Tidak ada yang diubah.',
    loading: 'Memuat pembaca teks…', reading: (n, total, page) => `Membaca halaman ${page} (${n} dari ${total})`, writing: 'Menulis PDF…',
    done: (read, words) => `Selesai: ${read} halaman dibaca, ${words} kata ditemukan.`,
    skipped: p => `Dilewati karena sudah berisi teks: halaman ${p}.`, empty: p => `Tidak ada teks di halaman ${p}.`, noWords: 'Tidak ada teks yang ditemukan di halaman ini, jadi tidak ada yang ditambahkan. Periksa arah teks di atas, atau coba hasil scan yang lebih tajam.',
    text: 'Teks yang ditemukan', page: n => `Halaman ${n}`,
    limits: 'Paling baik untuk teks cetak berhuruf Latin (Indonesia, Inggris, dan sejenisnya) pada hasil scan yang jelas, sekitar 200 dpi atau lebih. Tulisan tangan, stempel, dan foto buram sering salah terbaca, jadi periksa lagi teks penting seperti nama dan jumlah uang.',
    wasm: 'Berjalan dalam mode CPU yang lebih lambat, karena browser ini tidak punya WebGPU.',
    errors: { 'model-download': 'Pembaca teks tidak bisa diunduh. Periksa koneksi Anda lalu coba lagi.', 'engine-unsupported': 'Browser ini tidak bisa menjalankan pembaca teks (tidak ada WebAssembly SIMD).' },
  },
};

type Direction = 0 | 90 | 180 | 270;
const DIRECTIONS: Direction[] = [0, 90, 270, 180];
interface Result { blob: Blob | null; text: string; read: number; words: number; skipped: number[]; empty: number[]; wasm: boolean }

/** 200 dpi, but no more pixels than the reader needs (and a phone can hold). */
const scaleFor = (w: number, h: number) => Math.min(200 / 72, 2600 / Math.max(w, h));

export default function PdfOcr({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [chars, setChars] = useState<number[]>([]); // characters of text already on each page
  const [opening, setOpening] = useState(false);
  const [range, setRange] = useState('');
  const [force, setForce] = useState(false);
  const [direction, setDirection] = useState<Direction>(0);
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const rendererRef = useRef<PdfRenderer | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null);
  const jobRef = useRef(0); // the running job; a cancelled or replaced job sees a different number and stops

  useEffect(() => () => { jobRef.current++; rendererRef.current?.destroy(); }, []);

  const reset = () => {
    jobRef.current++;
    rendererRef.current?.destroy();
    rendererRef.current = null; bytesRef.current = null;
    setFile(null); setChars([]); setOpening(false); setRange(''); setForce(false); setDirection(0); setProgress(null); setNote(''); setError(''); setLocked(false); setResult(null);
  };

  const onDrop = async (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    reset();
    const job = jobRef.current;
    setFile(f); setOpening(true);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const renderer = await openPdfRenderer(bytes.slice());
      if (job !== jobRef.current) { renderer.destroy(); return; }
      rendererRef.current = renderer;
      // Find out now whether the file can be saved, not after a long read.
      bytesRef.current = bytes;
      await loadEditablePdf(bytes, async () => (bytesRef.current = await normalizePdf(f)));
      const counts: number[] = [];
      for (let i = 1; i <= renderer.pageCount; i++) {
        counts.push(countText(await renderer.pageText(i)));
        if (job !== jobRef.current) return;
      }
      setChars(counts);
    } catch (e) {
      if (job !== jobRef.current) return;
      setFile(null);
      if (isPasswordError(e)) setLocked(true);
      else setError(e instanceof Error ? e.message : t.failed);
    } finally {
      if (job === jobRef.current) setOpening(false);
    }
  };

  const hasText = (n: number) => chars[n - 1] >= HAS_TEXT_CHARS;
  const chosen = pagesToRead(range, chars.length);
  const todo = chosen.filter(n => force || !hasText(n));
  const change = () => { setResult(null); setNote(''); setError(''); };

  const run = async () => {
    const renderer = rendererRef.current;
    if (!renderer || !file || !bytesRef.current) return;
    const job = ++jobRef.current;
    const live = () => job === jobRef.current;
    change();
    setProgress({ percent: 0, label: t.loading });
    try {
      const engine = await getEngine();
      const layers = new Map<number, ViewLine[]>();
      const texts = new Map<number, string>();
      const empty: number[] = [];
      let words = 0;
      for (let k = 0; k < todo.length; k++) {
        if (!live()) return;
        const n = todo[k];
        setProgress({ percent: (k / todo.length) * 100, label: t.reading(k + 1, todo.length, n) });
        await new Promise(r => setTimeout(r)); // let the progress paint: reading blocks this thread
        const { width, height } = await renderer.pageSize(n);
        const scale = scaleFor(width, height);
        const canvas = await renderer.renderCanvas(n, scale, direction);
        if (!live()) return;
        try {
          const found = await recognize(canvas);
          layers.set(n - 1, toViewLines(found.lines, scale));
          texts.set(n, found.text);
          words += found.text.split(/\s+/).filter(Boolean).length;
        } catch (e) {
          if (!(e instanceof OcrError && e.reason === 'no-text')) throw e;
          empty.push(n);
        }
        canvas.width = canvas.height = 0; // free the pixels now
      }
      if (!live()) return;
      setProgress({ percent: 100, label: t.writing });
      const skipped = chosen.filter(n => !todo.includes(n));
      for (const n of skipped) texts.set(n, await renderer.pageLines(n));
      const doc = words ? await loadEditablePdf(bytesRef.current!, () => normalizePdf(file)) : null;
      const out = doc && await addTextLayers(doc, layers, direction);
      if (!live()) return;
      setResult({
        blob: out ? new Blob([out as BlobPart], { type: 'application/pdf' }) : null,
        text: [...texts].filter(([, s]) => s).sort(([a], [b]) => a - b).map(([n, s]) => `--- ${t.page(n)} ---\n${s}`).join('\n\n'),
        read: todo.length, words, skipped, empty, wasm: engine.backend === 'wasm',
      });
    } catch (e) {
      if (!live()) return;
      setError((e instanceof OcrError && t.errors[e.reason]) || (e instanceof Error ? e.message : t.failed));
    } finally {
      if (live()) setProgress(null);
    }
  };

  const cancel = () => { jobRef.current++; setProgress(null); setNote(t.cancelled); };

  const baseName = file ? file.name.replace(/\.pdf$/i, '') : 'document';
  const busy = progress !== null;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file && (
        <Dropzone onDrop={onDrop} accept="application/pdf,.pdf" multiple={false}>
          <div className="space-y-1">
            <p className="text-lg font-bold">{t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}
      {opening && <p className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {locked && <Alert variant="error">{t.password} <a className="font-bold underline" href={localizePath('/tools/pdf-unlock', lang)}>{t.passwordLink}</a>.</Alert>}

      {file && chars.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-words text-sm"><span className="font-bold">{file.name}</span> — <span data-testid="ocr-summary">{t.summary(chars.length, chars.filter(c => c >= HAS_TEXT_CHARS).length)}</span></p>
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>

          <fieldset disabled={busy} className="space-y-3">
            <div className="flex flex-wrap gap-4">
              <label className="block space-y-1 text-sm font-bold">
                <span>{t.range}</span>
                <input value={range} onChange={e => { change(); setRange(e.target.value); }} placeholder={t.rangePh} className="block w-52 border-2 border-border bg-background px-2 py-1.5 font-normal" />
              </label>
              <label className="block min-w-0 space-y-1 text-sm font-bold">
                <span>{t.direction}</span>
                <select value={direction} onChange={e => { change(); setDirection(Number(e.target.value) as Direction); }} className="block w-full max-w-full border-2 border-border bg-background px-2 py-1.5 font-normal">
                  {DIRECTIONS.map(d => <option key={d} value={d}>{t.directions[d]}</option>)}
                </select>
                {direction !== 0 && <span className="block text-xs font-normal text-muted-foreground">{t.directionHint}</span>}
              </label>
            </div>
            {chars.some((_, i) => hasText(i + 1)) && (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={force} onChange={e => { change(); setForce(e.target.checked); }} />
                <span><span className="font-bold">{t.force}</span><span className="block text-xs text-muted-foreground">{t.forceHint}</span></span>
              </label>
            )}
          </fieldset>

          {!chosen.length ? <p className="text-sm text-muted-foreground">{t.rangeBad}</p> : !todo.length && <p className="text-sm text-muted-foreground">{t.nothing}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void run()} disabled={busy || !todo.length}>{t.run}</Button>
            {busy && <Button variant="secondary" onClick={cancel}>{t.cancel}</Button>}
          </div>
          {progress && <ProgressBar percent={progress.percent} label={progress.label} />}
          {note && <p className="text-sm text-muted-foreground">{note}</p>}
        </div>
      )}
      {error && <Alert variant="error">{error}</Alert>}

      {result && (
        <div className="space-y-3">
          <div data-testid="ocr-report" className="space-y-1 text-sm">
            {result.words > 0 ? <p className="font-bold">{t.done(result.read, result.words)}</p> : <p className="font-bold">{t.noWords}</p>}
            {result.words > 0 && result.empty.length > 0 && <p>{t.empty(result.empty.join(', '))}</p>}
            {result.skipped.length > 0 && <p>{t.skipped(result.skipped.join(', '))}</p>}
            {result.wasm && <p className="text-xs text-muted-foreground">{t.wasm}</p>}
          </div>
          {result.blob && <ResultActions blob={result.blob} filename={`${baseName}-searchable.pdf`} />}
          {result.text && (
            <>
              <TextArea label={t.text} value={result.text} readOnly rows={10} />
              <ResultActions blob={new Blob([result.text], { type: 'text/plain' })} filename={`${baseName}.txt`} />
            </>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t.limits}</p>
    </div>
  );
}
