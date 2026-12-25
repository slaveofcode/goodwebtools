import { useEffect, useRef, useState } from 'react';
import { Crop, RotateCcw, Wand2 } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ResultActions } from '@/components/ui/ResultActions';
import { PdfPreview } from '@/components/ui/PdfPreview';
import { openPdfRenderer, type PdfRenderer } from '@/tools/pdf/render.lib';
import { normalizePdf } from '@/tools/pdf/mupdf.client';
import {
  applyCrop, autoMargins, clampMargins, contentBounds, mmToPt, pagesForScope, ptToMm, ZERO_MARGINS,
  type CropScope, type Margins,
} from '@/tools/pdf/pdf-crop.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; hint: string; page: (n: number, total: number) => string;
  top: string; right: string; bottom: string; left: string; applyTo: string; scopes: Record<CropScope, string>;
  apply: string; auto: string; autoWorking: string; reset: string; cutMedia: string; cutMediaHint: string;
  build: string; building: string; failed: string; cropped: string; thumb: (n: number) => string; clear: string;
  applied: (n: number) => string; preview: string;
}> = {
  en: {
    intro: 'Cut the white edges, scanner borders or unwanted parts off PDF pages. Drag the box on the page or type the margins in millimetres, then apply it to this page, every page, or odd or even pages. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a PDF here or click to browse', dropSub: 'Crop one page or all of them',
    hint: 'Drag the box or its handles. The dimmed part will be cut off.',
    page: (n, total) => `Page ${n} of ${total}`,
    top: 'Top (mm)', right: 'Right (mm)', bottom: 'Bottom (mm)', left: 'Left (mm)', applyTo: 'Apply to',
    scopes: { this: 'This page', all: 'All pages', odd: 'Odd pages', even: 'Even pages' },
    apply: 'Apply crop', auto: 'Auto-crop white margins', autoWorking: 'Finding margins…', reset: 'Reset all',
    cutMedia: 'Really cut the pages (also set the MediaBox)',
    cutMediaHint: 'Off: the cut part is only hidden (CropBox) and can be restored in a PDF editor. On: it is removed for every viewer and printer.',
    build: 'Crop PDF', building: 'Cropping…', failed: 'Could not crop this PDF.', cropped: 'cropped',
    thumb: n => `Page ${n}`, clear: 'Start over', applied: n => `Crop set on ${n} page(s).`, preview: 'Cropped PDF',
  },
  id: {
    intro: 'Potong tepi putih, bingkai hasil scan, atau bagian yang tidak diinginkan dari halaman PDF. Geser kotak di halaman atau ketik margin dalam milimeter, lalu terapkan ke halaman ini, semua halaman, atau halaman ganjil atau genap. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan PDF di sini atau klik untuk memilih', dropSub: 'Potong satu halaman atau semuanya',
    hint: 'Geser kotak atau pegangannya. Bagian yang redup akan dipotong.',
    page: (n, total) => `Halaman ${n} dari ${total}`,
    top: 'Atas (mm)', right: 'Kanan (mm)', bottom: 'Bawah (mm)', left: 'Kiri (mm)', applyTo: 'Terapkan ke',
    scopes: { this: 'Halaman ini', all: 'Semua halaman', odd: 'Halaman ganjil', even: 'Halaman genap' },
    apply: 'Terapkan potongan', auto: 'Potong margin putih otomatis', autoWorking: 'Mencari margin…', reset: 'Atur ulang semua',
    cutMedia: 'Benar-benar potong halaman (atur juga MediaBox)',
    cutMediaHint: 'Mati: bagian yang dipotong hanya disembunyikan (CropBox) dan bisa dikembalikan di editor PDF. Nyala: bagian itu dihapus untuk semua penampil dan printer.',
    build: 'Potong PDF', building: 'Memotong…', failed: 'PDF ini tidak bisa dipotong.', cropped: 'dipotong',
    thumb: n => `Halaman ${n}`, clear: 'Mulai lagi', applied: n => `Potongan diatur pada ${n} halaman.`, preview: 'PDF hasil potongan',
  },
};

