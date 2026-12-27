import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useLivePreview } from '@/hooks/useLivePreview';
import { usePasteImage } from '@/hooks/usePasteImage';
import { downloadService } from '@/services/download';
import { encode, imageError, newCanvas, stem } from '@/tools/image/batch.lib';
import { decodeImage } from '@/tools/image/decode.lib';
import type { SketchOptions, SketchStyle } from '@/tools/image/sketch.lib';
import type { SketchRequest } from '@/tools/image/sketch.worker';
import SketchWorker from '@/tools/image/sketch.worker?worker';
import { workerJob } from '@/tools/worker-job';
import { Choice, Slider } from './BatchParts';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; opening: string; clear: string; style: string; styles: Record<SketchStyle, string>; strength: Record<SketchStyle, string>; line: string; levels: string; shade: string; shadeHint: string;
  hold: string; preview: string; working: string; format: string; save: string; saving: string; cancel: string; size: (w: number, h: number) => string; shrunk: string; failed: string; note: string;
}> = {
  en: {
    intro: 'Turn a photo into a pencil sketch, coloured pencil, ink drawing, cartoon or poster. Change the lines and see the result at once. Done on your device; nothing is uploaded.',
    drop: 'Drop a photo here or click to browse', dropSub: 'JPG, PNG, WebP, HEIC… · or paste (Ctrl/⌘ V)', opening: 'Opening…', clear: 'Another photo',
    style: 'Style', styles: { pencil: 'Pencil', color: 'Colour pencil', ink: 'Ink', cartoon: 'Cartoon', poster: 'Poster' },
    strength: { pencil: 'How dark', color: 'How dark', ink: 'How many lines', cartoon: 'Outlines', poster: 'Contrast' }, line: 'Line width', levels: 'Colour steps', shade: 'Shading', shadeHint: 'Keeps some of the dark areas of the photo.',
    hold: 'Hold to see the photo', preview: 'Preview', working: 'Drawing…', format: 'Save as', save: 'Download', saving: 'Drawing at full size…', cancel: 'Stop', size: (w, h) => `Picture: ${w}×${h} px`, shrunk: 'Very large photos are saved at up to 4000 px on the longest side.', failed: 'This photo could not be drawn. Try a smaller one.',
    note: 'A clear, well-lit photo with a calm background works best. This is an image effect, not AI and not a hand drawing.',
  },
  id: {
    intro: 'Ubah foto menjadi sketsa pensil, pensil warna, gambar tinta, kartun, atau poster. Atur garisnya dan hasilnya langsung terlihat. Diproses di perangkat Anda; tidak ada yang diunggah.',
    drop: 'Letakkan foto di sini atau klik untuk memilih', dropSub: 'JPG, PNG, WebP, HEIC… · atau tempel (Ctrl/⌘ V)', opening: 'Membuka…', clear: 'Foto lain',
    style: 'Gaya', styles: { pencil: 'Pensil', color: 'Pensil warna', ink: 'Tinta', cartoon: 'Kartun', poster: 'Poster' },
    strength: { pencil: 'Kepekatan', color: 'Kepekatan', ink: 'Banyaknya garis', cartoon: 'Garis tepi', poster: 'Kontras' }, line: 'Tebal garis', levels: 'Tingkat warna', shade: 'Arsiran', shadeHint: 'Mempertahankan sebagian area gelap dari foto.',
    hold: 'Tahan untuk melihat foto asli', preview: 'Pratinjau', working: 'Menggambar…', format: 'Simpan sebagai', save: 'Unduh', saving: 'Menggambar ukuran penuh…', cancel: 'Hentikan', size: (w, h) => `Gambar: ${w}×${h} px`, shrunk: 'Foto yang sangat besar disimpan paling besar 4000 px di sisi terpanjang.', failed: 'Foto ini tidak bisa digambar. Coba yang lebih kecil.',
    note: 'Paling bagus dengan foto yang jelas, terang, dan latarnya tidak ramai. Ini efek gambar, bukan AI dan bukan gambar tangan.',
  },
};

const PREVIEW = 900, FULL = 4000;
const STYLES: SketchStyle[] = ['pencil', 'color', 'ink', 'cartoon', 'poster'];
/** A good starting point for each style. */
const START: Record<SketchStyle, Omit<SketchOptions, 'style'>> = {
  pencil: { strength: 50, line: 35, levels: 5, shade: 25 }, color: { strength: 40, line: 30, levels: 5, shade: 15 }, ink: { strength: 50, line: 25, levels: 5, shade: 0 },
  cartoon: { strength: 45, line: 20, levels: 6, shade: 0 }, poster: { strength: 45, line: 20, levels: 5, shade: 0 },
};
interface Photo { name: string; full: HTMLCanvasElement; small: ImageData; url: string; shrunk: boolean }

