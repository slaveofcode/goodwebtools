import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useLivePreview } from '@/hooks/useLivePreview';
import { usePasteImage } from '@/hooks/usePasteImage';
import { downloadService } from '@/services/download';
import { imageError, newCanvas, stem } from '@/tools/image/batch.lib';
import { formatBytes } from '@/tools/image/canvas.lib';
import { decodeImage } from '@/tools/image/decode.lib';
import type { Traced } from '@/tools/image/trace.lib';
import type { TraceRequest } from '@/tools/image/trace.worker';
import TraceWorker from '@/tools/image/trace.worker?worker';
import { workerJob } from '@/tools/worker-job';
import { checker, Choice, legend, Slider } from './BatchParts';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; honest: string; drop: string; dropSub: string; opening: string; clear: string; mode: string; modes: { color: string; bw: string }; colors: string; colorsHint: string;
  threshold: string; thresholdHint: string; auto: string; invert: string; ink: string; smooth: string; smoothHint: string; speckle: string; speckleHint: string; drop2: string;
  original: string; result: string; working: string; facts: (shapes: number, colors: number, size: string) => string; photo: string; none: string; download: string; copy: string; failed: string; used: string; zoom: string;
}> = {
  en: {
    intro: 'Turn a logo, icon, signature or line drawing (PNG, JPG, WebP) into real vector shapes that stay sharp at any size. Traced on your device; nothing is uploaded.',
    honest: 'Works best on flat colours and clear edges. Photos don’t turn into good vectors: they become a poster-like picture made of thousands of shapes.',
    drop: 'Drop a logo or drawing here or click to browse', dropSub: 'PNG, JPG, WebP… · or paste (Ctrl/⌘ V)', opening: 'Opening…', clear: 'Start over',
    mode: 'What is it?', modes: { color: 'Colour', bw: 'Black & white' }, colors: 'Most colours to use', colorsHint: 'Fewer gives cleaner shapes and a smaller file. Colours that look alike are joined.',
    threshold: 'Light or dark?', thresholdHint: 'Higher counts more grey as dark.', auto: 'Set automatically', invert: 'Trace the light parts instead', ink: 'Shape colour',
    smooth: 'Smoothness', smoothHint: 'Low keeps corners sharp, high rounds them.', speckle: 'Remove specks', speckleHint: 'Spots smaller than this many pixels are left out.', drop2: 'Remove the background colour',
    original: 'Original', result: 'SVG', working: 'Tracing…', facts: (s, c, z) => `${s} shape${s === 1 ? '' : 's'} · ${c} colour${c === 1 ? '' : 's'} · ${z}`,
    photo: 'This looks like a photo or a very detailed picture. The SVG is big and slow to open. Use fewer colours and remove more specks, or keep it as a PNG or JPG.', none: 'Nothing was found to trace with these settings.',
    download: 'Download SVG', copy: 'Copy the SVG code', failed: 'This picture could not be traced.', used: 'Colours in the SVG', zoom: 'Zoom in',
  },
  id: {
    intro: 'Ubah logo, ikon, tanda tangan, atau gambar garis (PNG, JPG, WebP) menjadi bentuk vektor sungguhan yang tetap tajam di ukuran berapa pun. Diproses di perangkat Anda; tidak ada yang diunggah.',
    honest: 'Paling cocok untuk warna rata dan tepi yang jelas. Foto tidak bisa menjadi vektor yang bagus: hasilnya seperti poster yang tersusun dari ribuan bentuk.',
    drop: 'Letakkan logo atau gambar di sini atau klik untuk memilih', dropSub: 'PNG, JPG, WebP… · atau tempel (Ctrl/⌘ V)', opening: 'Membuka…', clear: 'Mulai lagi',
    mode: 'Jenis gambar', modes: { color: 'Berwarna', bw: 'Hitam putih' }, colors: 'Jumlah warna paling banyak', colorsHint: 'Makin sedikit makin bersih bentuknya dan makin kecil berkasnya. Warna yang mirip digabung.',
    threshold: 'Batas terang gelap', thresholdHint: 'Makin tinggi, makin banyak abu-abu yang dianggap gelap.', auto: 'Atur otomatis', invert: 'Ambil bagian yang terang', ink: 'Warna bentuk',
    smooth: 'Kehalusan', smoothHint: 'Rendah menjaga sudut tetap tajam, tinggi membulatkannya.', speckle: 'Hapus bintik', speckleHint: 'Bercak yang lebih kecil dari jumlah piksel ini dibuang.', drop2: 'Hapus warna latar',
    original: 'Asli', result: 'SVG', working: 'Memproses…', facts: (s, c, z) => `${s} bentuk · ${c} warna · ${z}`,
    photo: 'Ini tampaknya foto atau gambar yang sangat rinci. SVG-nya besar dan lambat dibuka. Kurangi warnanya dan hapus lebih banyak bintik, atau biarkan sebagai PNG atau JPG.', none: 'Tidak ada yang bisa diproses dengan pengaturan ini.',
    download: 'Unduh SVG', copy: 'Salin kode SVG', failed: 'Gambar ini tidak bisa diproses.', used: 'Warna di dalam SVG', zoom: 'Perbesar',
  },
};

