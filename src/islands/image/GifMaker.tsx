import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Download } from 'lucide-react';
import { DecimalInput } from '@/islands/calculators/DecimalInput';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useLivePreview } from '@/hooks/useLivePreview';
import { downloadService } from '@/services/download';
import { newCanvas, stem } from '@/tools/image/batch.lib';
import { formatBytes } from '@/tools/image/canvas.lib';
import { delayTicks, frameOrder, gifSize, place, type Fit, type Shape } from '@/tools/image/gif-maker.lib';
import type { RgbaFrame } from '@/tools/image/gif.lib';
import type { GifRequest } from '@/tools/image/gif.worker';
import GifWorker from '@/tools/image/gif.worker?worker';
import { workerJob } from '@/tools/worker-job';
import { BatchDrop, BatchStrip, checker, Choice, field, Slider } from './BatchParts';
import { useImageBatch } from './useImageBatch';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; one: string; chosen: (i: number, n: number, name: string) => string; earlier: string; later: string; own: string; ownDelay: string; byName: string; flip: string;
  delay: string; seconds: string; shape: string; shapes: Record<Shape, string>; side: string; fit: string; fits: Record<Fit, string>; clear: string; color: string; loop: string; loops: { forever: string; once: string; some: string }; times: string; back: string;
  quality: string; qualities: Record<string, string>; result: string; working: string; facts: (n: number, s: string, w: number, h: number, size: string) => string; capped: string; failed: string; save: string; big: string;
}> = {
  en: {
    intro: 'Make an animated GIF from photos, screenshots or drawings. Put them in order, set how long each one stays, and watch the real result. Nothing is uploaded.',
    drop: 'Drop two or more pictures here or click to browse', dropSub: 'JPG, PNG, WebP, HEIC… · or paste (Ctrl/⌘ V)', one: 'Add at least one more picture to make it move.', chosen: (i, n, name) => `Picture ${i} of ${n}: ${name}`, earlier: 'Move earlier', later: 'Move later',
    own: 'Its own time', ownDelay: 'Seconds for this picture', byName: 'Sort by file name', flip: 'Reverse order', delay: 'Seconds per picture', seconds: 's',
    shape: 'Shape', shapes: { first: 'Like the first picture', '1:1': 'Square 1:1', '4:3': '4:3', '16:9': 'Wide 16:9', '3:4': 'Tall 3:4', '9:16': 'Tall 9:16' }, side: 'Longest side', fit: 'Pictures with another shape', fits: { contain: 'Show all', cover: 'Fill (cut edges)', stretch: 'Stretch' },
    clear: 'See-through background', color: 'Background colour', loop: 'Play', loops: { forever: 'Forever', once: 'Once', some: 'A few times' }, times: 'Times', back: 'Play there and back',
    quality: 'File size', qualities: { best: 'Best quality', small: 'Smaller', tiny: 'Smallest' }, result: 'Your GIF', working: 'Making the GIF…', facts: (n, s, w, h, z) => `${n} frames · ${s} s · ${w}×${h} px · ${z}`,
    capped: 'Made smaller, because this many frames at that size would use too much memory.', failed: 'The GIF could not be made. Try fewer pictures or a smaller size.', save: 'Download GIF', big: 'Over 15 MB: many chat apps and forums refuse this. Lower the size or pick a smaller file size.',
  },
  id: {
    intro: 'Buat GIF bergerak dari foto, tangkapan layar, atau gambar. Atur urutannya, tentukan lama tiap gambar, dan lihat hasil aslinya langsung. Tidak ada yang diunggah.',
    drop: 'Letakkan dua gambar atau lebih di sini atau klik untuk memilih', dropSub: 'JPG, PNG, WebP, HEIC… · atau tempel (Ctrl/⌘ V)', one: 'Tambahkan minimal satu gambar lagi supaya bisa bergerak.', chosen: (i, n, name) => `Gambar ${i} dari ${n}: ${name}`, earlier: 'Majukan', later: 'Mundurkan',
    own: 'Waktu sendiri', ownDelay: 'Detik untuk gambar ini', byName: 'Urutkan menurut nama', flip: 'Balik urutan', delay: 'Detik per gambar', seconds: 'dtk',
    shape: 'Bentuk', shapes: { first: 'Seperti gambar pertama', '1:1': 'Persegi 1:1', '4:3': '4:3', '16:9': 'Lebar 16:9', '3:4': 'Tegak 3:4', '9:16': 'Tegak 9:16' }, side: 'Sisi terpanjang', fit: 'Gambar yang bentuknya lain', fits: { contain: 'Tampil semua', cover: 'Penuhi (tepi terpotong)', stretch: 'Regangkan' },
    clear: 'Latar transparan', color: 'Warna latar', loop: 'Putar', loops: { forever: 'Terus-menerus', once: 'Sekali', some: 'Beberapa kali' }, times: 'Jumlah putaran', back: 'Putar maju lalu mundur',
    quality: 'Ukuran berkas', qualities: { best: 'Kualitas terbaik', small: 'Lebih kecil', tiny: 'Paling kecil' }, result: 'GIF Anda', working: 'Membuat GIF…', facts: (n, s, w, h, z) => `${n} frame · ${s} dtk · ${w}×${h} px · ${z}`,
    capped: 'Ukurannya dikecilkan karena frame sebanyak ini akan memakan terlalu banyak memori.', failed: 'GIF tidak bisa dibuat. Coba kurangi gambar atau ukurannya.', save: 'Unduh GIF', big: 'Lebih dari 15 MB: banyak aplikasi chat dan forum menolaknya. Kecilkan ukurannya atau pilih ukuran berkas yang lebih kecil.',
  },
};