export default function PhotoToSketch({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [style, setStyle] = useState<SketchStyle>('pencil');
  const [all, setAll] = useState(START);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [original, setOriginal] = useState(false);
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const [saving, setSaving] = useState<number | null>(null);
  const job = useRef<AbortController | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const o = all[style];

  const open = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    job.current?.abort(); setPhoto(null); setError(''); setOpening(true);
    try {
      const d = await decodeImage(file);
      const draw = (max: number) => {
        const k = Math.min(1, max / Math.max(d.width, d.height));
        const c = newCanvas(Math.max(1, Math.round(d.width * k)), Math.max(1, Math.round(d.height * k)));
        c.ctx.imageSmoothingQuality = 'high'; c.ctx.drawImage(d.source, 0, 0, c.canvas.width, c.canvas.height);
        return c;
      };
      const full = draw(FULL), small = draw(PREVIEW), shrunk = Math.max(d.width, d.height) > FULL;
      d.close();
      setPhoto({ name: file.name, full: full.canvas, small: small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height), url: small.canvas.toDataURL(), shrunk });
    } catch (e) { setError(imageError(e, lang)); } finally { setOpening(false); }
  }, [lang]);
  usePasteImage(useCallback((f: File) => { void open([f]); }, [open]));
  useEffect(() => () => job.current?.abort(), []);

  const { result, busy, error: failed } = useLivePreview(photo ? async signal => {
    const { data, width, height } = photo.small;
    const request: SketchRequest = { rgba: data, width, height, options: { style, ...o } };
    return { data: await workerJob<Uint8ClampedArray<ArrayBuffer>>(new SketchWorker(), request, signal), width, height };
  } : null, [photo, style, o], { delay: 120 });
  useEffect(() => {
    if (!result || !view.current) return;
    view.current.width = result.width; view.current.height = result.height;
    view.current.getContext('2d')?.putImageData(new ImageData(result.data, result.width, result.height), 0, 0);
  }, [result]);

  const save = async () => {
    if (!photo) return;
    const ctl = new AbortController(); job.current = ctl;
    setSaving(0); setError('');
    try {
      const { width, height } = photo.full, src = photo.full.getContext('2d')!.getImageData(0, 0, width, height);
      const request: SketchRequest = { rgba: src.data, width, height, options: { style, ...o } };
      const data = await workerJob<Uint8ClampedArray<ArrayBuffer>>(new SketchWorker(), request, ctl.signal, p => setSaving(p * 100), [src.data.buffer]);
      const { canvas, ctx } = newCanvas(width, height);
      ctx.putImageData(new ImageData(data, width, height), 0, 0);
      const blob = await encode(canvas, format === 'jpg' ? 'image/jpeg' : 'image/png', 0.93);
      if (!ctl.signal.aborted) await downloadService.download(blob, `${stem(photo.name)}-${style}.${format}`);
    } catch { if (!ctl.signal.aborted) setError(t.failed); } finally { if (job.current === ctl) { job.current = null; setSaving(null); } }
  };
  const set = (patch: Partial<Omit<SketchOptions, 'style'>>) => setAll(a => ({ ...a, [style]: { ...a[style], ...patch } }));

  return (
    <div className="space-y-4">
      {!photo && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      {!photo && !opening && (
        <Dropzone onDrop={open} accept="image/*,.heic,.heif" multiple={false}>
          <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
        </Dropzone>
      )}
      {opening && <p role="status" className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {error && <Alert variant="error">{error}</Alert>}
      {photo && (
        <>
          <Choice label={t.style} value={style} options={STYLES.map(k => [k, t.styles[k]] as [SketchStyle, string])} onChange={setStyle} />
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="min-w-0 space-y-2" aria-busy={busy}>
              <div className="relative mx-auto w-fit max-w-full border-2 border-border bg-white">
                <canvas ref={view} width={photo.small.width} height={photo.small.height} role="img" aria-label={`${t.preview}: ${t.styles[style]}`} data-testid="sketch-view" data-ready={!busy && !!result} className="block max-h-[60vh] max-w-full" />
                {(original || !result) && <img src={photo.url} alt="" className="absolute inset-0 h-full w-full" />}
                {busy && <span role="status" className="absolute left-2 top-2 border-2 border-border bg-background px-2 text-xs font-bold">{t.working}</span>}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" aria-pressed={original} className="touch-none select-none border-2 border-border bg-muted px-3 py-1 text-sm font-bold"
                  onPointerDown={() => setOriginal(true)} onPointerUp={() => setOriginal(false)} onPointerLeave={() => setOriginal(false)} onPointerCancel={() => setOriginal(false)} onContextMenu={e => e.preventDefault()}
                  onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') setOriginal(true); }} onKeyUp={() => setOriginal(false)} onBlur={() => setOriginal(false)}>{t.hold}</button>
                <Button variant="ghost" onClick={() => { job.current?.abort(); setPhoto(null); setError(''); }}>{t.clear}</Button>
              </div>
              {failed && <Alert variant="error">{t.failed}</Alert>}
            </section>
            <div className="min-w-0 space-y-4">
              <Slider label={t.strength[style]} value={o.strength} min={0} max={100} onChange={strength => set({ strength })} />
              {style !== 'poster' && <Slider label={t.line} value={o.line} min={0} max={100} onChange={line => set({ line })} />}
              {(style === 'pencil' || style === 'color') && <Slider label={t.shade} value={o.shade} min={0} max={100} onChange={shade => set({ shade })} hint={t.shadeHint} />}
              {(style === 'cartoon' || style === 'poster') && <Slider label={t.levels} value={o.levels} min={2} max={12} onChange={levels => set({ levels })} />}
              <Choice label={t.format} value={format} options={[['jpg', 'JPG'], ['png', 'PNG']]} onChange={setFormat} />
              <p className="text-xs text-muted-foreground">{t.size(photo.full.width, photo.full.height)}{photo.shrunk && ` · ${t.shrunk}`}</p>
              {saving === null ? <Button onClick={() => void save()}><Download className="h-4 w-4" />{t.save}</Button>
                : <div className="space-y-2"><ProgressBar percent={saving} label={t.saving} /><Button variant="secondary" onClick={() => job.current?.abort()}>{t.cancel}</Button></div>}
              <p className="text-xs text-muted-foreground">{t.note}</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
