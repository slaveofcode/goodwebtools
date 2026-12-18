// Video Frame Grabber, "Another tab or window": share a tab, window or screen,
// optionally crop to an area, then save the frame now or one every N seconds.
import { useEffect, useRef, useState } from 'react';
import { ImageDown, MonitorUp, Square, Play, Crop as CropIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import { canvasToBlob, frameFileName, MAX_FRAMES, type FrameFormat } from '@/tools/media/video-frames.lib';
import { sourceRect, createFrameZip, type CropRect } from '@/tools/media/video-frames-sources.lib';
import { clampCrop } from '@/tools/media/video-crop.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; share: string; stopShare: string; notSupported: string; failed: string; crop: string; cropHint: string; size: string;
  format: string; saveOne: string; every: string; seconds: string; start: string; stopSave: string; count: (n: number) => string;
  done: (n: number) => string; capped: string; tip: string;
}> = {
  en: {
    intro: 'Share another browser tab, a window or your screen, then save what it shows — the frame right now, or one every few seconds into a zip. Works with any video you can play, including on sites that don’t give out the video file.',
    share: 'Choose a tab or window', stopShare: 'Stop sharing', notSupported: 'This browser can’t share a tab or window. Use Chrome, Edge or Firefox on a computer.',
    failed: 'Could not save a frame from the shared tab or window.', crop: 'Crop to an area', cropHint: 'Drag the box to move it; drag its corner to resize.', size: 'Frame size',
    format: 'Format', saveOne: 'Save this frame', every: 'Every', seconds: 'seconds', start: 'Start', stopSave: 'Stop and save as zip',
    count: n => `${n} frame${n === 1 ? '' : 's'} so far…`, done: n => `Saved ${n} frame${n === 1 ? '' : 's'}.`,
    capped: `Stopped at ${MAX_FRAMES} frames.`,
    tip: 'Tip: in Chrome, pick “Chrome tab” for the sharpest picture. Frames keep coming while you watch the other tab.',
  },
  id: {
    intro: 'Bagikan tab browser lain, jendela, atau layar Anda, lalu simpan yang ditampilkannya — frame saat ini, atau satu frame setiap beberapa detik ke dalam zip. Berfungsi untuk video apa pun yang bisa Anda putar, termasuk di situs yang tidak menyediakan berkas videonya.',
    share: 'Pilih tab atau jendela', stopShare: 'Berhenti berbagi', notSupported: 'Browser ini tidak bisa membagikan tab atau jendela. Gunakan Chrome, Edge, atau Firefox di komputer.',
    failed: 'Frame dari tab atau jendela yang dibagikan tidak bisa disimpan.', crop: 'Potong ke satu area', cropHint: 'Geser kotak untuk memindahkannya; geser sudutnya untuk mengubah ukuran.', size: 'Ukuran frame',
    format: 'Format', saveOne: 'Simpan frame ini', every: 'Setiap', seconds: 'detik', start: 'Mulai', stopSave: 'Berhenti dan simpan sebagai zip',
    count: n => `${n} frame sejauh ini…`, done: n => `${n} frame tersimpan.`,
    capped: `Berhenti di ${MAX_FRAMES} frame.`,
    tip: 'Tips: di Chrome, pilih “Tab Chrome” untuk gambar paling tajam. Frame tetap diambil selama Anda menonton tab lainnya.',
  },
};

type Zip = Awaited<ReturnType<typeof createFrameZip>>;
interface ImageCaptureLike { grabFrame(): Promise<ImageBitmap> }
declare const ImageCapture: { new (track: MediaStreamTrack): ImageCaptureLike } | undefined;

