import { useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { ResultActions } from '@/components/ui/ResultActions';
import { buildPptx, slideSize, type Slide } from '@/tools/documents/pptx-write.lib';
import { formatBytes } from '@/tools/image/canvas.lib';
import { isPasswordError } from '@/tools/pdf/page-view.lib';
import { pagesToRead } from '@/tools/pdf/pdf-ocr.lib';
import { toBoxes } from '@/tools/pdf/pdf-slides.lib';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { localizePath, type Lang } from '@/i18n/config';

type Mode = 'edit' | 'picture';
type Quality = 'normal' | 'high';
const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; opening: string; clear: string; failed: string; password: string; passwordLink: string; pages: (n: number) => string; first: string;
  mode: string; modes: Record<Mode, string>; hints: Record<Mode, string>; range: string; rangePh: string; rangeBad: string; quality: string; qualities: Record<Quality, string>;
  run: string; cancel: string; working: (n: number, total: number) => string; writing: string; done: (slides: number, size: string) => string; editable: (n: number, boxes: number) => string; pictures: (p: string) => string; ocr: string; ocrLink: string; check: string;
}> = {
  en: {
    intro: 'Turn each page of a PDF into a PowerPoint slide. Text becomes text boxes you can edit; everything else on the page becomes the background. Made on your device; nothing is uploaded.', drop: 'Drop a PDF here or click to browse', dropSub: 'Opens in PowerPoint, Google Slides, Keynote and LibreOffice',
    opening: 'Opening…', clear: 'Another PDF', failed: 'This PDF could not be converted. It may be damaged, or too big for this device.', password: 'This PDF is protected with a password. Remove it first with', passwordLink: 'Unlock PDF', pages: n => `${n} page${n === 1 ? '' : 's'}`, first: 'First page',
    mode: 'Slides', modes: { edit: 'Editable text', picture: 'Exact pictures' }, hints: { edit: 'Text can be edited. Pictures, tables, charts and lines are part of the slide background and can’t be moved one by one.', picture: 'Every slide is one picture that looks exactly like the page. Nothing in it can be edited.' },
    range: 'Pages', rangePh: 'All, or e.g. 1-3, 5', rangeBad: 'No such pages in this PDF. Use e.g. 1-3, 5.', quality: 'Picture quality', qualities: { normal: 'Normal (smaller file)', high: 'High (for big screens and print)' },
    run: 'Make the PowerPoint', cancel: 'Stop', working: (n, total) => `Page ${n} of ${total}`, writing: 'Writing the file…', done: (n, s) => `Done: ${n} slide${n === 1 ? '' : 's'}, ${s}.`, editable: (n, b) => `${n} slide${n === 1 ? '' : 's'} with editable text (${b} text box${b === 1 ? '' : 'es'}).`,
    pictures: p => `Without editable text: page ${p}. These slides are pictures, usually because the page is a scan.`, ocr: 'To copy the words from a scan, use', ocrLink: 'Searchable PDF (OCR)', check: 'If a font isn’t on your computer, PowerPoint uses another one and text can take a little more or less room. Look through the slides once.',
  },
  id: {
    intro: 'Ubah setiap halaman PDF menjadi slide PowerPoint. Teksnya menjadi kotak teks yang bisa diedit; sisanya menjadi latar slide. Dibuat di perangkat Anda; tidak ada yang diunggah.', drop: 'Letakkan PDF di sini atau klik untuk memilih', dropSub: 'Bisa dibuka di PowerPoint, Google Slides, Keynote, dan LibreOffice',
    opening: 'Membuka…', clear: 'PDF lain', failed: 'PDF ini tidak bisa diubah. Mungkin berkasnya rusak atau terlalu besar untuk perangkat ini.', password: 'PDF ini dilindungi kata sandi. Hapus dulu dengan', passwordLink: 'Buka Kunci PDF', pages: n => `${n} halaman`, first: 'Halaman pertama',
    mode: 'Slide', modes: { edit: 'Teks bisa diedit', picture: 'Gambar persis' }, hints: { edit: 'Teks bisa diedit. Gambar, tabel, grafik, dan garis menjadi bagian latar slide dan tidak bisa dipindahkan satu per satu.', picture: 'Setiap slide berupa satu gambar yang persis seperti halamannya. Isinya tidak bisa diedit.' },
    range: 'Halaman', rangePh: 'Semua, atau mis. 1-3, 5', rangeBad: 'Halaman itu tidak ada di PDF ini. Tulis mis. 1-3, 5.', quality: 'Kualitas gambar', qualities: { normal: 'Normal (berkas lebih kecil)', high: 'Tinggi (layar besar dan cetak)' },
    run: 'Buat PowerPoint', cancel: 'Hentikan', working: (n, total) => `Halaman ${n} dari ${total}`, writing: 'Menulis berkas…', done: (n, s) => `Selesai: ${n} slide, ${s}.`, editable: (n, b) => `${n} slide dengan teks yang bisa diedit (${b} kotak teks).`,
    pictures: p => `Tanpa teks yang bisa diedit: halaman ${p}. Slide ini berupa gambar, biasanya karena halamannya hasil scan.`, ocr: 'Untuk menyalin kata-kata dari hasil scan, pakai', ocrLink: 'PDF Bisa Dicari (OCR)', check: 'Bila sebuah font tidak ada di komputer Anda, PowerPoint memakai font lain sehingga teks bisa sedikit lebih lebar atau sempit. Periksa slidenya sekali lagi.',
  },
};
const SIDE: Record<Quality, number> = { normal: 1600, high: 2800 };
const MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

