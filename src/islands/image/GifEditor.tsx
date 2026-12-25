import { Download } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { useLivePreview } from '@/hooks/useLivePreview';
import { formatBytes } from '@/tools/image/canvas.lib';
import { GifReader, runGifEdit, type GifInfo } from '@/tools/image/gif.client';
import type { EditOptions, Rect } from '@/tools/image/gif.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; download: string; drop: string; dropSub: string; opening: string; clear: string; reset: string;
  original: string; frame: (n: number, total: number) => string; facts: (w: number, h: number, frames: number, sec: string) => string;
  compress: string; presets: Record<Preset, string>; colors: string; lossy: string; lossyHint: string; keep: string; keepAll: string; keepNth: (n: number) => string;
  size: string; width: string; height: string; lock: string; crop: string; cropOn: string; cropHint: string; left: string; top: string; cropW: string; cropH: string;
  time: string; from: string; to: string; setFrom: string; setTo: string; speed: string; reverse: string; plays: string; forever: string; playTimes: string;
  result: string; before: string; after: string; smaller: (pct: number) => string; bigger: (pct: number) => string; same: string; biggerHint: string; working: string; alt: string;
  errors: { notGif: string; tooBig: string; memory: string; failed: string };
}> = {
  en: {
    intro: 'Make a GIF smaller, resize, crop or trim it, change its speed, play it backwards or set how often it repeats. The result and its size update as you go. Everything happens in your browser — nothing is uploaded.',
    download: 'Download', drop: 'Drop a GIF here or click to browse', dropSub: 'Transparent GIFs work too', opening: 'Opening the GIF…', clear: 'Start over', reset: 'Undo all changes',
    original: 'Original', frame: (n, total) => `Frame ${n} of ${total}`, facts: (w, h, frames, sec) => `${w}×${h} px · ${frames} frame${frames === 1 ? '' : 's'} · ${sec} s`,
    compress: 'Compress', presets: { none: 'Off', light: 'Light', medium: 'Medium', strong: 'Strong' }, colors: 'Colours', lossy: 'Lossy compression',
    lossyHint: 'Higher is smaller, with more visible streaks.', keep: 'Frames', keepAll: 'Keep all', keepNth: n => `Keep every ${n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`}`,
    size: 'Size', width: 'Width (px)', height: 'Height (px)', lock: 'Keep proportions', crop: 'Crop', cropOn: 'Crop the picture', cropHint: 'Drag the box on the original, or type the numbers.',
    left: 'From left', top: 'From top', cropW: 'Crop width', cropH: 'Crop height',
    time: 'Frames & speed', from: 'First frame', to: 'Last frame', setFrom: 'Start at this frame', setTo: 'End at this frame', speed: 'Speed', reverse: 'Play backwards', plays: 'Repeat', forever: 'Forever', playTimes: 'Times to play',
    result: 'Result', before: 'Before', after: 'After', smaller: p => `${p}% smaller`, bigger: p => `${p}% bigger`, same: 'same size',
    biggerHint: 'This came out bigger than the original. Try fewer colours, more lossy compression or a smaller size.', working: 'Updating…', alt: 'Edited GIF',
    errors: { notGif: 'This file is not a GIF, or it is damaged.', tooBig: 'This GIF is too big to play backwards in the browser. Make it smaller or keep fewer frames first.', memory: 'The browser ran out of memory. Make the GIF smaller or keep fewer frames.', failed: 'Could not process this GIF.' },
  },
  id: {
    intro: 'Perkecil GIF, ubah ukurannya, potong gambar atau durasinya, ubah kecepatannya, putar mundur, atau atur berapa kali diulang. Hasil dan ukurannya langsung diperbarui. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    download: 'Unduh', drop: 'Letakkan GIF di sini atau klik untuk memilih', dropSub: 'GIF transparan juga bisa', opening: 'Membuka GIF…', clear: 'Mulai lagi', reset: 'Batalkan semua perubahan',
    original: 'Asli', frame: (n, total) => `Frame ${n} dari ${total}`, facts: (w, h, frames, sec) => `${w}×${h} px · ${frames} frame · ${sec} dtk`,
    compress: 'Kompres', presets: { none: 'Mati', light: 'Ringan', medium: 'Sedang', strong: 'Kuat' }, colors: 'Jumlah warna', lossy: 'Kompresi lossy',
    lossyHint: 'Makin tinggi makin kecil, tetapi goresannya makin terlihat.', keep: 'Frame', keepAll: 'Simpan semua', keepNth: n => `Simpan tiap frame ke-${n}`,
    size: 'Ukuran', width: 'Lebar (px)', height: 'Tinggi (px)', lock: 'Jaga proporsi', crop: 'Potong', cropOn: 'Potong gambarnya', cropHint: 'Geser kotak di gambar asli, atau ketik angkanya.',
    left: 'Dari kiri', top: 'Dari atas', cropW: 'Lebar potongan', cropH: 'Tinggi potongan',
    time: 'Frame & kecepatan', from: 'Frame pertama', to: 'Frame terakhir', setFrom: 'Mulai dari frame ini', setTo: 'Akhiri di frame ini', speed: 'Kecepatan', reverse: 'Putar mundur', plays: 'Pengulangan', forever: 'Terus-menerus', playTimes: 'Berapa kali diputar',
    result: 'Hasil', before: 'Sebelum', after: 'Sesudah', smaller: p => `${p}% lebih kecil`, bigger: p => `${p}% lebih besar`, same: 'ukuran sama',
    biggerHint: 'Hasilnya lebih besar dari aslinya. Coba kurangi warna, naikkan kompresi lossy, atau perkecil ukurannya.', working: 'Memperbarui…', alt: 'GIF hasil edit',
    errors: { notGif: 'Berkas ini bukan GIF, atau rusak.', tooBig: 'GIF ini terlalu besar untuk diputar mundur di browser. Perkecil dulu atau simpan lebih sedikit frame.', memory: 'Browser kehabisan memori. Perkecil GIF atau simpan lebih sedikit frame.', failed: 'GIF ini tidak bisa diproses.' },
  },
};

type Preset = 'none' | 'light' | 'medium' | 'strong';
const PRESETS: Record<Preset, Pick<EditOptions, 'colors' | 'lossy' | 'keepEvery'>> = {
  none: { colors: 256, lossy: 0, keepEvery: 1 },
  light: { colors: 128, lossy: 20, keepEvery: 1 },
  medium: { colors: 64, lossy: 40, keepEvery: 1 },
  strong: { colors: 32, lossy: 60, keepEvery: 2 },
};
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const MAX_SIDE = 4000;
type Corner = 'nw' | 'ne' | 'sw' | 'se';
const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];

interface Settings extends Pick<EditOptions, 'colors' | 'lossy' | 'keepEvery' | 'speed' | 'reverse' | 'plays' | 'start' | 'end'> {
  crop: Rect | null;
  /** null = as big as the (cropped) original */
  width: number | null; height: number | null; lock: boolean;
}
const initial = (g: GifInfo): Settings => ({ ...PRESETS.none, speed: 1, reverse: false, plays: g.plays, start: 0, end: g.delays.length - 1, crop: null, width: null, height: null, lock: true });
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** A number box that lets you clear and retype; a value counts once it is a number, and is tidied up on leaving. */
function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="block space-y-1 text-xs font-bold">
      <span>{label}</span>
      <input
        type="number" inputMode="numeric" min={min} max={max} value={text ?? value}
        onChange={e => { setText(e.target.value); const v = Math.round(Number(e.target.value)); if (e.target.value && v >= min && v <= max) onChange(v); }}
        onBlur={() => { if (text) onChange(clamp(Math.round(Number(text)) || min, min, max)); setText(null); }}
        className="w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
      />
    </label>
  );
}

export default function GifEditor({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [info, setInfo] = useState<GifInfo | null>(null);
  const [s, setS] = useState<Settings | null>(null);
  const [shown, setShown] = useState(0);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const readerRef = useRef<GifReader | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ corner: Corner | null; x: number; y: number; start: Rect } | null>(null);
  const jobRef = useRef(0);

  useEffect(() => () => readerRef.current?.close(), []);

  const explain = (message: string) =>
    /not a GIF|no pictures/.test(message) ? t.errors.notGif : message === 'too-big-to-reverse' ? t.errors.tooBig : /alloc|memory|array length/i.test(message) ? t.errors.memory : t.errors.failed;

  const reset = () => {
    jobRef.current++;
    readerRef.current?.close(); readerRef.current = null;
    setFile(null); setBytes(null); setInfo(null); setS(null); setShown(0); setError(''); setOpening(false);
  };

  const onDrop = async (files: File[]) => {
    const f = files.find(x => x.type === 'image/gif' || x.name.toLowerCase().endsWith('.gif')) ?? files[0];
    if (!f) return;
    reset();
    const job = jobRef.current;
    setOpening(true);
    try {
      const data = new Uint8Array(await f.arrayBuffer());
      const reader = new GifReader();
      readerRef.current = reader;
      const g = await reader.open(data);
      if (job !== jobRef.current) return;
      setFile(f); setBytes(data); setInfo(g); setS(initial(g));
    } catch (e) {
      if (job === jobRef.current) setError(explain(e instanceof Error ? e.message : ''));
    } finally {
      if (job === jobRef.current) setOpening(false);
    }
  };

  // Show the chosen frame of the original.
  useEffect(() => {
    const reader = readerRef.current;
    if (!reader || !info) return;
    let live = true;
    reader.frame(shown).then(data => {
      const ctx = live ? canvasRef.current?.getContext('2d') : null;
      if (!ctx) return;
      const img = ctx.createImageData(info.width, info.height);
      img.data.set(data);
      ctx.putImageData(img, 0, 0);
    }).catch(() => { /* closed meanwhile */ });
    return () => { live = false; };
  }, [shown, info]);

  const crop = s?.crop ?? { x: 0, y: 0, w: info?.width ?? 1, h: info?.height ?? 1 };
  const width = s?.width ?? crop.w;
  const height = s ? (s.lock ? Math.max(1, Math.round((width * crop.h) / crop.w)) : s.height ?? crop.h) : 1;

  const { result, busy, error: runError } = useLivePreview(
    bytes && s ? async signal => {
      setProgress(0);
      const { crop: c, ...rest } = s;
      return runGifEdit(bytes, { ...rest, crop: c ?? undefined, width, height }, signal, done => { if (!signal.aborted) setProgress(done * 100); });
    } : null,
    [bytes, s],
    { delay: 350 },
  );
  const blob = useMemo(() => (result ? new Blob([result.bytes as BlobPart], { type: 'image/gif' }) : null), [result]);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) { setUrl(''); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const set = (patch: Partial<Settings>) => setS(old => (old ? { ...old, ...patch } : old));
  const setCrop = (c: Rect) => {
    if (!info) return;
    const w = clamp(Math.round(c.w), 1, info.width), h = clamp(Math.round(c.h), 1, info.height);
    // A new crop starts at its own size again.
    set({ crop: { w, h, x: clamp(Math.round(c.x), 0, info.width - w), y: clamp(Math.round(c.y), 0, info.height - h) }, width: null, height: null });
  };

  const grab = (corner: Corner | null) => (e: React.PointerEvent) => {
    if (!s?.crop) return;
    e.preventDefault(); e.stopPropagation();
    dragRef.current = { corner, x: e.clientX, y: e.clientY, start: s.crop };
    boxRef.current?.setPointerCapture(e.pointerId);
  };
  const drag = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d || !boxRef.current || !info) return;
    const k = info.width / boxRef.current.getBoundingClientRect().width;
    const dx = (e.clientX - d.x) * k, dy = (e.clientY - d.y) * k, r = d.start;
    if (!d.corner) { setCrop({ ...r, x: r.x + dx, y: r.y + dy }); return; }
    let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
    if (d.corner.includes('w')) x0 = clamp(x0 + dx, 0, x1 - 1); else x1 = clamp(x1 + dx, x0 + 1, info.width);
    if (d.corner.includes('n')) y0 = clamp(y0 + dy, 0, y1 - 1); else y1 = clamp(y1 + dy, y0 + 1, info.height);
    setCrop({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  };
  const drop = () => { dragRef.current = null; };

  const seconds = (cs: number) => (cs / 100).toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 });
  const change = result && file ? Math.round((1 - result.bytes.length / file.size) * 100) : 0;
  const outName = `${file?.name.replace(/\.gif$/i, '')}-edited.gif`;
  const preset = s && (Object.keys(PRESETS) as Preset[]).find(p => PRESETS[p].colors === s.colors && PRESETS[p].lossy === s.lossy && PRESETS[p].keepEvery === s.keepEvery);
  const checker = 'bg-[repeating-conic-gradient(#ccc_0_25%,#fff_0_50%)] bg-[length:16px_16px]';
  const legend = 'text-sm font-bold uppercase tracking-wide';
  const select = 'w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div className="space-y-4">
      {!s && <p className="text-sm text-muted-foreground">{t.intro}</p>}
      {!s && !opening && (
        <Dropzone onDrop={onDrop} accept="image/gif,.gif" multiple={false}>
          <div className="space-y-1">
            <p className="text-lg font-bold">{t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}
      {opening && <p className="animate-pulse text-sm text-muted-foreground">{t.opening}</p>}
      {error && <Alert variant="error">{error}</Alert>}

      {file && info && s && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-all text-sm font-bold">{file.name}</p>
            <div className="flex flex-wrap gap-1">
              <Button variant="ghost" onClick={() => setS(initial(info))}>{t.reset}</Button>
              <Button variant="ghost" onClick={reset}>{t.clear}</Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <section className="min-w-0 space-y-2">
              <h2 className={legend}>{t.original}</h2>
              <div ref={boxRef} data-testid="gif-stage" className={`relative mx-auto w-fit max-w-full select-none border-2 border-border ${checker} ${s.crop ? 'touch-none' : ''}`} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop}>
                <canvas ref={canvasRef} width={info.width} height={info.height} role="img" aria-label={`${t.original}, ${t.frame(shown + 1, info.delays.length)}`} className="block h-auto max-h-[60vh] w-auto max-w-full" />
                {s.crop && (
                  <>
                    <div className="pointer-events-none absolute inset-0 overflow-hidden">
                      <div className="absolute" style={{ left: pct(s.crop.x, info.width), top: pct(s.crop.y, info.height), width: pct(s.crop.w, info.width), height: pct(s.crop.h, info.height), boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)' }} />
                    </div>
                    <div data-testid="gif-crop" onPointerDown={grab(null)} className="absolute cursor-move border-2 border-dashed border-accent"
                      style={{ left: pct(s.crop.x, info.width), top: pct(s.crop.y, info.height), width: pct(s.crop.w, info.width), height: pct(s.crop.h, info.height) }}>
                      {CORNERS.map(c => (
                        <span key={c} data-corner={c} onPointerDown={grab(c)}
                          className={`absolute h-5 w-5 border-2 border-accent bg-background ${c.includes('n') ? '-top-2.5' : '-bottom-2.5'} ${c.includes('w') ? '-left-2.5' : '-right-2.5'} ${c === 'nw' || c === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`} />
                      ))}
                    </div>
                  </>
                )}
              </div>
              {info.delays.length > 1 && (
                <label className="block text-xs text-muted-foreground">
                  <span>{t.frame(shown + 1, info.delays.length)}</span>
                  <input type="range" min={0} max={info.delays.length - 1} value={shown} onChange={e => setShown(Number(e.target.value))} className="w-full accent-accent" />
                </label>
              )}
              <p data-testid="gif-before" className="text-xs text-muted-foreground">{t.before}: <strong>{formatBytes(file.size)}</strong> · {t.facts(info.width, info.height, info.delays.length, seconds(info.delays.reduce((a, b) => a + b, 0)))}</p>
            </section>

            <section className="min-w-0 space-y-2" aria-busy={busy}>
              <h2 className={legend}>{t.result}</h2>
              {url && <img src={url} alt={t.alt} data-testid="gif-result" className={`mx-auto block h-auto max-h-[60vh] w-auto max-w-full border-2 border-border ${checker} ${busy ? 'opacity-60' : ''}`} />}
              {busy && <ProgressBar percent={progress} label={t.working} />}
              {runError && <Alert variant="error">{explain(runError)}</Alert>}
              {result && !busy && (
                <>
                  <p data-testid="gif-after" className="text-xs text-muted-foreground">
                    {t.after}: <strong>{formatBytes(result.bytes.length)}</strong> ({change > 0 ? t.smaller(change) : change < 0 ? t.bigger(-change) : t.same}) · {t.facts(result.width, result.height, result.frames, seconds(result.duration))}
                  </p>
                  {change < 0 && <p className="text-xs text-muted-foreground">{t.biggerHint}</p>}
                </>
              )}
              {/* Not ResultActions: its copy and annotate buttons would give a still picture. */}
              <Button disabled={busy || !blob} onClick={() => { if (blob) void downloadService.download(blob, outName); }}>
                <Download className="h-4 w-4 shrink-0" /><span className="min-w-0 break-all">{t.download} {outName}</span>
              </Button>
            </section>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <fieldset className="min-w-0 space-y-3 border-2 border-border p-3">
              <legend className={`${legend} px-1`}>{t.compress}</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(PRESETS) as Preset[]).map(p => (
                  <button key={p} type="button" aria-pressed={preset === p} onClick={() => set(PRESETS[p])}
                    className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${preset === p ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{t.presets[p]}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs font-bold"><span>{t.colors}</span>
                  <select value={s.colors} onChange={e => set({ colors: Number(e.target.value) })} className={select}>
                    {[256, 128, 64, 32, 16, 8].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-bold"><span>{t.keep}</span>
                  <select value={s.keepEvery} onChange={e => set({ keepEvery: Number(e.target.value) })} className={select}>
                    {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n === 1 ? t.keepAll : t.keepNth(n)}</option>)}
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-xs font-bold"><span>{t.lossy}: {s.lossy}</span>
                <input type="range" min={0} max={100} step={5} value={s.lossy} onChange={e => set({ lossy: Number(e.target.value) })} className="w-full accent-accent" />
                <span className="block font-normal text-muted-foreground">{t.lossyHint}</span>
              </label>
            </fieldset>

            <fieldset className="min-w-0 space-y-3 border-2 border-border p-3">
              <legend className={`${legend} px-1`}>{t.time}</legend>
              <div className="grid grid-cols-2 gap-3">
                <NumberField label={t.from} value={s.start + 1} min={1} max={s.end + 1} onChange={v => set({ start: v - 1 })} />
                <NumberField label={t.to} value={s.end + 1} min={s.start + 1} max={info.delays.length} onChange={v => set({ end: v - 1 })} />
                <button type="button" className="border-2 border-border bg-muted px-2 py-1.5 text-xs font-bold" onClick={() => set({ start: shown, end: Math.max(shown, s.end) })}>{t.setFrom}</button>
                <button type="button" className="border-2 border-border bg-muted px-2 py-1.5 text-xs font-bold" onClick={() => set({ end: shown, start: Math.min(shown, s.start) })}>{t.setTo}</button>
                <label className="block space-y-1 text-xs font-bold"><span>{t.speed}</span>
                  <select value={s.speed} onChange={e => set({ speed: Number(e.target.value) })} className={select}>
                    {SPEEDS.map(v => <option key={v} value={v}>{v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')}×</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={s.reverse} onChange={e => set({ reverse: e.target.checked })} />{t.reverse}</label>
                <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={s.plays === 0} onChange={e => set({ plays: e.target.checked ? 0 : 1 })} />{t.plays}: {t.forever}</label>
                {s.plays > 0 && <NumberField label={t.playTimes} value={s.plays} min={1} max={1000} onChange={plays => set({ plays })} />}
              </div>
            </fieldset>

            <fieldset className="min-w-0 space-y-3 border-2 border-border p-3">
              <legend className={`${legend} px-1`}>{t.size}</legend>
              <div className="grid grid-cols-2 gap-3">
                <NumberField label={t.width} value={width} min={1} max={MAX_SIDE} onChange={v => set({ width: v })} />
                <NumberField label={t.height} value={height} min={1} max={MAX_SIDE} onChange={v => set(s.lock ? { width: clamp(Math.round((v * crop.w) / crop.h), 1, MAX_SIDE) } : { height: v })} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[100, 75, 50, 25].map(p => (
                  <button key={p} type="button" onClick={() => set({ width: Math.max(1, Math.round((crop.w * p) / 100)), height: Math.max(1, Math.round((crop.h * p) / 100)) })} className="border-2 border-border bg-muted px-2 py-1 text-xs font-bold">{p}%</button>
                ))}
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.lock} onChange={e => set({ lock: e.target.checked, width, height })} />{t.lock}</label>
              </div>
            </fieldset>

            <fieldset className="min-w-0 space-y-3 border-2 border-border p-3">
              <legend className={`${legend} px-1`}>{t.crop}</legend>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!s.crop} onChange={e => (e.target.checked
                  ? setCrop({ x: info.width * 0.1, y: info.height * 0.1, w: info.width * 0.8, h: info.height * 0.8 })
                  : set({ crop: null, width: null, height: null }))} />{t.cropOn}
              </label>
              {s.crop && (
                <>
                  <p className="text-xs text-muted-foreground">{t.cropHint}</p>
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField label={t.left} value={s.crop.x} min={0} max={info.width - s.crop.w} onChange={x => setCrop({ ...crop, x })} />
                    <NumberField label={t.top} value={s.crop.y} min={0} max={info.height - s.crop.h} onChange={y => setCrop({ ...crop, y })} />
                    <NumberField label={t.cropW} value={s.crop.w} min={1} max={info.width - s.crop.x} onChange={w => setCrop({ ...crop, w })} />
                    <NumberField label={t.cropH} value={s.crop.h} min={1} max={info.height - s.crop.y} onChange={h => setCrop({ ...crop, h })} />
                  </div>
                </>
              )}
            </fieldset>
          </div>
        </>
      )}
    </div>
  );
}
