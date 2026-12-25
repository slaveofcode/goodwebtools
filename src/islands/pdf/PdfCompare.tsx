import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { comparePages, changedPages, diffReport, pixelDiff, type PageDiff, type PageStatus } from '@/tools/pdf/pdf-compare.lib';
import type { Lang } from '@/i18n/config';

type Mode = 'text' | 'visual';
type View = 'side' | 'diff' | 'slider' | 'onion';

const TR: Record<Lang, {
  intro: string; first: string; second: string; dropFirst: string; dropSecond: string; reading: string; failed: string;
  text: string; visual: string; none: string; summary: (changed: number[], total: number) => string; pageCounts: (a: number, b: number) => string;
  status: Record<PageStatus, string>; page: (n: number) => string; counts: (a: number, r: number) => string;
  views: Record<View, string>; prev: string; next: string; pixels: (pct: string) => string; missing: string; report: string;
  showSame: string; clear: string; slider: string; opacity: string; pages: (n: number) => string; seePage: string;
}> = {
  en: {
    intro: 'Put two versions of a PDF side by side and see what changed: the text word by word, or the pages pixel by pixel. Everything happens in your browser — nothing is uploaded.',
    first: 'First PDF (original)', second: 'Second PDF (new version)',
    dropFirst: 'Drop the first PDF here or click', dropSecond: 'Drop the second PDF here or click',
    reading: 'Reading the PDFs…', failed: 'Could not read this PDF.',
    text: 'Text differences', visual: 'Visual differences', none: 'No text differences.',
    summary: (c, total) => `${c.length} of ${total} page(s) differ: ${c.join(', ')}`,
    pageCounts: (a, b) => `The first PDF has ${a} page(s), the second ${b}.`,
    status: { same: 'Same', changed: 'Changed', added: 'Only in second', removed: 'Only in first' },
    page: n => `Page ${n}`, counts: (a, r) => `+${a} / −${r} words`,
    views: { side: 'Side by side', diff: 'Differences in red', slider: 'Slider', onion: 'Onion skin' },
    prev: 'Previous page', next: 'Next page', pixels: pct => `${pct}% of the page differs`, missing: 'This page is not in one of the PDFs.',
    report: 'Download report (.txt)', showSame: 'Show unchanged pages', clear: 'Start over', slider: 'Slider position', opacity: 'Second PDF opacity', pages: n => `${n} page(s)`, seePage: 'Compare visually',
  },
  id: {
    intro: 'Taruh dua versi PDF berdampingan dan lihat apa yang berubah: teksnya kata demi kata, atau halamannya piksel demi piksel. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    first: 'PDF pertama (asli)', second: 'PDF kedua (versi baru)',
    dropFirst: 'Letakkan PDF pertama di sini atau klik', dropSecond: 'Letakkan PDF kedua di sini atau klik',
    reading: 'Membaca PDF…', failed: 'PDF ini tidak bisa dibaca.',
    text: 'Perbedaan teks', visual: 'Perbedaan visual', none: 'Tidak ada perbedaan teks.',
    summary: (c, total) => `${c.length} dari ${total} halaman berbeda: ${c.join(', ')}`,
    pageCounts: (a, b) => `PDF pertama berisi ${a} halaman, yang kedua ${b}.`,
    status: { same: 'Sama', changed: 'Berubah', added: 'Hanya di PDF kedua', removed: 'Hanya di PDF pertama' },
    page: n => `Halaman ${n}`, counts: (a, r) => `+${a} / −${r} kata`,
    views: { side: 'Berdampingan', diff: 'Perbedaan warna merah', slider: 'Geser', onion: 'Tumpuk transparan' },
    prev: 'Halaman sebelumnya', next: 'Halaman berikutnya', pixels: pct => `${pct}% halaman berbeda`, missing: 'Halaman ini tidak ada di salah satu PDF.',
    report: 'Unduh laporan (.txt)', showSame: 'Tampilkan halaman yang sama', clear: 'Mulai lagi', slider: 'Posisi geser', opacity: 'Transparansi PDF kedua', pages: n => `${n} halaman`, seePage: 'Bandingkan tampilannya',
  },
};

