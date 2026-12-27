import { useCallback, useEffect, useRef, useState } from 'react';
import { Baseline, ImagePlus, Stamp, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ffmpegOverlay, mbOverlay, type Ctx2D, type OverlayFont } from '@/tools/media/video-overlay.lib';
import { drawLayers, hitLayer, layerBox, layerRanges, loadLogo, moveTo, newImage, newText, type Layer, type TextLayer } from '@/tools/media/video-text.lib';
import { FIELD, JobButtons, MediaJobOutput, PickFileButton, VIDEO_ACCEPT, extOf, useMediaJob, useObjectUrl } from './media-job';
import { OverlayPreview, TimeField, type PreviewInfo } from './OverlayPreview';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; layers: string; addText: string; addLogo: string; hint: string; sample: string; text: string; remove: string; logo: string; badLogo: string;
  position: string; spots: string[]; size: string; opacity: string; from: string; to: string; end: string; font: string; fonts: Record<OverlayFont, string>;
  color: string; outline: string; outlineColor: string; box: string; run: string; working: string; failed: string; another: string; none: string; range: string;
}> = {
  en: {
    intro: 'Put a title, a watermark or your logo on a video. Drag it where you want it on the preview, choose how see-through it is and when it shows. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a video, or click to choose', layers: 'On the video', addText: 'Add text', addLogo: 'Add logo / image', hint: 'Drag the text or logo on the preview to move it.', sample: 'Your text', text: 'Text', remove: 'Remove this',
    logo: 'Logo', badLogo: 'This picture can’t be opened. Try a PNG, JPG, WebP or SVG.', position: 'Position',
    spots: ['Top left', 'Top centre', 'Top right', 'Middle left', 'Centre', 'Middle right', 'Bottom left', 'Bottom centre', 'Bottom right'],
    size: 'Size', opacity: 'Opacity', from: 'Show from', to: 'until', end: 'the end', font: 'Font', fonts: { sans: 'Plain (Arial)', serif: 'Serif (Georgia)', bold: 'Heavy (Impact)', mono: 'Typewriter' },
    color: 'Text colour', outline: 'Outline', outlineColor: 'Outline colour', box: 'Dark box behind the text', run: 'Save video', working: 'Adding to the video…', failed: 'Could not add this to the video.', another: 'Choose another video',
    none: 'Add a text or a logo to begin.', range: 'The end must come after the start.',
  },
  id: {
    intro: 'Pasang judul, watermark, atau logo Anda di video. Geser ke tempat yang diinginkan di pratinjau, atur seberapa transparan, dan kapan tampilnya. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan video, atau klik untuk memilih', layers: 'Di atas video', addText: 'Tambah teks', addLogo: 'Tambah logo / gambar', hint: 'Geser teks atau logo di pratinjau untuk memindahkannya.', sample: 'Teks Anda', text: 'Teks', remove: 'Hapus ini',
    logo: 'Logo', badLogo: 'Gambar ini tidak bisa dibuka. Coba PNG, JPG, WebP, atau SVG.', position: 'Posisi',
    spots: ['Kiri atas', 'Tengah atas', 'Kanan atas', 'Kiri tengah', 'Tengah', 'Kanan tengah', 'Kiri bawah', 'Tengah bawah', 'Kanan bawah'],
    size: 'Ukuran', opacity: 'Kepekatan', from: 'Tampil dari', to: 'sampai', end: 'akhir', font: 'Font', fonts: { sans: 'Polos (Arial)', serif: 'Serif (Georgia)', bold: 'Tebal (Impact)', mono: 'Mesin ketik' },
    color: 'Warna teks', outline: 'Garis tepi', outlineColor: 'Warna garis tepi', box: 'Kotak gelap di belakang teks', run: 'Simpan video', working: 'Menambahkan ke video…', failed: 'Tidak bisa ditambahkan ke video ini.', another: 'Pilih video lain',
    none: 'Tambahkan teks atau logo untuk memulai.', range: 'Waktu selesai harus setelah waktu mulai.',
  },
};

