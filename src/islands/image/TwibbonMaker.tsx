import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FlipHorizontal, RotateCcw, Share2, ImagePlus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dropzone } from '@/components/ui/Dropzone';
import { usePasteImage } from '@/hooks/usePasteImage';
import { downloadService } from '@/services/download';
import {
  DEFAULT_STATE, SAMPLE_FRAMES, sampleFrameSvg, svgDataUrl, outputSize, drawTwibbon, dragBy, pinch, wheelZoom,
  clampZoom, normalizeAngle, transparentRatio, captionFor, type TwibbonState, type SizeMode, type Size,
} from '@/tools/image/twibbon.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, Record<string, string>> = {
  en: {
    intro: 'Put your photo behind a twibbon frame: load a frame (a PNG with a transparent area) or try a sample, add your photo, then drag, zoom, rotate or flip it until it fits. Download PNG or JPG, or share it straight from your phone. Everything happens in your browser; nothing is uploaded.',
    frame: 'Frame', samples: 'Sample frames', ownFrame: 'Load your frame (PNG)', frameText: 'Text on the sample frame', photo: 'Your photo',
    drop: 'Drop your photo or click to choose', dropSub: 'JPG, PNG, WebP · or paste an image', changePhoto: 'Change photo',
    zoom: 'Zoom', rotate: 'Rotate', flip: 'Flip', reset: 'Reset', size: 'Output size', square: '1080 × 1080', frameSize: 'Frame size',
    format: 'Format', download: 'Download', share: 'Share', preview: 'Twibbon preview — drag to move, pinch or scroll to zoom',
    hint: 'Drag the photo to move it. Pinch with two fingers (or scroll) to zoom; twist two fingers to rotate. Arrow keys move, + and − zoom.',
    noAlpha: 'This frame has no transparent area, so it will hide your photo. Use a PNG with a see-through part.',
    badFrame: 'That file could not be read as an image.', noPhoto: 'Add your photo first.',
    caption: 'Caption for your post', event: 'Event or campaign name', eventPh: 'e.g. Hari Guru 2027', defaultText: 'I’m in!',
  },
  id: {
    intro: 'Pasang foto Anda di balik bingkai twibbon: muat bingkai (PNG dengan bagian transparan) atau coba contoh, tambahkan foto, lalu geser, perbesar, putar, atau balik sampai pas. Unduh PNG atau JPG, atau bagikan langsung dari HP. Semuanya berlangsung di browser Anda; tidak ada yang diunggah.',
    frame: 'Bingkai', samples: 'Contoh bingkai', ownFrame: 'Muat bingkai Anda (PNG)', frameText: 'Tulisan di contoh bingkai', photo: 'Foto Anda',
    drop: 'Letakkan foto atau klik untuk memilih', dropSub: 'JPG, PNG, WebP · atau tempel gambar', changePhoto: 'Ganti foto',
    zoom: 'Perbesar', rotate: 'Putar', flip: 'Balik', reset: 'Atur ulang', size: 'Ukuran hasil', square: '1080 × 1080', frameSize: 'Ukuran bingkai',
    format: 'Format', download: 'Unduh', share: 'Bagikan', preview: 'Pratinjau twibbon — geser untuk memindah, cubit atau gulir untuk memperbesar',
    hint: 'Geser foto untuk memindahkannya. Cubit dengan dua jari (atau gulir) untuk memperbesar; putar dua jari untuk memutar. Tombol panah menggeser, + dan − memperbesar.',
    noAlpha: 'Bingkai ini tidak punya bagian transparan, jadi foto Anda akan tertutup. Pakai PNG yang ada bagian tembus pandangnya.',
    badFrame: 'Berkas itu tidak bisa dibaca sebagai gambar.', noPhoto: 'Tambahkan foto Anda dulu.',
    caption: 'Caption untuk unggahan', event: 'Nama acara atau kampanye', eventPh: 'mis. Hari Guru 2027', defaultText: 'Saya Ikut Serta!',
  },
};

type FrameChoice = { kind: 'sample'; id: string } | { kind: 'custom'; url: string; name: string };

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
const sizeOf = (i: HTMLImageElement): Size => ({ w: i.naturalWidth || i.width, h: i.naturalHeight || i.height });