const SHAPES: Shape[] = ['first', '1:1', '4:3', '16:9', '3:4', '9:16'];
const QUALITY = { best: { colors: 256, lossy: 0 }, small: { colors: 128, lossy: 25 }, tiny: { colors: 48, lossy: 50 } };
interface Own { delay: number | null }

export default function GifMaker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const batch = useImageBatch<Own>({ initial: { delay: null }, lang });
  const { items, current } = batch;
  const [delay, setDelay] = useState(0.5);
  const [shape, setShape] = useState<Shape>('first');
  const [side, setSide] = useState(480);
  const [fit, setFit] = useState<Fit>('contain');
  const [clear, setClear] = useState(false);
  const [color, setColor] = useState('#ffffff');
  const [loop, setLoop] = useState<'forever' | 'once' | 'some'>('forever');
  const [times, setTimes] = useState(3);
  const [back, setBack] = useState(false);
  const [quality, setQuality] = useState<keyof typeof QUALITY>('best');
  const [progress, setProgress] = useState(0);

  const order = useMemo(() => frameOrder(items.length, back), [items.length, back]);
  const first = items[0];
  const size = first ? gifSize(shape, side, first.width, first.height, order.length) : null;
  const ready = items.length > 1 && !batch.opening;

  const { result, busy, error } = useLivePreview(ready && size ? async signal => {
    setProgress(0);
    const { canvas, ctx } = newCanvas(size.width, size.height);
    ctx.imageSmoothingQuality = 'high';
    const pictures = items.map(x => {
      ctx.clearRect(0, 0, size.width, size.height);
      if (!clear) { ctx.fillStyle = color; ctx.fillRect(0, 0, size.width, size.height); }
      const p = place(fit, x.preview.width, x.preview.height, size.width, size.height);
      ctx.drawImage(x.preview, p.x, p.y, p.w, p.h);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    });
    const frames: RgbaFrame[] = order.map(i => ({ data: pictures[i], delay: delayTicks(items[i].settings.delay ?? delay) }));
    const plays = loop === 'forever' ? 0 : loop === 'once' ? 1 : Math.min(1000, Math.max(2, Math.round(times) || 2));
    const request: GifRequest = { type: 'encode', frames, options: { width: size.width, height: size.height, plays, ...QUALITY[quality] } };
    const bytes = await workerJob<Uint8Array<ArrayBuffer>>(new GifWorker(), request, signal, p => setProgress(p * 100));
    return { blob: new Blob([bytes], { type: 'image/gif' }), frames: frames.length, seconds: frames.reduce((s, f) => s + f.delay, 0) / 100, width: size.width, height: size.height };
  } : null, [items, delay, shape, side, fit, clear, color, loop, times, back, quality, ready], { delay: 300 });

  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!result) { setUrl(''); return; }
    const u = URL.createObjectURL(result.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [result]);

  const at = current ? items.indexOf(current) : -1;
  const move = (by: number) => batch.arrange(list => { const [x] = list.splice(at, 1); list.splice(at + by, 0, x); return list; });
  const n = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });

  return (
    <div className="space-y-4">
      {!current && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      <BatchDrop batch={batch} lang={lang} title={t.drop} sub={t.dropSub} />
      {current && (
        <>
          <BatchStrip batch={batch} lang={lang} />
          <div className="space-y-2 border-2 border-border p-3">
            <p className="break-all text-sm font-bold" data-testid="gif-picture">{t.chosen(at + 1, items.length, current.file.name)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" disabled={at < 1} onClick={() => move(-1)}><ArrowLeft className="h-4 w-4" />{t.earlier}</Button>
              <Button variant="secondary" disabled={at >= items.length - 1} onClick={() => move(1)}><ArrowRight className="h-4 w-4" />{t.later}</Button>
              <Button variant="ghost" disabled={items.length < 2} onClick={() => batch.arrange(l => l.sort((a, b) => a.file.name.localeCompare(b.file.name, lang, { numeric: true })))}>{t.byName}</Button>
              <Button variant="ghost" disabled={items.length < 2} onClick={() => batch.arrange(l => l.reverse())}>{t.flip}</Button>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={current.settings.delay !== null} onChange={e => batch.update(() => ({ delay: e.target.checked ? delay : null }), current.id)} />{t.own}</label>
            {current.settings.delay !== null && <div className="max-w-48"><DecimalInput key={current.id} label={t.ownDelay} value={current.settings.delay} onChange={v => batch.update(() => ({ delay: v }), current.id)} lang={lang} suffix={t.seconds} /></div>}
          </div>
          {!ready && !batch.opening && <p role="status" className="border-2 border-border bg-muted p-2 text-sm font-bold">{t.one}</p>}
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label={t.result} aria-busy={busy} className="min-w-0 space-y-2">
              {ready && (
                <>
                  {url && <div className={`mx-auto w-fit max-w-full border-2 border-border ${clear ? checker : ''}`}><img src={url} alt={t.result} data-testid="gif-result" className={`block max-h-[60vh] max-w-full ${busy ? 'opacity-60' : ''}`} /></div>}
                  {busy && <ProgressBar percent={progress} label={t.working} />}
                  {error && <Alert variant="error">{t.failed}</Alert>}
                  {result && !busy && <p data-testid="gif-facts" className="text-center text-sm">{t.facts(result.frames, n(result.seconds), result.width, result.height, formatBytes(result.blob.size))}</p>}
                  {size?.capped && <p className="text-xs font-bold">{t.capped}</p>}
                  {result && !busy && result.blob.size > 15 * 1024 * 1024 && <p role="status" className="border-2 border-border bg-yellow-300 p-2 text-sm text-black">{t.big}</p>}
                  <Button disabled={!result || busy} onClick={() => { if (result) void downloadService.download(result.blob, `${stem(items[0].file.name)}.gif`); }}><Download className="h-4 w-4" />{t.save}</Button>
                </>
              )}
            </section>
            <div className="min-w-0 space-y-4">
              <DecimalInput label={t.delay} value={delay} onChange={setDelay} lang={lang} suffix={t.seconds} />
              <label className="block space-y-1 text-xs font-bold"><span>{t.shape}</span>
                <select value={shape} onChange={e => setShape(e.target.value as Shape)} className={field}>{SHAPES.map(k => <option key={k} value={k}>{t.shapes[k]}</option>)}</select>
              </label>
              <Slider label={t.side} value={side} min={64} max={1000} step={8} unit=" px" onChange={setSide} />
              <Choice label={t.fit} value={fit} options={[['contain', t.fits.contain], ['cover', t.fits.cover], ['stretch', t.fits.stretch]]} onChange={setFit} />
              <div className="space-y-2">
                {!clear && <label className="flex items-center gap-2 text-sm"><input type="color" value={color} onChange={e => setColor(e.target.value)} className="h-8 w-10 border-2 border-border bg-background" />{t.color}</label>}
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={clear} onChange={e => setClear(e.target.checked)} />{t.clear}</label>
              </div>
              <Choice label={t.loop} value={loop} options={[['forever', t.loops.forever], ['once', t.loops.once], ['some', t.loops.some]]} onChange={setLoop} />
              {loop === 'some' && <Slider label={t.times} value={times} min={2} max={20} unit="×" onChange={setTimes} />}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={back} onChange={e => setBack(e.target.checked)} />{t.back}</label>
              <Choice label={t.quality} value={quality} options={[['best', t.qualities.best], ['small', t.qualities.small], ['tiny', t.qualities.tiny]]} onChange={setQuality} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