const MAX_SIDE = 1600;
interface Source { name: string; rgba: Uint8ClampedArray; w: number; h: number; outW: number; outH: number; url: string }
interface Settings { mode: 'color' | 'bw'; colors: number; threshold: number | null; invert: boolean; speckle: number; smooth: number; dropBackground: boolean; ink: string }
const START: Settings = { mode: 'color', colors: 8, threshold: null, invert: false, speckle: 8, smooth: 40, dropBackground: false, ink: '#000000' };

export default function ImageToSvg({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [src, setSrc] = useState<Source | null>(null);
  const [s, setS] = useState<Settings>(START);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [zoom, setZoom] = useState(1);

  const open = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setSrc(null); setError(''); setOpening(true); setZoom(1);
    try {
      const d = await decodeImage(file);
      const k = Math.min(1, MAX_SIDE / Math.max(d.width, d.height));
      const { canvas, ctx } = newCanvas(Math.max(1, Math.round(d.width * k)), Math.max(1, Math.round(d.height * k)));
      ctx.drawImage(d.source, 0, 0, canvas.width, canvas.height);
      const outW = d.width, outH = d.height;
      d.close();
      setSrc({ name: file.name, rgba: ctx.getImageData(0, 0, canvas.width, canvas.height).data, w: canvas.width, h: canvas.height, outW, outH, url: canvas.toDataURL() });
    } catch (e) { setError(imageError(e, lang)); } finally { setOpening(false); }
  }, [lang]);
  usePasteImage(useCallback((f: File) => { void open([f]); }, [open]));

  const { result, busy, error: failed } = useLivePreview(src ? async signal => {
    setProgress(0);
    const request: TraceRequest = { rgba: src.rgba, width: src.w, height: src.h, outWidth: src.outW, outHeight: src.outH, options: s };
    return workerJob<Traced & { threshold: number }>(new TraceWorker(), request, signal, p => setProgress(p * 100));
  } : null, [src, s], { delay: 250 });

  const blob = useMemo(() => (result ? new Blob([result.svg], { type: 'image/svg+xml' }) : null), [result]);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) { setUrl(''); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const set = (patch: Partial<Settings>) => setS(old => ({ ...old, ...patch }));
  const heavy = !!result && (result.shapes > 1500 || result.svg.length > 1_500_000);
  const pic = (u: string, alt: string, id?: string) => (
    <div className={`max-h-[55vh] overflow-auto border-2 border-border ${checker}`}>
      <img src={u} alt={alt} data-testid={id} style={{ width: zoom === 1 ? undefined : `${zoom * 100}%` }} className={`mx-auto block ${zoom === 1 ? 'max-h-[54vh] max-w-full' : 'max-w-none'} ${id && busy ? 'opacity-60' : ''}`} />
    </div>
  );

  return (
    <div className="space-y-4">
      {!src && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      {!src && !opening && (
        <Dropzone onDrop={open} accept="image/*,.heic,.heif" multiple={false}>
          <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
        </Dropzone>
      )}
      {opening && <p role="status" className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {error && <Alert variant="error">{error}</Alert>}
      <p className="text-xs text-muted-foreground">{t.honest}</p>
      {src && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-all text-sm font-bold">{src.name}</p>
            <Button variant="ghost" onClick={() => { setSrc(null); setError(''); }}>{t.clear}</Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="min-w-0 space-y-2"><h2 className={legend}>{t.original}</h2>{pic(src.url, t.original)}</section>
            <section className="min-w-0 space-y-2" aria-busy={busy}><h2 className={legend}>{t.result}</h2>
              {url && pic(url, t.result, 'svg-result')}
              {busy && <ProgressBar percent={progress} label={t.working} />}
              {failed && <Alert variant="error">{t.failed}</Alert>}
              {result && !busy && (result.shapes
                ? <p data-testid="svg-facts" className="text-xs text-muted-foreground">{t.facts(result.shapes, result.colors.length, formatBytes(blob!.size))}</p>
                : <p className="text-sm">{t.none}</p>)}
            </section>
          </div>
          {heavy && !busy && <p role="status" className="border-2 border-border bg-yellow-300 p-2 text-sm text-black">{t.photo}</p>}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-4">
              <Choice label={t.mode} value={s.mode} options={[['color', t.modes.color], ['bw', t.modes.bw]]} onChange={mode => set({ mode })} />
              {s.mode === 'color' ? (
                <>
                  <Slider label={t.colors} value={s.colors} min={2} max={48} onChange={colors => set({ colors })} hint={t.colorsHint} />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.dropBackground} onChange={e => set({ dropBackground: e.target.checked })} />{t.drop2}</label>
                </>
              ) : (
                <>
                  <Slider label={t.threshold} value={s.threshold ?? result?.threshold ?? 128} min={1} max={255} onChange={threshold => set({ threshold })} hint={t.thresholdHint} />
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.threshold === null} onChange={e => set({ threshold: e.target.checked ? null : result?.threshold ?? 128 })} />{t.auto}</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.invert} onChange={e => set({ invert: e.target.checked })} />{t.invert}</label>
                  <label className="flex items-center gap-2 text-sm"><input type="color" value={s.ink} onChange={e => set({ ink: e.target.value })} className="h-8 w-10 border-2 border-border bg-background" />{t.ink}</label>
                </>
              )}
            </div>
            <div className="space-y-4">
              <Slider label={t.smooth} value={s.smooth} min={0} max={100} step={5} onChange={smooth => set({ smooth })} hint={t.smoothHint} />
              <Slider label={t.speckle} value={s.speckle} min={0} max={200} step={2} unit=" px" onChange={speckle => set({ speckle })} hint={t.speckleHint} />
              <Slider label={t.zoom} value={zoom} min={1} max={8} step={0.5} unit="×" onChange={setZoom} />
            </div>
          </div>
          {result && result.colors.length > 0 && (
            <ul aria-label={t.used} className="flex flex-wrap gap-2 text-xs">
              {result.colors.map(c => <li key={c} className="flex items-center gap-1 border-2 border-border px-1.5 py-0.5 font-mono"><span aria-hidden="true" className="h-3 w-3 border border-border" style={{ background: c }} />{c}</li>)}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || !blob || !result?.shapes} onClick={() => { if (blob) void downloadService.download(blob, `${stem(src.name)}.svg`); }}><Download className="h-4 w-4" />{t.download}</Button>
            {result && result.shapes > 0 && !heavy && <CopyButton value={result.svg} label={t.copy} />}
          </div>
        </>
      )}
    </div>
  );
}
