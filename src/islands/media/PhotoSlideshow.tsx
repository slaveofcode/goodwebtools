import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Clapperboard, Download, GripVertical, Music, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { runWithFallback, type SlowReason } from '@/tools/media/run-media.lib';
import { runFFmpeg } from '@/tools/media/encode.lib';
import type { Engine } from '@/tools/media/engine.lib';
import { humanDuration } from '@/tools/media/media-info.lib';
import { slowReasonText, mediaErrorText } from '@/tools/media/media-messages.lib';
import {
  SIZE_PRESETS, composeJpegs, ffmpegSlideshowArgs, mbSlideshow, slideshowName, timeline, FPS,
  type FitMode, type SizePreset, type Transition,
} from '@/tools/media/slideshow.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; addMore: string; up: string; down: string; remove: string; drag: string; seconds: string;
  allSeconds: string; applyAll: string; transition: string; transitions: Record<Transition, string>; transitionSec: string;
  fit: string; fits: Record<FitMode, string>; size: string; sizes: Record<SizePreset['id'], string>;
  music: string; addMusic: string; removeMusic: string; musicHint: string; make: string; working: string; cancel: string;
  download: string; failed: string; needOne: string; total: string; fastMode: string; slowMode: string; clear: string; result: string;
  photo: (n: number) => string; notImage: (n: string) => string;
}> = {
  en: {
    intro: 'Turn photos into an MP4 video for Reels, TikTok, Stories or WhatsApp: put them in order, choose how long each one shows, add a crossfade and background music. Everything happens in your browser — your photos are not uploaded.',
    drop: 'Drop photos here (JPG, PNG, WebP…), or click to choose', addMore: 'Add more photos',
    up: 'Move up', down: 'Move down', remove: 'Remove', drag: 'Drag to reorder', seconds: 'Seconds',
    allSeconds: 'Seconds per photo', applyAll: 'Apply to all', transition: 'Transition',
    transitions: { none: 'None', crossfade: 'Crossfade' }, transitionSec: 'Crossfade seconds',
    fit: 'Fit', fits: { contain: 'Whole photo, blurred background', cover: 'Fill the frame (crop)' },
    size: 'Video size', sizes: { story: '1080×1920 Story / Reels / TikTok', square: '1080×1080 Square', landscape: '1920×1080 Landscape' },
    music: 'Background music', addMusic: 'Add music', removeMusic: 'Remove music', musicHint: 'Trimmed to the video’s length and faded out at the end.',
    make: 'Make video', working: 'Making the video…', cancel: 'Cancel', download: 'Download MP4', failed: 'Could not make the video.',
    needOne: 'Add at least one photo.', total: 'Video length', fastMode: 'Fast mode (hardware)', slowMode: 'Compatibility mode — slower in this browser',
    clear: 'Start over', result: 'Slideshow video', photo: n => `Photo ${n}`, notImage: n => `“${n}” is not a photo this browser can open.`,
  },
  id: {
    intro: 'Ubah foto menjadi video MP4 untuk Reels, TikTok, Story, atau WhatsApp: atur urutannya, pilih berapa lama tiap foto tampil, tambahkan crossfade dan musik latar. Semuanya terjadi di browser Anda — foto Anda tidak diunggah.',
    drop: 'Letakkan foto di sini (JPG, PNG, WebP…), atau klik untuk memilih', addMore: 'Tambah foto',
    up: 'Naikkan', down: 'Turunkan', remove: 'Hapus', drag: 'Seret untuk mengatur urutan', seconds: 'Detik',
    allSeconds: 'Detik per foto', applyAll: 'Terapkan ke semua', transition: 'Transisi',
    transitions: { none: 'Tanpa transisi', crossfade: 'Crossfade' }, transitionSec: 'Detik crossfade',
    fit: 'Penyesuaian', fits: { contain: 'Foto utuh, latar diburamkan', cover: 'Penuhi bingkai (dipotong)' },
    size: 'Ukuran video', sizes: { story: '1080×1920 Story / Reels / TikTok', square: '1080×1080 Persegi', landscape: '1920×1080 Lanskap' },
    music: 'Musik latar', addMusic: 'Tambah musik', removeMusic: 'Hapus musik', musicHint: 'Dipotong sesuai durasi video dan memudar di akhir.',
    make: 'Buat video', working: 'Membuat video…', cancel: 'Batal', download: 'Unduh MP4', failed: 'Video tidak bisa dibuat.',
    needOne: 'Tambahkan minimal satu foto.', total: 'Durasi video', fastMode: 'Mode cepat (perangkat keras)', slowMode: 'Mode kompatibilitas — lebih lambat di browser ini',
    clear: 'Mulai lagi', result: 'Video slideshow', photo: n => `Foto ${n}`, notImage: n => `“${n}” bukan foto yang bisa dibuka browser ini.`,
  },
};