/** A ticker that keeps its pace in a background tab (worker timers), with a plain timer as fallback. */
function startTicker(ms: number, onTick: () => void): () => void {
  try {
    const w = new Worker(new URL('../../tools/media/frame-ticker.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = () => onTick();
    w.postMessage({ start: ms });
    return () => { w.postMessage({ stop: true }); w.terminate(); };
  } catch {
    const id = setInterval(onTick, ms);
    return () => clearInterval(id);
  }
}

export default function VideoFramesScreen({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [scale, setScale] = useState(1);
  const [fmt, setFmt] = useState<FrameFormat>('png');
  const [every, setEvery] = useState(2);
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const drag = useRef<{ mode: 'move' | 'resize'; x: number; y: number; start: CropRect } | null>(null);
  const run = useRef<{ zip: Zip; stopTicker: () => void; queue: Promise<void>; inFlight: boolean; t0: number } | null>(null);
  const shareStart = useRef(0);
  // Latest values for the capture loop, which outlives renders.
  const live = useRef({ crop, fmt });
  live.current = { crop, fmt };

  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !stream) return;
    v.srcObject = stream;
    void v.play().catch(() => {});
  }, [stream]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !size) return;
    const update = () => setScale(v.clientWidth / size.w || 1);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(v);
    return () => ro.disconnect();
  }, [size, stream]);

  useEffect(() => () => { run.current?.stopTicker(); stream?.getTracks().forEach(tr => tr.stop()); }, [stream]);

  /** The picture now, cropped, as an image file. */
  const grab = async (): Promise<Blob> => {
    const v = videoRef.current;
    const track = stream?.getVideoTracks()[0];
    if (!v || !track) throw new Error('no-stream');
    let src: CanvasImageSource = v;
    let w = v.videoWidth, h = v.videoHeight;
    // ImageCapture reads the track directly, so it works while this page is in a
    // background tab (a hidden <video> may stop updating there).
    if (typeof ImageCapture !== 'undefined') {
      try {
        const bmp = await new ImageCapture(track).grabFrame();
        src = bmp; w = bmp.width; h = bmp.height;
      } catch { /* fall back to the <video> element */ }
    }
    if (!w || !h) throw new Error('no-frame');
    const r = sourceRect(live.current.crop, w, h);
    const canvas = document.createElement('canvas');
    canvas.width = r.width; canvas.height = r.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.drawImage(src, r.left, r.top, r.width, r.height, 0, 0, r.width, r.height);
    if ('close' in src && typeof src.close === 'function') src.close();
    return canvasToBlob(canvas, live.current.fmt);
  };

  const elapsed = (from: number) => (performance.now() - from) / 1000;

  const stopAndSave = async (capped = false) => {
    const r = run.current;
    if (!r) return;
    run.current = null;
    r.stopTicker();
    await r.queue;
    setRunning(false);
    if (r.zip.count) downloadService.download(r.zip.finish(), 'screen-frames.zip');
    setNote(t.done(r.zip.count) + (capped ? ` ${t.capped}` : ''));
  };

  const stopSharing = () => {
    void stopAndSave();
    stream?.getTracks().forEach(tr => tr.stop());
    setStream(null); setSize(null); setCrop(null);
  };

  const share = async () => {
    setError(''); setNote('');
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 30 },
        audio: false,
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
      } as DisplayMediaStreamOptions);
      const track = s.getVideoTracks()[0];
      track?.addEventListener('ended', () => {
        void stopAndSave();
        setStream(null); setSize(null); setCrop(null);
      });
      shareStart.current = performance.now();
      setStream(s);
    } catch (e) {
      // Cancelling the picker is not an error.
      if (!(e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'AbortError'))) setError(t.failed);
    }
  };

  const saveOne = async () => {
    setError(''); setNote('');
    try {
      downloadService.download(await grab(), frameFileName('screen', elapsed(shareStart.current), fmt));
    } catch {
      setError(t.failed);
    }
  };

  const start = async () => {
    setError(''); setNote(''); setCount(0);
    const zip = await createFrameZip();
    const t0 = performance.now();
    const r = { zip, stopTicker: () => {}, queue: Promise.resolve(), inFlight: false, t0 };
    run.current = r;
    setRunning(true);
    const tick = () => {
      if (run.current !== r || r.inFlight) return; // skip a tick rather than pile up
      r.inFlight = true;
      const at = elapsed(t0);
      r.queue = r.queue.then(async () => {
        try {
          await zip.add(frameFileName('screen', at, live.current.fmt), await grab());
          setCount(zip.count);
          if (zip.count >= MAX_FRAMES) void stopAndSave(true);
        } catch {
          setError(t.failed);
        } finally {
          r.inFlight = false;
        }
      });
    };
    r.stopTicker = startTicker(Math.max(100, Math.round((every || 0.1) * 1000)), tick);
    tick();
  };

  const toggleCrop = (on: boolean) => {
    if (!on || !size) { setCrop(null); return; }
    const w = Math.round(size.w * 0.6), h = Math.round(size.h * 0.6);
    setCrop(clampCrop({ left: (size.w - w) / 2, top: (size.h - h) / 2, width: w, height: h }, size.w, size.h));
  };

  const onPointerDown = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (!crop) return;
    e.preventDefault(); e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, x: e.clientX, y: e.clientY, start: crop };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !size) return;
    const dx = (e.clientX - d.x) / scale, dy = (e.clientY - d.y) / scale;
    setCrop(clampCrop(d.mode === 'move'
      ? { ...d.start, left: d.start.left + dx, top: d.start.top + dy }
      : { ...d.start, width: Math.min(d.start.width + dx, size.w - d.start.left), height: Math.min(d.start.height + dy, size.h - d.start.top) }, size.w, size.h));
  };
  const onPointerUp = () => { drag.current = null; };

  if (!supported) return <Alert variant="error">{t.notSupported}</Alert>;

  if (!stream) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t.intro}</p>
        <Button onClick={() => void share()}><MonitorUp className="h-4 w-4" />{t.share}</Button>
        <p className="text-xs text-muted-foreground">{t.tip}</p>
        {note && <p role="status" className="text-sm">{note}</p>}
        {error && <Alert variant="error">{error}</Alert>}
      </div>
    );
  }

  const outSize = size ? sourceRect(crop, size.w, size.h) : null;
  return (
    <div className="space-y-4">
      <div className="flex justify-center bg-black">
        <div className="relative inline-block overflow-hidden" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <video ref={videoRef} data-testid="screen-preview" muted playsInline autoPlay className="block max-h-[60vh] w-auto max-w-full"
            onLoadedMetadata={e => setSize({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })}
            onResize={e => {
              const v = e.currentTarget;
              if (!v.videoWidth) return;
              setSize({ w: v.videoWidth, h: v.videoHeight });
              setCrop(c => (c ? clampCrop(c, v.videoWidth, v.videoHeight) : c));
            }} />
          {crop && (
            <div data-testid="crop-box" role="presentation" onPointerDown={onPointerDown('move')}
              className="absolute cursor-move touch-none border-2 border-white"
              style={{ left: crop.left * scale, top: crop.top * scale, width: crop.width * scale, height: crop.height * scale, boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)' }}>
              <div onPointerDown={onPointerDown('resize')} data-testid="crop-handle"
                className="absolute -bottom-2 -right-2 h-5 w-5 cursor-nwse-resize touch-none border-2 border-black bg-white" />
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={!!crop} onChange={e => toggleCrop(e.target.checked)} disabled={!size} />
          <CropIcon className="h-4 w-4" />{t.crop}
        </label>
        {outSize && <span><span className="font-bold uppercase tracking-wide text-muted-foreground">{t.size}:</span> <span data-testid="frame-size" className="font-mono">{outSize.width} × {outSize.height}</span></span>}
        <label className="ml-auto flex items-center gap-2">
          <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.format}</span>
          <select value={fmt} onChange={e => setFmt(e.target.value as FrameFormat)} className="h-10 border-2 border-border bg-muted px-2 text-sm">
            <option value="png">PNG</option><option value="jpg">JPG</option><option value="webp">WebP</option>
          </select>
        </label>
      </div>
      {crop && <p className="text-xs text-muted-foreground">{t.cropHint}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void saveOne()} disabled={!size}><ImageDown className="h-4 w-4" />{t.saveOne}</Button>
        <span className="mx-2 text-sm text-muted-foreground">·</span>
        <label className="flex items-center gap-2 text-sm">
          {t.every}
          <input type="number" min={0.1} step={0.1} value={every} onChange={e => setEvery(Number(e.target.value))} disabled={running} aria-label={`${t.every} (${t.seconds})`}
            className="h-10 w-20 border-2 border-border bg-muted px-2 text-sm" />
          {t.seconds}
        </label>
        {running
          ? <Button variant="secondary" onClick={() => void stopAndSave()}><Square className="h-4 w-4" />{t.stopSave}</Button>
          : <Button variant="secondary" onClick={() => void start()} disabled={!size}><Play className="h-4 w-4" />{t.start}</Button>}
      </div>
      {running && <p data-testid="frame-count" className="text-sm">{t.count(count)}</p>}
      {note && <p role="status" className="text-sm">{note}</p>}
      {error && <Alert variant="error">{error}</Alert>}
      <Button variant="ghost" onClick={stopSharing}>{t.stopShare}</Button>
    </div>
  );
}