interface Doc { file: File; renderer: PdfRenderer; texts: string[] }

async function openDoc(file: File): Promise<Doc> {
  const renderer = await openPdfRenderer(await file.arrayBuffer());
  const texts: string[] = [];
  for (let i = 1; i <= renderer.pageCount; i++) texts.push((await renderer.pageText(i)).join(' '));
  return { file, renderer, texts };
}

/** Render a page onto a white canvas of the given size (top-left aligned). */
async function pageCanvas(doc: Doc | null, n: number, scale: number, w: number, h: number): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  if (doc && n <= doc.renderer.pageCount) {
    const bmp = await createImageBitmap((await doc.renderer.renderPage(n, scale)).blob);
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
  }
  return canvas;
}

const STATUS_CLASS: Record<PageStatus, string> = {
  same: 'bg-muted text-muted-foreground', changed: 'bg-amber-200 text-amber-950', added: 'bg-green-200 text-green-950', removed: 'bg-red-200 text-red-950',
};

export default function PdfCompare({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [docA, setDocA] = useState<Doc | null>(null);
  const [docB, setDocB] = useState<Doc | null>(null);
  const [loading, setLoading] = useState<'a' | 'b' | null>(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('text');
  const [view, setView] = useState<View>('diff');
  const [showSame, setShowSame] = useState(false);
  const [pageNo, setPageNo] = useState(1);
  const [images, setImages] = useState<{ a: string; b: string; diff: string; pct: number; key: string } | null>(null);
  const [slider, setSlider] = useState(50);
  const [opacity, setOpacity] = useState(50);
  const docsRef = useRef<{ a: Doc | null; b: Doc | null }>({ a: null, b: null });

  useEffect(() => () => { docsRef.current.a?.renderer.destroy(); docsRef.current.b?.renderer.destroy(); }, []);

  const load = async (which: 'a' | 'b', files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    setLoading(which); setError('');
    try {
      const doc = await openDoc(f);
      docsRef.current[which]?.renderer.destroy();
      docsRef.current[which] = doc;
      (which === 'a' ? setDocA : setDocB)(doc);
      setPageNo(1);
    } catch (e) {
      setError(`${f.name}: ${e instanceof Error ? e.message : t.failed}`);
    } finally {
      setLoading(null);
    }
  };

  const pages: PageDiff[] | null = useMemo(() => (docA && docB ? comparePages(docA.texts, docB.texts) : null), [docA, docB]);
  const total = pages?.length ?? 0;
  const changed = pages ? changedPages(pages) : [];

  // Visual mode: render the current page of both and build the overlay.
  useEffect(() => {
    if (mode !== 'visual' || !docA || !docB) return;
    let cancelled = false;
    const urls: string[] = [];
    (async () => {
      const inA = pageNo <= docA.renderer.pageCount, inB = pageNo <= docB.renderer.pageCount;
      const sa = inA ? await docA.renderer.pageSize(pageNo) : { width: 0, height: 0 };
      const sb = inB ? await docB.renderer.pageSize(pageNo) : { width: 0, height: 0 };
      const scale = Math.min(2, 800 / Math.max(sa.width, sb.width, 1));
      const w = Math.ceil(Math.max(sa.width, sb.width) * scale), h = Math.ceil(Math.max(sa.height, sb.height) * scale);
      const [ca, cb] = await Promise.all([pageCanvas(inA ? docA : null, pageNo, scale, w, h), pageCanvas(inB ? docB : null, pageNo, scale, w, h)]);
      const da = ca.getContext('2d')!.getImageData(0, 0, w, h);
      const db = cb.getContext('2d')!.getImageData(0, 0, w, h);
      const { overlay, changed: n } = pixelDiff(da.data, db.data, w, h);
      const cd = document.createElement('canvas');
      cd.width = w; cd.height = h;
      cd.getContext('2d')!.putImageData(new ImageData(overlay as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
      const toUrl = (c: HTMLCanvasElement) => new Promise<string>(res => c.toBlob(b => { const u = URL.createObjectURL(b!); urls.push(u); res(u); }, 'image/png'));
      const [a, b, diff] = await Promise.all([toUrl(ca), toUrl(cb), toUrl(cd)]);
      if (cancelled) { urls.forEach(URL.revokeObjectURL); return; }
      setImages(prev => { if (prev) [prev.a, prev.b, prev.diff].forEach(URL.revokeObjectURL); return { a, b, diff, pct: (n / (w * h)) * 100, key: `${pageNo}` }; });
    })().catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : t.failed); });
    return () => { cancelled = true; };
  }, [mode, docA, docB, pageNo, t.failed]);

  const reset = () => {
    docsRef.current.a?.renderer.destroy(); docsRef.current.b?.renderer.destroy();
    docsRef.current = { a: null, b: null };
    setDocA(null); setDocB(null); setImages(null); setError(''); setPageNo(1);
  };

  const pick = (which: 'a' | 'b', doc: Doc | null) => (
    <div className="space-y-1">
      <p className="text-xs font-bold uppercase tracking-wide">{which === 'a' ? t.first : t.second}</p>
      <Dropzone onDrop={f => void load(which, f)} accept="application/pdf" multiple={false}>
        <p className="text-sm font-bold">{doc ? doc.file.name : which === 'a' ? t.dropFirst : t.dropSecond}</p>
        {doc && <p className="text-xs text-muted-foreground">{t.pages(doc.renderer.pageCount)}</p>}
      </Dropzone>
    </div>
  );

  const visible = pages?.filter(p => showSame || p.status !== 'same') ?? [];
  const missingPage = !!docA && !!docB && (pageNo > docA.renderer.pageCount || pageNo > docB.renderer.pageCount);
  const report = useMemo(() => (pages && docA && docB ? diffReport(pages, docA.file.name, docB.file.name, lang) : ''), [pages, docA, docB, lang]);
  const reportName = docA && docB ? `${docA.file.name.replace(/\.pdf$/i, '')}-vs-${docB.file.name.replace(/\.pdf$/i, '')}.txt` : 'compare.txt';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {pick('a', docA)}
        {pick('b', docB)}
      </div>
      {loading && <p className="text-sm text-muted-foreground">{t.reading}</p>}
      {error && <Alert variant="error">{error}</Alert>}

      {pages && docA && docB && (
        <div className="space-y-4">
          <div data-testid="compare-summary" className="space-y-1 border-2 border-border p-3 text-sm">
            <p className="font-bold">{changed.length ? t.summary(changed, total) : t.none}</p>
            {docA.renderer.pageCount !== docB.renderer.pageCount && <p>{t.pageCounts(docA.renderer.pageCount, docB.renderer.pageCount)}</p>}
          </div>

          <div className="flex flex-wrap gap-2">
            {(['text', 'visual'] as Mode[]).map(m => (
              <Button key={m} variant={mode === m ? 'primary' : 'secondary'} aria-pressed={mode === m} onClick={() => setMode(m)}>{m === 'text' ? t.text : t.visual}</Button>
            ))}
            <DownloadTextButton text={report} filename={reportName} label={t.report} />
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>

          {mode === 'text' && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={showSame} onChange={e => setShowSame(e.target.checked)} />
                {t.showSame}
              </label>
              <ol data-testid="text-diff" className="space-y-3">
                {visible.map(p => (
                  <li key={p.page} data-page={p.page} className="space-y-2 border-2 border-border p-3">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-black">{t.page(p.page)}</span>
                      <span className={`px-2 py-0.5 text-xs font-bold ${STATUS_CLASS[p.status]}`}>{t.status[p.status]}</span>
                      {p.status !== 'same' && <span className="text-xs text-muted-foreground">{t.counts(p.added, p.removed)}</span>}
                      <button type="button" className="ml-auto text-xs underline" onClick={() => { setPageNo(p.page); setMode('visual'); }}>{t.seePage}</button>
                    </div>
                    <div className="grid gap-2 md:grid-cols-2">
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" data-side="a">
                        {p.ops.filter(o => o.type !== 'added').map((o, i) => (
                          o.type === 'removed'
                            ? <del key={i} className="bg-red-200 text-red-950">{o.text}</del>
                            : <span key={i}>{o.text}</span>
                        )).flatMap((el, i) => (i ? [' ', el] : [el]))}
                      </p>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed" data-side="b">
                        {p.ops.filter(o => o.type !== 'removed').map((o, i) => (
                          o.type === 'added'
                            ? <ins key={i} className="bg-green-200 text-green-950 no-underline">{o.text}</ins>
                            : <span key={i}>{o.text}</span>
                        )).flatMap((el, i) => (i ? [' ', el] : [el]))}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {mode === 'visual' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="ghost" aria-label={t.prev} disabled={pageNo <= 1} onClick={() => setPageNo(n => n - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <span data-testid="visual-page" className="text-sm font-bold">{t.page(pageNo)} / {total}</span>
                <Button variant="ghost" aria-label={t.next} disabled={pageNo >= total} onClick={() => setPageNo(n => n + 1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(t.views) as View[]).map(v => (
                  <Button key={v} variant={view === v ? 'primary' : 'secondary'} aria-pressed={view === v} onClick={() => setView(v)}>{t.views[v]}</Button>
                ))}
              </div>
              {missingPage && <p className="text-sm text-muted-foreground">{t.missing}</p>}
              {images && images.key === String(pageNo) && (
                <div className="space-y-2">
                  <p data-testid="pixel-diff" className="text-sm font-bold">{t.pixels(images.pct < 0.01 && images.pct > 0 ? '<0.01' : images.pct.toFixed(2))}</p>
                  {view === 'side' && (
                    <div className="grid grid-cols-2 gap-2">
                      <img src={images.a} alt={`${t.first} — ${t.page(pageNo)}`} className="w-full border-2 border-border" />
                      <img src={images.b} alt={`${t.second} — ${t.page(pageNo)}`} className="w-full border-2 border-border" />
                    </div>
                  )}
                  {view === 'diff' && <img data-testid="diff-image" src={images.diff} alt={t.views.diff} className="mx-auto w-full max-w-3xl border-2 border-border" />}
                  {view === 'slider' && (
                    <div className="mx-auto max-w-3xl space-y-2">
                      <div className="relative border-2 border-border">
                        <img src={images.a} alt={t.first} className="block w-full" />
                        <img src={images.b} alt={t.second} className="absolute inset-0 block w-full" style={{ clipPath: `inset(0 0 0 ${slider}%)` }} />
                        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary" style={{ left: `${slider}%` }} />
                      </div>
                      <input type="range" min={0} max={100} value={slider} onChange={e => setSlider(Number(e.target.value))} aria-label={t.slider} className="w-full" />
                    </div>
                  )}
                  {view === 'onion' && (
                    <div className="mx-auto max-w-3xl space-y-2">
                      <div className="relative border-2 border-border">
                        <img src={images.a} alt={t.first} className="block w-full" />
                        <img src={images.b} alt={t.second} className="absolute inset-0 block w-full" style={{ opacity: opacity / 100 }} />
                      </div>
                      <input type="range" min={0} max={100} value={opacity} onChange={e => setOpacity(Number(e.target.value))} aria-label={t.opacity} className="w-full" />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
