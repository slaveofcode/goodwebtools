import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ResultActions } from '@/components/ui/ResultActions';
import { CopyButton } from '@/components/ui/CopyButton';
import { isPasswordError } from '@/tools/pdf/page-view.lib';
import { countText, pagesToRead } from '@/tools/pdf/pdf-ocr.lib';
import { joinPages, pageText, type Run, type TextMode } from '@/tools/pdf/pdf-text.lib';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; reading: (n: number, total: number) => string; clear: string; failed: string; password: string; passwordLink: string; range: string; rangePh: string; rangeBad: string;
  mode: string; modes: Record<TextMode, string>; hints: Record<TextMode, string>; marks: string; page: (n: number) => string; stats: (pages: number, words: string, chars: string) => string; scanned: (pages: string) => string; allScanned: string; ocr: string; text: string; copy: string; part: string; garbled: string;
}> = {
  en: {
    intro: 'Take the text out of a PDF as plain text you can copy, search or save as .txt. Read on your device; nothing is uploaded.', drop: 'Drop a PDF here or click to browse', dropSub: 'Works with PDFs whose text you can select',
    reading: (n, total) => `Reading page ${n} of ${total}`, clear: 'Another PDF', failed: 'This PDF could not be read. It may be damaged.', password: 'This PDF is protected with a password. Remove it first with', passwordLink: 'Unlock PDF',
    range: 'Pages', rangePh: 'All, or e.g. 1-3, 5', rangeBad: 'No such pages in this PDF. Use e.g. 1-3, 5.', mode: 'Layout', modes: { paragraphs: 'Paragraphs', lines: 'Line by line', layout: 'As on the page' },
    hints: { paragraphs: 'Joins the lines of each paragraph and mends words split at the end of a line. Best for articles, translating and AI chats.', lines: 'Every line of the page stays a line of its own. Best for lists, poems and addresses.', layout: 'Uses spaces to keep columns under each other. Best for tables and invoices; view it in a fixed-width font.' },
    marks: 'Show page numbers between pages', page: n => `--- Page ${n} ---`, stats: (p, w, c) => `${p} page${p === 1 ? '' : 's'} · ${w} words · ${c} characters`,
    scanned: p => `No text on page ${p}. These may be scans or pictures. To read them, use`, allScanned: 'There is no text in this PDF. It is probably a scan, where each page is a picture. To read it, use', ocr: 'Searchable PDF (OCR)', text: 'Text', copy: 'Copy all text', part: 'Only the first part is shown here. Copy and download give you everything.',
    garbled: 'If the text looks like nonsense, the PDF doesn’t say which letters its symbols stand for. OCR usually helps then.',
  },
  id: {
    intro: 'Ambil teks dari PDF menjadi teks biasa yang bisa disalin, dicari, atau disimpan sebagai .txt. Dibaca di perangkat Anda; tidak ada yang diunggah.', drop: 'Letakkan PDF di sini atau klik untuk memilih', dropSub: 'Untuk PDF yang teksnya bisa dipilih',
    reading: (n, total) => `Membaca halaman ${n} dari ${total}`, clear: 'PDF lain', failed: 'PDF ini tidak bisa dibaca. Mungkin berkasnya rusak.', password: 'PDF ini dilindungi kata sandi. Hapus dulu dengan', passwordLink: 'Buka Kunci PDF',
    range: 'Halaman', rangePh: 'Semua, atau mis. 1-3, 5', rangeBad: 'Halaman itu tidak ada di PDF ini. Tulis mis. 1-3, 5.', mode: 'Susunan', modes: { paragraphs: 'Paragraf', lines: 'Baris per baris', layout: 'Seperti di halaman' },
    hints: { paragraphs: 'Menggabungkan baris tiap paragraf dan menyambung kata yang terpotong di ujung baris. Cocok untuk artikel, terjemahan, dan chat AI.', lines: 'Setiap baris di halaman tetap menjadi satu baris. Cocok untuk daftar, puisi, dan alamat.', layout: 'Memakai spasi supaya kolom tetap sejajar. Cocok untuk tabel dan faktur; lihat dengan huruf berlebar tetap.' },
    marks: 'Tampilkan nomor halaman di antara halaman', page: n => `--- Halaman ${n} ---`, stats: (p, w, c) => `${p} halaman · ${w} kata · ${c} karakter`,
    scanned: p => `Tidak ada teks di halaman ${p}. Mungkin berupa hasil scan atau gambar. Untuk membacanya, pakai`, allScanned: 'Tidak ada teks di PDF ini. Kemungkinan ini hasil scan, yang tiap halamannya berupa gambar. Untuk membacanya, pakai', ocr: 'PDF Bisa Dicari (OCR)', text: 'Teks', copy: 'Salin semua teks', part: 'Yang tampil di sini hanya bagian awalnya. Salin dan unduh memberi semuanya.',
    garbled: 'Bila teksnya kacau, PDF ini tidak menyebutkan huruf apa yang diwakili simbolnya. Biasanya OCR bisa membantu.',
  },
};
const MODES: TextMode[] = ['paragraphs', 'lines', 'layout'];
const SHOWN = 200_000;