export default function VideoText({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [layers, setLayers] = useState<Layer[]>(() => [newText(t.sample)]);
  const [picked, setPicked] = useState<string | null>(null);
  const [info, setInfo] = useState<PreviewInfo | null>(null);
  const [badLogo, setBadLogo] = useState(false);
  const url = useObjectUrl(file);
  const timeRef = useRef<number | null>(0);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const measure = useRef<CanvasRenderingContext2D | null>(null);
  const job = useMediaJob(lang, t.failed);
  const { clear } = job;
  const current = layers.find(l => l.id === picked) ?? layers[0] ?? null;

  useEffect(() => { clear(); }, [file, layers, clear]);
  const usable = layers.filter(l => (l.kind === 'image' || l.text.trim()) && (l.end === null || l.end > l.start));
  const patch = (id: string, p: Partial<Layer>) => setLayers(ls => ls.map(l => (l.id === id ? ({ ...l, ...p } as Layer) : l)));
  const add = (l: Layer) => { setLayers(ls => [...ls, l]); setPicked(l.id); };

  const currentId = current?.id;
  const draw = useCallback((ctx: Ctx2D, w: number, h: number, time: number) => {
    drawLayers(ctx, layers, w, h, time);
    const c = layers.find(l => l.id === currentId);
    if (!c || time < c.start || time >= (c.end ?? Infinity) || (c.kind === 'text' && !c.text.trim())) return;
    // Selection frame, for the preview only.
    const b = layerBox(ctx, c, w, h);
    ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#7c3aed';
    ctx.strokeRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6);
    ctx.setLineDash([]);
  }, [layers, currentId]);

  const onPointer = (kind: 'down' | 'move' | 'up', fx: number, fy: number) => {
    if (!info) return;
    const ctx = (measure.current ??= document.createElement('canvas').getContext('2d'));
    if (!ctx) return;
    const x = fx * info.w, y = fy * info.h;
    if (kind === 'down') {
      const hit = hitLayer(ctx, layers, x, y, info.w, info.h, timeRef.current ?? 0);
      if (!hit) return;
      const b = layerBox(ctx, hit, info.w, info.h);
      setPicked(hit.id);
      drag.current = { id: hit.id, dx: x - b.x, dy: y - b.y };
    } else if (kind === 'move' && drag.current) {
      const d = drag.current, l = layers.find(q => q.id === d.id);
      if (l) patch(l.id, moveTo(ctx, l, x - d.dx, y - d.dy, info.w, info.h));
    } else if (kind === 'up') drag.current = null;
  };

  const run = () => {
    if (!file || !info) return;
    const paint = (ctx: Ctx2D, w: number, h: number, time: number) => drawLayers(ctx, usable, w, h, time);
    void job.run({
      job: { kind: 'overlay', inputExt: extOf(file), needVideo: 'avc', needAudio: 'copy' }, file, name: `${file.name.replace(/\.[^.]+$/, '') || 'video'}-text.mp4`,
      fast: (p, s) => mbOverlay(file, paint, p, s),
      slow: p => ffmpegOverlay(file, info, layerRanges(usable), paint, p),
    });
  };

  const label = 'text-xs font-bold uppercase tracking-wide text-muted-foreground';
  const nameOf = (l: Layer) => (l.kind === 'image' ? l.name || t.logo : l.text.trim() || t.text);
  const look = (p: Partial<TextLayer>) => current && patch(current.id, p);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {!file ? (
        <Dropzone onDrop={f => { if (f[0]) { setFile(f[0]); setInfo(null); } }} multiple={false} accept={VIDEO_ACCEPT}><p className="text-sm font-bold">{t.drop}</p></Dropzone>
      ) : url && (
        <div className="space-y-1">
          <OverlayPreview file={file} url={url} lang={lang} draw={draw} stillTime={current?.start ?? 0} onInfo={setInfo} timeRef={timeRef} onPointer={onPointer} cursor="move" />
          <p className="text-xs text-muted-foreground">{t.hint}</p>
        </div>
      )}

      <section className="space-y-3">
        <h2 className={label}>{t.layers}</h2>
        <div className="flex flex-wrap gap-2" data-testid="layers">
          {layers.map(l => (
            <button key={l.id} type="button" aria-pressed={current?.id === l.id} onClick={() => setPicked(l.id)}
              className={`max-w-[12rem] truncate border-2 px-3 py-1 text-sm font-semibold ${current?.id === l.id ? 'border-accent bg-accent text-accent-foreground' : 'border-border bg-muted'}`}>{nameOf(l)}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => add(newText(t.sample))}><Baseline className="h-4 w-4" />{t.addText}</Button>
          <PickFileButton icon={<ImagePlus className="h-4 w-4" />} label={t.addLogo} accept="image/*,.svg"
            onFile={async f => { try { const img = await loadLogo(f); setBadLogo(false); add(newImage(img, f.name)); } catch { setBadLogo(true); } }} />
        </div>
        {badLogo && <Alert variant="error">{t.badLogo}</Alert>}
        {!current ? <p className="text-sm text-muted-foreground">{t.none}</p> : (
          <div className="space-y-3 border-2 border-border p-3 text-sm">
            {current.kind === 'text' && (
              <label className="block space-y-1"><span className="font-semibold">{t.text}</span>
                <textarea rows={2} aria-label={t.text} value={current.text} onChange={e => look({ text: e.target.value })} className={FIELD} /></label>
            )}
            <div className="flex flex-wrap items-start gap-4">
              <div role="group" aria-label={t.position} className="space-y-1">
                <span className="block font-semibold">{t.position}</span>
                <span className="grid w-28 grid-cols-3 gap-1">
                  {t.spots.map((s, i) => {
                    const x = (i % 3) / 2, y = Math.floor(i / 3) / 2, on = current.x === x && current.y === y;
                    return <button key={s} type="button" aria-label={s} title={s} aria-pressed={on} onClick={() => patch(current.id, { x, y })} className={`h-8 border-2 border-border ${on ? 'bg-accent' : 'bg-muted'}`} />;
                  })}
                </span>
              </div>
              <div className="min-w-[10rem] flex-1 space-y-2">
                <label className="block"><span className="font-semibold">{t.size}: {current.size}%</span>
                  <input type="range" min={current.kind === 'text' ? 2 : 3} max={current.kind === 'text' ? 30 : 100} step={0.5} value={current.size} onChange={e => patch(current.id, { size: Number(e.target.value) })} className="w-full accent-accent" /></label>
                <label className="block"><span className="font-semibold">{t.opacity}: {current.opacity}%</span>
                  <input type="range" min={5} max={100} step={5} value={current.opacity} onChange={e => patch(current.id, { opacity: Number(e.target.value) })} className="w-full accent-accent" /></label>
              </div>
            </div>
            {current.kind === 'text' && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label className="flex items-center gap-2">{t.font}
                  <select value={current.font} onChange={e => look({ font: e.target.value as OverlayFont })} className="border-2 border-border bg-muted p-2">
                    {(Object.keys(t.fonts) as OverlayFont[]).map(f => <option key={f} value={f}>{t.fonts[f]}</option>)}
                  </select></label>
                <label className="flex items-center gap-2"><input type="color" value={current.color} onChange={e => look({ color: e.target.value })} className="h-8 w-10 border-2 border-border" />{t.color}</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={current.outlineOn} onChange={e => look({ outlineOn: e.target.checked })} />{t.outline}</label>
                {current.outlineOn && <label className="flex items-center gap-2"><input type="color" value={current.outline} onChange={e => look({ outline: e.target.value })} className="h-8 w-10 border-2 border-border" />{t.outlineColor}</label>}
                <label className="flex items-center gap-2"><input type="checkbox" checked={current.box} onChange={e => look({ box: e.target.checked })} />{t.box}</label>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{t.from}</span>
              <TimeField label={t.from} value={current.start} onChange={n => n !== null && patch(current.id, { start: n })} className="w-20" />
              <span>{t.to}</span>
              <TimeField label={t.to} value={current.end} placeholder={t.end} onChange={n => patch(current.id, { end: n })} className="w-24" />
            </div>
            {current.end !== null && current.end <= current.start && <p role="alert" className="text-red-700 dark:text-red-400">{t.range}</p>}
            <Button variant="ghost" className="px-2" onClick={() => { setLayers(ls => ls.filter(l => l.id !== current.id)); setPicked(null); }}><X className="h-4 w-4" />{t.remove}</Button>
          </div>
        )}
      </section>

      <JobButtons job={job} lang={lang} onRun={run} disabled={!file || !info || !usable.length} icon={<Stamp className="h-4 w-4" />} label={t.run}>
        {file && !job.busy && <Button variant="ghost" onClick={() => { setFile(null); setInfo(null); }}>{t.another}</Button>}
      </JobButtons>
      <MediaJobOutput job={job} lang={lang} working={t.working} kind="video" />
    </div>
  );
}