type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const HANDLES: Exclude<Handle, 'move'>[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const HANDLE_POS: Record<Exclude<Handle, 'move'>, string> = {
  n: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize',
  s: 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize',
  e: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  w: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize',
  ne: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize',
  nw: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize',
  se: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize',
  sw: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize',
};
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const round1 = (v: number) => Math.round(v * 10) / 10;

interface PageInfo { width: number; height: number; thumb: string }

/** Draw a rendered page blob and return its pixels. */
async function pixelsOf(blob: Blob) {
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bmp.width; canvas.height = bmp.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close?.();
  return { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

export default function PdfCrop({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [current, setCurrent] = useState(0);
  const [pageUrl, setPageUrl] = useState('');
  const [draft, setDraft] = useState<Margins>(ZERO_MARGINS);
  const [crops, setCrops] = useState<(Margins | null)[]>([]);
  const [scope, setScope] = useState<CropScope>('all');
  const [cutMedia, setCutMedia] = useState(false);
  const [busy, setBusy] = useState(false);
  const [autoBusy, setAutoBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Blob | null>(null);
  const rendererRef = useRef<PdfRenderer | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ handle: Handle; x: number; y: number; start: Margins } | null>(null);

  useEffect(() => () => {
    rendererRef.current?.destroy();
  }, []);

  const reset = () => {
    rendererRef.current?.destroy();
    rendererRef.current = null;
    pages.forEach(p => URL.revokeObjectURL(p.thumb));
    if (pageUrl) URL.revokeObjectURL(pageUrl);
    setFile(null); setPages([]); setCrops([]); setDraft(ZERO_MARGINS); setResult(null); setError(''); setNote(''); setPageUrl('');
  };

  const showPage = async (i: number, info = pages) => {
    const r = rendererRef.current;
    if (!r || !info[i]) return;
    setCurrent(i);
    const scale = Math.min(2, 900 / Math.max(info[i].width, 1));
    const page = await r.renderPage(i + 1, scale);
    setPageUrl(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(page.blob); });
  };

  const onDrop = async (files: File[]) => {
    const f = files.find(x => x.type === 'application/pdf' || x.name.toLowerCase().endsWith('.pdf'));
    if (!f) return;
    reset();
    setFile(f);
    try {
      const renderer = await openPdfRenderer(await f.arrayBuffer());
      rendererRef.current = renderer;
      const info: PageInfo[] = [];
      for (let i = 1; i <= renderer.pageCount; i++) {
        const size = await renderer.pageSize(i);
        const thumb = await renderer.renderPage(i, Math.min(0.3, 120 / size.width));
        info.push({ ...size, thumb: URL.createObjectURL(thumb.blob) });
      }
      setPages(info);
      setCrops(info.map(() => null));
      await showPage(0, info);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    }
  };

  const size = pages[current];
  const clampFor = (m: Margins) => (size ? clampMargins(m, size.width, size.height) : m);

  const pick = (i: number) => {
    setDraft(crops[i] ?? ZERO_MARGINS);
    setNote('');
    void showPage(i);
  };

  const onPointerDown = (handle: Handle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = { handle, x: e.clientX, y: e.clientY, start: draft };
    boxRef.current?.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !size || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const dx = ((e.clientX - d.x) * size.width) / rect.width;
    const dy = ((e.clientY - d.y) * size.height) / rect.height;
    const m = { ...d.start };
    if (d.handle === 'move') {
      const mx = Math.max(-d.start.left, Math.min(d.start.right, dx));
      const my = Math.max(-d.start.top, Math.min(d.start.bottom, dy));
      m.left += mx; m.right -= mx; m.top += my; m.bottom -= my;
    } else {
      if (d.handle.includes('n')) m.top += dy;
      if (d.handle.includes('s')) m.bottom -= dy;
      if (d.handle.includes('w')) m.left += dx;
      if (d.handle.includes('e')) m.right -= dx;
    }
    setDraft(clampFor(m));
  };
  const onPointerUp = () => { dragRef.current = null; };

  const setSide = (side: typeof SIDES[number], mm: string) => {
    const v = Number(mm.replace(',', '.'));
    setDraft(clampFor({ ...draft, [side]: Number.isFinite(v) ? mmToPt(v) : 0 }));
  };

  const applyTo = (targets: number[], margins: (i: number) => Margins) => {
    setCrops(c => c.map((x, i) => (targets.includes(i) ? margins(i) : x)));
    setResult(null);
    setNote(t.applied(targets.length));
  };

  const apply = () => {
    const targets = pagesForScope(scope, current, pages.length);
    // The same distances from each edge, kept inside every page's own size.
    applyTo(targets, i => clampMargins(draft, pages[i].width, pages[i].height));
  };

  const autoCrop = async () => {
    const r = rendererRef.current;
    if (!r) return;
    setAutoBusy(true); setError('');
    try {
      const targets = pagesForScope(scope, current, pages.length);
      const found = new Map<number, Margins>();
      for (const i of targets) {
        const p = pages[i];
        const img = await r.renderPage(i + 1, Math.min(1, 500 / Math.max(p.width, p.height)));
        const px = await pixelsOf(img.blob);
        found.set(i, clampMargins(autoMargins(contentBounds(px.data, px.width, px.height), px.width, px.height, p.width, p.height), p.width, p.height));
      }
      applyTo(targets, i => found.get(i)!);
      if (found.has(current)) setDraft(found.get(current)!);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setAutoBusy(false);
    }
  };

  const build = async () => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      let list = crops;
      // Nothing applied yet: use the box as drawn, with the chosen pages.
      if (list.every(c => !c)) {
        const targets = pagesForScope(scope, current, pages.length);
        list = crops.map((_, i) => (targets.includes(i) ? clampMargins(draft, pages[i].width, pages[i].height) : null));
        setCrops(list);
      }
      const bytes = await normalizePdf(file);
      const out = await applyCrop(bytes, list, { cutMedia });
      setResult(new Blob([out as BlobPart], { type: 'application/pdf' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t.failed);
    } finally {
      setBusy(false);
    }
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const boxStyle = size ? {
    left: pct(draft.left, size.width), right: pct(draft.right, size.width),
    top: pct(draft.top, size.height), bottom: pct(draft.bottom, size.height),
  } : {};
  const baseName = file ? file.name.replace(/\.pdf$/i, '') : 'document';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file && (
        <Dropzone onDrop={onDrop} accept="application/pdf" multiple={false}>
          <div className="space-y-1">
            <p className="text-lg font-bold">{t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}
      {error && <Alert variant="error">{error}</Alert>}

      {file && pages.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-bold">{file.name}</p>
            <Button variant="ghost" onClick={reset}>{t.clear}</Button>
          </div>

          <div data-testid="thumbs" className="flex gap-2 overflow-x-auto pb-2">
            {pages.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => pick(i)}
                aria-label={t.thumb(i + 1)}
                aria-pressed={i === current}
                className={`relative shrink-0 border-2 ${i === current ? 'border-primary' : 'border-border'}`}
              >
                <img src={p.thumb} alt="" className="h-20 w-auto" />
                <span className="absolute bottom-0 left-0 bg-background/90 px-1 text-[10px] font-bold">{i + 1}{crops[i] ? ` · ${t.cropped}` : ''}</span>
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">{t.page(current + 1, pages.length)} · {t.hint}</p>
              {pageUrl && size && (
                <div className="flex justify-center">
                  <div
                    ref={boxRef}
                    data-testid="crop-stage"
                    className="relative inline-block touch-none select-none border-2 border-border"
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                  >
                    <img src={pageUrl} alt={t.thumb(current + 1)} draggable={false} className="block h-auto max-h-[70vh] w-auto max-w-full" />
                    {/* The shade stays inside the page; the handles may stick out past its edges. */}
                    <div className="pointer-events-none absolute inset-0 overflow-hidden">
                      <div className="absolute" style={{ ...boxStyle, boxShadow: '0 0 0 9999px rgba(0,0,0,0.45)' }} />
                    </div>
                    <div
                      data-testid="crop-box"
                      className="absolute cursor-move border-2 border-dashed border-primary"
                      style={boxStyle}
                      onPointerDown={onPointerDown('move')}
                    >
                      {HANDLES.map(h => (
                        <span
                          key={h}
                          data-handle={h}
                          className={`absolute h-4 w-4 border-2 border-primary bg-background ${HANDLE_POS[h]}`}
                          onPointerDown={onPointerDown(h)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {SIDES.map(side => (
                  <label key={side} className="space-y-1 text-xs font-bold">
                    <span>{t[side]}</span>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      inputMode="decimal"
                      value={round1(ptToMm(draft[side]))}
                      onChange={e => setSide(side, e.target.value)}
                      className="w-full border-2 border-border bg-background px-2 py-1 text-sm font-normal"
                    />
                  </label>
                ))}
              </div>
              <fieldset className="space-y-1">
                <legend className="text-xs font-bold">{t.applyTo}</legend>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(t.scopes) as CropScope[]).map(s => (
                    <Button key={s} variant={scope === s ? 'primary' : 'secondary'} aria-pressed={scope === s} onClick={() => setScope(s)}>{t.scopes[s]}</Button>
                  ))}
                </div>
              </fieldset>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={apply}><Crop className="h-4 w-4" />{t.apply}</Button>
                <Button variant="secondary" onClick={() => void autoCrop()} disabled={autoBusy}><Wand2 className="h-4 w-4" />{autoBusy ? t.autoWorking : t.auto}</Button>
                <Button variant="ghost" onClick={() => { setCrops(pages.map(() => null)); setDraft(ZERO_MARGINS); setResult(null); setNote(''); }}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
              </div>
              {note && <p data-testid="crop-note" className="text-xs text-muted-foreground">{note}</p>}
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={cutMedia} onChange={e => { setCutMedia(e.target.checked); setResult(null); }} />
                <span>
                  <span className="font-bold">{t.cutMedia}</span>
                  <span className="block text-xs text-muted-foreground">{t.cutMediaHint}</span>
                </span>
              </label>
              <Button onClick={() => void build()} disabled={busy}>{busy ? t.building : t.build}</Button>
            </div>
          </div>

          {result && (
            <div className="space-y-2">
              <PdfPreview source={result} label={t.preview} />
              <ResultActions blob={result} filename={`${baseName}-cropped.pdf`} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