export default function PdfToText({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<Run[][] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [range, setRange] = useState('');
  const [mode, setMode] = useState<TextMode>('paragraphs');
  const [marks, setMarks] = useState(true);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const job = useRef(0);

  useEffect(() => () => { job.current++; }, []);
  const reset = () => { job.current++; setFile(null); setPages(null); setProgress(null); setRange(''); setError(''); setLocked(false); };

  const open = async (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) return;
    reset();
    const mine = job.current;
    let pdf: PdfRenderer | null = null;
    setFile(f); setProgress({ done: 0, total: 0 });
    try {
      pdf = await openPdfRenderer(new Uint8Array(await f.arrayBuffer()));
      const all: Run[][] = [];
      for (let n = 1; n <= pdf.pageCount; n++) {
        if (mine !== job.current) return;
        setProgress({ done: n, total: pdf.pageCount });
        all.push(await pdf.pageRuns(n));
      }
      if (mine === job.current) setPages(all);
    } catch (e) {
      if (mine !== job.current) return;
      setFile(null);
      if (isPasswordError(e)) setLocked(true); else setError(t.failed);
    } finally {
      pdf?.destroy();
      if (mine === job.current) setProgress(null);
    }
  };

  const chosen = useMemo(() => (pages ? pagesToRead(range, pages.length) : []), [pages, range]);
  const texts = useMemo(() => chosen.map(n => ({ n, text: pageText(pages![n - 1], mode) })), [chosen, pages, mode]);
  const text = useMemo(() => joinPages(texts, marks && texts.length > 1 ? t.page : null), [texts, marks, t]);
  const blob = useMemo(() => new Blob([text], { type: 'text/plain;charset=utf-8' }), [text]);
  const empty = chosen.filter(n => !countText(pages![n - 1].map(r => r.text)));
  const count = useMemo(() => { const all = texts.map(x => x.text).join('\n'); return { words: all.split(/\s+/).filter(Boolean).length, chars: [...all].length }; }, [texts]);
  const n = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const ocr = <a className="font-bold underline" href={localizePath('/tools/pdf-ocr', lang)}>{t.ocr}</a>;

  return (
    <div className="space-y-4">
      {!file && (
        <>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <Dropzone onDrop={f => void open(f)} accept="application/pdf,.pdf" multiple={false}>
            <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
          </Dropzone>
        </>
      )}
      {locked && <Alert variant="error">{t.password} <a className="font-bold underline" href={localizePath('/tools/pdf-unlock', lang)}>{t.passwordLink}</a>.</Alert>}
      {error && <Alert variant="error">{error}</Alert>}
      {progress && <ProgressBar percent={progress.total ? (progress.done / progress.total) * 100 : 0} label={t.reading(progress.done || 1, progress.total || 1)} />}
      {file && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 break-all text-sm font-bold">{file.name}</p>
          <Button variant="ghost" onClick={reset}>{t.clear}</Button>
        </div>
      )}
      {file && pages && (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-bold">{t.mode}</legend>
            <div className="flex flex-wrap gap-2">{MODES.map(m => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${mode === m ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{t.modes[m]}</button>)}</div>
            <p className="text-xs text-muted-foreground">{t.hints[mode]}</p>
          </fieldset>
          <div className="flex flex-wrap items-end gap-4">
            <label className="block space-y-1 text-sm font-bold"><span>{t.range}</span>
              <input value={range} onChange={e => setRange(e.target.value)} placeholder={t.rangePh} className="block w-52 border-2 border-border bg-background px-2 py-1.5 font-normal" />
            </label>
            <label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={marks} onChange={e => setMarks(e.target.checked)} />{t.marks}</label>
          </div>
          {!chosen.length && <p role="alert" className="text-sm font-bold">{t.rangeBad}</p>}
          {chosen.length > 0 && empty.length === chosen.length && <p role="status" className="border-2 border-border bg-yellow-300 p-3 text-sm text-black">{t.allScanned} {ocr}.</p>}
          {empty.length > 0 && empty.length < chosen.length && <p role="status" className="border-2 border-border bg-muted p-3 text-sm">{t.scanned(empty.join(', '))} {ocr}.</p>}
          {text && (
            <>
              <p data-testid="text-stats" className="text-sm font-bold">{t.stats(chosen.length, n(count.words), n(count.chars))}</p>
              <textarea aria-label={t.text} readOnly value={text.length > SHOWN ? text.slice(0, SHOWN) : text} rows={16} wrap={mode === 'layout' ? 'off' : 'soft'} className={`w-full border-2 border-border bg-background p-3 text-sm ${mode === 'layout' ? 'overflow-x-auto font-mono text-xs' : ''}`} />
              {text.length > SHOWN && <p className="text-xs text-muted-foreground">{t.part}</p>}
              <div className="flex flex-wrap items-start gap-2"><CopyButton value={text} label={t.copy} /><ResultActions blob={blob} filename={`${file.name.replace(/\.pdf$/i, '')}.txt`} /></div>
              <p className="text-xs text-muted-foreground">{t.garbled}</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