/** The background as a plain colour if it has only one, else as the smaller of PNG and JPEG. */
async function background(canvas: HTMLCanvasElement): Promise<{ color: string } | { bytes: Uint8Array; type: 'png' | 'jpeg' }> {
  const { width: w, height: h } = canvas, d = new Uint32Array(canvas.getContext('2d')!.getImageData(0, 0, w, h).data.buffer);
  if (d.every(v => v === d[0])) return { color: [d[0] & 255, (d[0] >> 8) & 255, (d[0] >> 16) & 255].map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase() };
  const blob = (type: string, q?: number) => new Promise<Blob>((ok, no) => canvas.toBlob(b => (b ? ok(b) : no(new Error('encode'))), type, q));
  const png = await blob('image/png'), jpg = await blob('image/jpeg', 0.9), best = png.size < jpg.size * 1.4 ? png : jpg;
  return { bytes: new Uint8Array(await best.arrayBuffer()), type: best === png ? 'png' : 'jpeg' };
}

export default function PdfToPptx({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<{ name: string; pages: number; first: string } | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [locked, setLocked] = useState(false);
  const [mode, setMode] = useState<Mode>('edit');
  const [quality, setQuality] = useState<Quality>('normal');
  const [range, setRange] = useState('');
  const [progress, setProgress] = useState<{ percent: number; label: string } | null>(null);
  const [result, setResult] = useState<{ blob: Blob; slides: number; editable: number; boxes: number; pictures: number[] } | null>(null);
  const pdf = useRef<PdfRenderer | null>(null), job = useRef(0);
  useEffect(() => () => { job.current++; pdf.current?.destroy(); }, []);

  const reset = () => { job.current++; pdf.current?.destroy(); pdf.current = null; setFile(null); setOpening(false); setError(''); setLocked(false); setRange(''); setProgress(null); setResult(null); };
  const change = () => { job.current++; setProgress(null); setResult(null); setError(''); };

  const open = async (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || /\.pdf$/i.test(x.name));
    if (!f) return;
    reset();
    const mine = job.current;
    setOpening(true);
    try {
      const doc = await openPdfRenderer(new Uint8Array(await f.arrayBuffer()));
      if (mine !== job.current) { doc.destroy(); return; }
      pdf.current = doc;
      const size = await doc.pageSize(1), first = (await doc.renderCanvas(1, 480 / Math.max(size.width, size.height))).toDataURL();
      if (mine === job.current) setFile({ name: f.name, pages: doc.pageCount, first });
    } catch (e) {
      if (mine !== job.current) return;
      if (isPasswordError(e)) setLocked(true); else setError(t.failed);
    } finally { if (mine === job.current) setOpening(false); }
  };

  const chosen = file ? pagesToRead(range, file.pages) : [];
  const run = async () => {
    const doc = pdf.current;
    if (!doc || !file) return;
    change();
    const mine = job.current, slides: Slide[] = [], pictures: number[] = [];
    let boxes = 0;
    try {
      for (const [k, n] of chosen.entries()) {
        setProgress({ percent: (k / chosen.length) * 100, label: t.working(k + 1, chosen.length) });
        const { width, height } = await doc.pageSize(n);
        const { text, canvas } = await doc.pageLayers(n, SIDE[quality] / Math.max(width, height), mode === 'picture');
        if (mine !== job.current) return;
        const slide: Slide = { width, height, boxes: toBoxes(text.runs) }, back = await background(canvas);
        canvas.width = canvas.height = 0; // free the pixels now
        if ('color' in back) slide.color = back.color; else slide.picture = { bytes: back.bytes, type: back.type, behind: slide.boxes.length > 0, label: t.working(n, file.pages) };
        if (slide.picture && !slide.boxes.length) pictures.push(n);
        boxes += slide.boxes.length;
        slides.push(slide);
        if (mine !== job.current) return;
      }
      setProgress({ percent: 100, label: t.writing });
      await new Promise(r => setTimeout(r));
      const bytes = buildPptx({ ...slideSize(slides[0].width, slides[0].height), slides, title: file.name.replace(/\.pdf$/i, '') });
      if (mine === job.current) setResult({ blob: new Blob([bytes], { type: MIME }), slides: slides.length, editable: slides.filter(s => s.boxes.length).length, boxes, pictures });
    } catch { if (mine === job.current) setError(t.failed); } finally { if (mine === job.current) setProgress(null); }
  };

  const pick = <T extends string>(label: string, value: T, options: Record<T, string>, set: (v: T) => void) => (
    <fieldset className="space-y-1"><legend className="mb-1 text-sm font-bold">{label}</legend>
      <div className="flex flex-wrap gap-2">{(Object.keys(options) as T[]).map(k => <button key={k} type="button" aria-pressed={value === k} onClick={() => { change(); set(k); }} className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${value === k ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{options[k]}</button>)}</div>
    </fieldset>
  );

  return (
    <div className="space-y-4">
      {!file && !opening && (
        <>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <Dropzone onDrop={f => void open(f)} accept="application/pdf,.pdf" multiple={false}>
            <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
          </Dropzone>
        </>
      )}
      {opening && <p role="status" className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {locked && <Alert variant="error">{t.password} <a className="font-bold underline" href={localizePath('/tools/pdf-unlock', lang)}>{t.passwordLink}</a>.</Alert>}
      {file && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-all text-sm"><strong>{file.name}</strong> · {t.pages(file.pages)}</p>
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-[16rem_minmax(0,1fr)]">
            <img src={file.first} alt={t.first} className="mx-auto max-h-56 max-w-full border-2 border-border bg-white" />
            <div className="min-w-0 space-y-4">
              <div className="space-y-1">{pick(t.mode, mode, t.modes, setMode)}<p className="text-xs text-muted-foreground">{t.hints[mode]}</p></div>
              <label className="block space-y-1 text-sm font-bold"><span>{t.range}</span>
                <input value={range} onChange={e => { change(); setRange(e.target.value); }} placeholder={t.rangePh} className="block w-52 border-2 border-border bg-background px-2 py-1.5 font-normal" /></label>
              {!chosen.length && <p role="alert" className="text-sm font-bold">{t.rangeBad}</p>}
              {pick(t.quality, quality, t.qualities, setQuality)}
              {progress ? <div className="space-y-2"><ProgressBar percent={progress.percent} label={progress.label} /><Button variant="secondary" onClick={change}>{t.cancel}</Button></div>
                : <Button disabled={!chosen.length} onClick={() => void run()}>{t.run}</Button>}
            </div>
          </div>
        </>
      )}
      {error && <Alert variant="error">{error}</Alert>}
      {file && result && (
        <div className="space-y-2 border-2 border-border p-3">
          <div role="status" data-testid="pptx-done" className="space-y-1 text-sm">
            <p className="font-bold">{t.done(result.slides, formatBytes(result.blob.size))}</p>
            {mode === 'edit' && result.editable > 0 && <p>{t.editable(result.editable, result.boxes)}</p>}
            {mode === 'edit' && result.pictures.length > 0 && <p>{t.pictures(result.pictures.join(', '))} {t.ocr} <a className="font-bold underline" href={localizePath('/tools/pdf-ocr', lang)}>{t.ocrLink}</a>.</p>}
          </div>
          <ResultActions blob={result.blob} filename={`${file.name.replace(/\.pdf$/i, '')}.pptx`} />
          {mode === 'edit' && result.editable > 0 && <p className="text-xs text-muted-foreground">{t.check}</p>}
        </div>
      )}
    </div>
  );
}