interface Photo { id: number; file: File; url: string; seconds: number }
let nextId = 1;
const clampSec = (v: number) => Math.min(60, Math.max(0.5, Number.isFinite(v) ? v : 3));

export default function PhotoSlideshow({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [allSec, setAllSec] = useState(3);
  const [transition, setTransition] = useState<Transition>('crossfade');
  const [transitionSec, setTransitionSec] = useState(0.5);
  const [fit, setFit] = useState<FitMode>('contain');
  const [preset, setPreset] = useState<SizePreset>(SIZE_PRESETS[0]);
  const [music, setMusic] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [slowWhy, setSlowWhy] = useState<SlowReason | null>(null);
  const [result, setResult] = useState<{ blob: Blob; url: string; name: string } | null>(null);
  const [error, setError] = useState('');
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const musicRef = useRef<HTMLInputElement>(null);
  const photosRef = useRef<Photo[]>([]);
  photosRef.current = photos;

  useEffect(() => () => { abortRef.current?.abort(); photosRef.current.forEach(p => URL.revokeObjectURL(p.url)); }, []);
  useEffect(() => {
    setResult(prev => { if (prev) URL.revokeObjectURL(prev.url); return null; });
    setEngine(null);
  }, [photos, transition, transitionSec, fit, preset, music]);

  const add = (files: File[]) => {
    setError('');
    const ok = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name));
    const bad = files.find(f => !ok.includes(f));
    if (bad) setError(t.notImage(bad.name));
    setPhotos(p => [...p, ...ok.map(file => ({ id: nextId++, file, url: URL.createObjectURL(file), seconds: clampSec(allSec) }))]);
  };

  const moveTo = (from: number, to: number) => setPhotos(c => {
    if (to < 0 || to >= c.length || from === to) return c;
    const next = [...c];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    return next;
  });
  const removePhoto = (id: number) => setPhotos(c => {
    const p = c.find(x => x.id === id);
    if (p) URL.revokeObjectURL(p.url);
    return c.filter(x => x.id !== id);
  });

  const durations = photos.map(p => p.seconds);
  const total = timeline(durations, transition, transitionSec).total;

  const run = async () => {
    if (!photos.length) { setError(t.needOne); return; }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true); setPercent(0); setError(''); setEngine(null);
    const onProgress = (p: number) => setPercent(Math.min(100, Math.round(p * 100)));
    const slides = photos.map(p => ({ file: p.file, durationSec: p.seconds }));
    const opts = { width: preset.width, height: preset.height, fit, transition, transitionSec, music };
    try {
      const r = await runWithFallback(
        { kind: 'merge', inputExt: 'mp4', needVideo: 'avc', needAudio: music ? 'aac' : null },
        signal => mbSlideshow(slides, opts, onProgress, signal),
        async () => {
          const jpegs = await composeJpegs(slides, opts);
          const inputs: Record<string, Blob> = Object.fromEntries(jpegs.map((b, i) => [`img${i}.jpg`, b]));
          if (music) inputs.music = music;
          return runFFmpeg(inputs, ffmpegSlideshowArgs(durations, transition, transitionSec, { width: preset.width, height: preset.height, fps: FPS, music: !!music }), { name: 'out.mp4', mime: 'video/mp4' }, onProgress);
        },
        ctrl.signal,
        { inputBytes: photos.reduce((s, p) => s + p.file.size, music?.size ?? 0) },
      );
      setEngine(r.engine); setSlowWhy(r.slowReason);
      setResult({ blob: r.value, url: URL.createObjectURL(r.value), name: slideshowName(photos[0].file.name) });
    } catch (e) {
      const known = mediaErrorText(e, lang);
      if (known) { setError(known); return; }
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(t.failed);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const choice = <T extends string>(value: T, options: Record<T, string>, set: (v: T) => void) => (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(options) as T[]).map(k => (
        <Button key={k} variant={value === k ? 'primary' : 'secondary'} aria-pressed={value === k} onClick={() => set(k)}>{options[k]}</Button>
      ))}
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Dropzone onDrop={add} multiple accept="image/*">
        <p className="text-sm font-bold">{photos.length ? t.addMore : t.drop}</p>
      </Dropzone>

      {photos.length > 0 && (
        <>
          <ol data-testid="photo-list" className="space-y-2">
            {photos.map((p, i) => (
              <li
                key={p.id}
                draggable={!busy}
                onDragStart={() => setDragFrom(i)}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); if (dragFrom !== null) moveTo(dragFrom, i); setDragFrom(null); }}
                className={`flex items-center gap-2 border-2 px-2 py-2 text-sm ${dragFrom === i ? 'border-primary' : 'border-border'}`}
              >
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-label={t.drag} />
                <span className="font-black tabular-nums">{i + 1}.</span>
                <img src={p.url} alt={t.photo(i + 1)} className="h-12 w-12 shrink-0 border border-border object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-xs">{p.file.name}</span>
                  <label className="mt-1 flex items-center gap-1 text-xs">
                    <input
                      type="number" min={0.5} max={60} step={0.5} value={p.seconds}
                      aria-label={`${t.seconds}: ${p.file.name}`}
                      onChange={e => { const v = clampSec(Number(e.target.value)); setPhotos(c => c.map(x => (x.id === p.id ? { ...x, seconds: v } : x))); }}
                      className="w-14 border-2 border-border bg-background px-1 py-0.5"
                    />
                    <span aria-hidden="true">s</span>
                  </label>
                </span>
                <span className="flex shrink-0">
                  <Button variant="ghost" className="px-2" aria-label={`${t.up}: ${p.file.name}`} disabled={i === 0 || busy} onClick={() => moveTo(i, i - 1)}><ArrowUp className="h-4 w-4" /></Button>
                  <Button variant="ghost" className="px-2" aria-label={`${t.down}: ${p.file.name}`} disabled={i === photos.length - 1 || busy} onClick={() => moveTo(i, i + 1)}><ArrowDown className="h-4 w-4" /></Button>
                  <Button variant="ghost" className="px-2" aria-label={`${t.remove}: ${p.file.name}`} disabled={busy} onClick={() => removePhoto(p.id)}><X className="h-4 w-4" /></Button>
                </span>
              </li>
            ))}
          </ol>
          <p data-testid="video-length" className="text-sm"><span className="font-bold">{t.total}:</span> {humanDuration(total)}</p>
        </>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.allSeconds}</p>
          <div className="flex flex-wrap items-center gap-2">
            <input type="number" min={0.5} max={60} step={0.5} value={allSec} aria-label={t.allSeconds} onChange={e => setAllSec(Number(e.target.value))} className="w-20 border-2 border-border bg-background px-2 py-1 text-sm" />
            <Button variant="secondary" disabled={!photos.length} onClick={() => setPhotos(c => c.map(p => ({ ...p, seconds: clampSec(allSec) })))}>{t.applyAll}</Button>
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.transition}</p>
          {choice(transition, t.transitions, setTransition)}
          {transition === 'crossfade' && (
            <label className="flex items-center gap-2 text-sm">
              {t.transitionSec}
              <input type="number" min={0.1} max={5} step={0.1} value={transitionSec} onChange={e => setTransitionSec(Math.max(0.1, Number(e.target.value) || 0.5))} className="w-20 border-2 border-border bg-background px-2 py-1" />
            </label>
          )}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.fit}</p>
          {choice(fit, t.fits, setFit)}
        </div>
        <div className="space-y-1">
          <p className="text-xs font-bold">{t.size}</p>
          {choice(preset.id, t.sizes, id => setPreset(SIZE_PRESETS.find(p => p.id === id)!))}
        </div>
        <div className="space-y-1 md:col-span-2">
          <p className="text-xs font-bold">{t.music}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => musicRef.current?.click()}><Music className="h-4 w-4" />{t.addMusic}</Button>
            <input
              ref={musicRef}
              type="file"
              accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac"
              data-testid="music-input"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setMusic(f); }}
            />
            {music && (
              <>
                <span data-testid="music-name" className="min-w-0 truncate font-mono text-xs">{music.name}</span>
                <Button variant="ghost" className="px-2" aria-label={t.removeMusic} onClick={() => setMusic(null)}><X className="h-4 w-4" /></Button>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t.musicHint}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void run()} disabled={busy || !photos.length}><Clapperboard className="h-4 w-4" />{t.make}</Button>
        {busy && <Button variant="ghost" onClick={() => abortRef.current?.abort()}>{t.cancel}</Button>}
        {photos.length > 0 && !busy && <Button variant="ghost" onClick={() => { photos.forEach(p => URL.revokeObjectURL(p.url)); setPhotos([]); setMusic(null); setError(''); }}>{t.clear}</Button>}
      </div>
      {busy && <ProgressBar percent={percent} label={t.working} />}
      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <div className="space-y-2">
          {engine && <p data-testid="engine-line" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{engine === 'mediabunny' ? t.fastMode : t.slowMode}</p>}
          {engine === 'ffmpeg' && slowWhy && <p data-testid="slow-reason" className="text-xs text-muted-foreground">{lang === 'id' ? 'Alasan' : 'Reason'}: {slowReasonText(slowWhy, lang)}</p>}
          <video controls playsInline src={result.url} aria-label={t.result} className="mx-auto max-h-[60vh] w-auto max-w-full border-2 border-border" />
          <Button onClick={() => downloadService.download(result.blob, result.name)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </div>
  );
}