export default function TwibbonMaker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [choice, setChoice] = useState<FrameChoice>({ kind: 'sample', id: SAMPLE_FRAMES[0].id });
  const [frameText, setFrameText] = useState(t.defaultText);
  const [frameImg, setFrameImg] = useState<HTMLImageElement | null>(null);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [state, setState] = useState<TwibbonState>(DEFAULT_STATE);
  const [sizeMode, setSizeMode] = useState<SizeMode>('square');
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [warn, setWarn] = useState('');
  const [error, setError] = useState('');
  const [event, setEvent] = useState('');
  const [caption, setCaption] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const frameSrc = useMemo(() => (choice.kind === 'sample' ? svgDataUrl(sampleFrameSvg(choice.id, frameText)) : choice.url), [choice, frameText]);

  useEffect(() => {
    let live = true;
    loadImage(frameSrc).then(img => {
      if (!live) return;
      setFrameImg(img);
      if (choice.kind === 'custom') {
        // Warn when a custom frame has nothing to see through.
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const ctx = c.getContext('2d');
        if (ctx) { ctx.drawImage(img, 0, 0, 64, 64); setWarn(transparentRatio(ctx.getImageData(0, 0, 64, 64).data) < 0.02 ? t.noAlpha : ''); }
      } else setWarn('');
    }, () => { if (live) setError(t.badFrame); });
    return () => { live = false; };
  }, [frameSrc, choice.kind, t]);

  useEffect(() => () => { if (choice.kind === 'custom') URL.revokeObjectURL(choice.url); }, [choice]);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'canShare' in navigator) {
      try { setCanShare(navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] })); } catch { setCanShare(false); }
    }
  }, []);

  const out = outputSize(sizeMode, frameImg && choice.kind === 'custom' ? sizeOf(frameImg) : null);

  // Draw at full output resolution; CSS scales it down on screen.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    if (c.width !== out.w) c.width = out.w;
    if (c.height !== out.h) c.height = out.h;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawTwibbon(ctx, { photo, photoSize: photo ? sizeOf(photo) : null, frame: frameImg, out, state }, frameImg ? sizeOf(frameImg) : null);
  }, [photo, frameImg, state, out.w, out.h]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPhoto = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    try { setPhoto(await loadImage(url)); setState(DEFAULT_STATE); setError(''); } catch { setError(t.badFrame); } finally { URL.revokeObjectURL(url); }
  };
  usePasteImage(f => { void loadPhoto(f); });

  const onFrameFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setError('');
    setChoice({ kind: 'custom', url: URL.createObjectURL(f), name: f.name });
    setSizeMode('frame');
  };

  // ---- Gestures ----
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const base = useRef<{ state: TwibbonState; pts: { x: number; y: number }[] } | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const rebase = () => { base.current = { state: stateRef.current, pts: [...pointers.current.values()].map(p => ({ ...p })) }; };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    rebase();
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointers.current.has(e.pointerId) || !base.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const b = base.current;
    const shown = e.currentTarget.getBoundingClientRect().width;
    if (pts.length === 1 && b.pts.length === 1) {
      setState(dragBy(b.state, pts[0].x - b.pts[0].x, pts[0].y - b.pts[0].y, shown, out.w));
    } else if (pts.length >= 2 && b.pts.length >= 2) {
      const mid = (p: { x: number; y: number }[]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
      const m0 = mid(b.pts), m1 = mid(pts);
      const pinched = pinch(b.state, { a: b.pts[0], b: b.pts[1] }, { a: pts[0], b: pts[1] });
      setState(dragBy(pinched, m1.x - m0.x, m1.y - m0.y, shown, out.w));
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    rebase();
  };

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  const wheelRef = useCallback((c: HTMLCanvasElement | null) => {
    canvasRef.current = c;
    if (!c) return;
    c.onwheel = (e: WheelEvent) => { e.preventDefault(); setState(s => ({ ...s, zoom: wheelZoom(s.zoom, e.deltaY) })); };
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 40 : 10;
    const map: Record<string, (s: TwibbonState) => TwibbonState> = {
      ArrowLeft: s => ({ ...s, x: s.x - step }), ArrowRight: s => ({ ...s, x: s.x + step }),
      ArrowUp: s => ({ ...s, y: s.y - step }), ArrowDown: s => ({ ...s, y: s.y + step }),
      '+': s => ({ ...s, zoom: clampZoom(s.zoom * 1.05) }), '=': s => ({ ...s, zoom: clampZoom(s.zoom * 1.05) }),
      '-': s => ({ ...s, zoom: clampZoom(s.zoom / 1.05) }),
    };
    const fn = map[e.key];
    if (fn) { e.preventDefault(); setState(fn); }
  };

  // ---- Output ----
  const toBlob = () => new Promise<Blob | null>(res => {
    const c = canvasRef.current;
    if (!c) return res(null);
    c.toBlob(res, format === 'jpg' ? 'image/jpeg' : 'image/png', 0.92);
  });
  const fileName = `twibbon.${format}`;
  const download = async () => {
    if (!photo) { setError(t.noPhoto); return; }
    const b = await toBlob();
    if (b) await downloadService.download(b, fileName);
  };
  const captionText = caption ?? captionFor(lang === 'id' ? 'id' : 'en', event);
  const share = async () => {
    if (!photo) { setError(t.noPhoto); return; }
    const b = await toBlob();
    if (!b) return;
    try { await navigator.share({ files: [new File([b], fileName, { type: b.type })], text: captionText }); } catch { /* cancelled */ }
  };

  const input = 'w-full border-2 border-border bg-muted p-2 text-sm';

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          {/* The photo input comes first: a file dropped on the homepage goes to the first file input. */}
          <fieldset className="space-y-2 border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.photo}</legend>
            <Dropzone onDrop={files => { const f = files.find(x => x.type.startsWith('image/')); if (f) void loadPhoto(f); }} accept="image/*" multiple={false}>
              <div className="text-sm font-semibold">{photo ? t.changePhoto : t.drop}</div>
              <div className="text-xs text-muted-foreground">{t.dropSub}</div>
            </Dropzone>
          </fieldset>

          <fieldset className="space-y-2 border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.frame}</legend>
            <div className="text-xs font-semibold">{t.samples}</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t.samples}>
              {SAMPLE_FRAMES.map(f => {
                const active = choice.kind === 'sample' && choice.id === f.id;
                return (
                  <button key={f.id} type="button" aria-pressed={active} onClick={() => { setChoice({ kind: 'sample', id: f.id }); setSizeMode('square'); }}
                    className={`flex flex-col items-center gap-1 border-2 p-1 text-xs ${active ? 'border-accent' : 'border-border'}`}>
                    <img src={svgDataUrl(sampleFrameSvg(f.id, ''))} alt="" className="gwt-checkerboard h-16 w-16" />
                    {f.name[lang] ?? f.name.en}
                  </button>
                );
              })}
            </div>
            {choice.kind === 'sample' && (
              <label className="block space-y-1 text-xs"><span className="font-semibold">{t.frameText}</span>
                <input value={frameText} maxLength={40} onChange={e => setFrameText(e.target.value)} className={input} /></label>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 border-2 border-border bg-muted px-3 py-2 text-xs font-bold uppercase tracking-wide shadow-brutal">
              <ImagePlus className="h-4 w-4" />{t.ownFrame}
              <input type="file" accept="image/png,image/webp,image/*" className="sr-only" onChange={onFrameFile} data-testid="frame-input" />
            </label>
            {choice.kind === 'custom' && <div className="truncate text-xs text-muted-foreground">{choice.name}</div>}
            {warn && <p className="text-xs font-semibold text-amber-700 dark:text-amber-400" data-testid="frame-warning">{warn}</p>}
          </fieldset>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs"><span className="w-20 font-semibold">{t.zoom}</span>
              <input type="range" min={0.2} max={5} step={0.01} value={state.zoom} onChange={e => setState(s => ({ ...s, zoom: clampZoom(Number(e.target.value)) }))} className="flex-1 accent-accent" />
              <span className="w-12 text-right tabular-nums">{Math.round(state.zoom * 100)}%</span>
            </label>
            <label className="flex items-center gap-2 text-xs"><span className="w-20 font-semibold">{t.rotate}</span>
              <input type="range" min={-180} max={180} step={1} value={state.rotation} onChange={e => setState(s => ({ ...s, rotation: normalizeAngle(Number(e.target.value)) }))} className="flex-1 accent-accent" />
              <span className="w-12 text-right tabular-nums">{Math.round(state.rotation)}°</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="text-xs" aria-pressed={state.flip} onClick={() => setState(s => ({ ...s, flip: !s.flip }))}><FlipHorizontal className="h-4 w-4" />{t.flip}</Button>
              <Button variant="ghost" className="text-xs" onClick={() => setState(DEFAULT_STATE)}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <canvas ref={wheelRef} tabIndex={0} role="img" aria-label={t.preview} data-testid="twibbon-canvas"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKey}
            className="gwt-checkerboard mx-auto block h-auto w-full max-w-[540px] cursor-grab touch-none border-2 border-border active:cursor-grabbing" />
          <p className="text-xs text-muted-foreground">{t.hint}</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1 text-xs"><span className="block font-semibold">{t.size}</span>
              <select value={sizeMode} onChange={e => setSizeMode(e.target.value as SizeMode)} className="border-2 border-border bg-muted p-1.5 text-sm">
                <option value="square">{t.square}</option>
                <option value="frame" disabled={choice.kind !== 'custom'}>{t.frameSize}{choice.kind === 'custom' && frameImg ? ` (${out.w} × ${out.h})` : ''}</option>
              </select>
            </label>
            <label className="space-y-1 text-xs"><span className="block font-semibold">{t.format}</span>
              <select value={format} onChange={e => setFormat(e.target.value as 'png' | 'jpg')} className="border-2 border-border bg-muted p-1.5 text-sm">
                <option value="png">PNG</option><option value="jpg">JPG</option>
              </select>
            </label>
          </div>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={download}><Download className="h-4 w-4" />{t.download} {format.toUpperCase()}</Button>
            {canShare && <Button variant="secondary" onClick={share}><Share2 className="h-4 w-4" />{t.share}</Button>}
          </div>

          <fieldset className="space-y-2 border-2 border-border p-3">
            <legend className="px-1 text-xs font-bold uppercase tracking-wide">{t.caption}</legend>
            <label className="block space-y-1 text-xs"><span className="font-semibold">{t.event}</span>
              <input value={event} placeholder={t.eventPh} onChange={e => { setEvent(e.target.value); setCaption(null); }} className={input} /></label>
            <textarea value={captionText} rows={5} aria-label={t.caption} onChange={e => setCaption(e.target.value)} className={input} />
            <CopyButton value={captionText} />
          </fieldset>
        </div>
      </div>
    </div>
  );
}
