// A video with a canvas on top that paints exactly what will be burned in.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clockText, ffmpegStill, parseClock, type DrawOverlay } from '@/tools/media/video-overlay.lib';
import { getMediaDuration } from '@/tools/media/encode.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, { play: string; pause: string; seek: string; preview: string; still: string; loading: string; failed: string }> = {
  en: { play: 'Play', pause: 'Pause', seek: 'Position in the video', preview: 'Preview', still: 'This browser can’t play this file type, so the preview is a still picture. The video can still be converted.', loading: 'Reading the video…', failed: 'This video can’t be read.' },
  id: { play: 'Putar', pause: 'Jeda', seek: 'Posisi dalam video', preview: 'Pratinjau', still: 'Browser ini tidak bisa memutar jenis file ini, jadi pratinjaunya berupa gambar diam. Videonya tetap bisa diproses.', loading: 'Membaca video…', failed: 'Video ini tidak bisa dibaca.' },
};

export interface PreviewInfo { w: number; h: number; duration: number }

export function OverlayPreview({ file, url, lang, draw, stillTime, onInfo, timeRef, onPointer, cursor }: {
  file: File; url: string; lang: Lang; draw: DrawOverlay;
  /** Moment painted when only a still picture is available. */
  stillTime: number;
  onInfo: (i: PreviewInfo) => void;
  /** Kept at the current playback time. */
  timeRef: RefObject<number> & { current: number | null };
  /** Pointer on the picture, in fractions of its width and height. */
  onPointer?: (kind: 'down' | 'move' | 'up', x: number, y: number) => void;
  cursor?: string;
}) {
  const t = TR[lang] ?? TR.en;
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState(0);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState('');
  const [mode, setMode] = useState<'video' | 'still' | 'failed'>('video');
  const drawRef = useRef(draw);
  drawRef.current = draw;

  const paint = useCallback((time: number) => {
    const c = canvasRef.current, ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.save();
    drawRef.current(ctx, c.width, c.height, time);
    ctx.restore();
  }, []);

  useEffect(() => { setSize(null); setDuration(0); setNow(0); setPlaying(false); setMode('video'); setStill(''); }, [url]);
  // Repaint when what is drawn changes.
  useEffect(() => { paint(mode === 'still' ? stillTime : (videoRef.current?.currentTime ?? 0)); }, [draw, size, mode, stillTime, paint]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v) { timeRef.current = v.currentTime; paint(v.currentTime); setNow(v.currentTime); }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing, paint, timeRef]);
  useEffect(() => () => { if (still) URL.revokeObjectURL(still); }, [still]);

  const unplayable = async () => {
    if (mode !== 'video') return;
    setMode('still');
    try {
      setStill(URL.createObjectURL(await ffmpegStill(file)));
    } catch { setMode('failed'); }
  };
  const ready = (w: number, h: number, d: number) => {
    const s = { w: Math.max(2, w - (w % 2)), h: Math.max(2, h - (h % 2)) };
    setSize(s); setDuration(d); onInfo({ ...s, duration: d });
  };
  const seen = () => {
    const v = videoRef.current;
    if (!v) return;
    timeRef.current = v.currentTime; setNow(v.currentTime); paint(v.currentTime);
  };
  const pointer = (kind: 'down' | 'move' | 'up') => (e: PointerEvent<HTMLCanvasElement>) => {
    if (!onPointer) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (kind === 'down') e.currentTarget.setPointerCapture(e.pointerId);
    onPointer(kind, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  // Enough pixels for a sharp preview without painting a full 4K canvas each frame.
  const scale = size ? Math.min(1, 1280 / Math.max(size.w, size.h)) : 1;

  if (mode === 'failed') return <p role="alert" className="text-sm">{t.failed}</p>;
  return (
    <div className="space-y-2">
      <div className="flex justify-center bg-black">
        <div className="relative inline-block overflow-hidden">
          {mode === 'video' ? (
            <video ref={videoRef} src={url} playsInline preload="auto" aria-label={t.preview} className="block max-h-[55vh] w-auto max-w-full"
              onLoadedMetadata={e => {
                const v = e.currentTarget;
                if (!v.videoWidth) { void unplayable(); return; }
                const fine = Number.isFinite(v.duration);
                ready(v.videoWidth, v.videoHeight, fine ? v.duration : 0);
                if (!fine) void getMediaDuration(file).then(d => { if (Number.isFinite(d)) setDuration(d); });
              }}
              onDurationChange={e => { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) setDuration(d); }}
              onError={() => void unplayable()} onSeeked={seen} onTimeUpdate={seen} onLoadedData={seen}
              onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
          ) : still ? (
            <img src={still} alt={t.preview} className="block max-h-[55vh] w-auto max-w-full" onLoad={e => ready(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight, 0)} />
          ) : <p className="p-6 text-sm text-white">{t.loading}</p>}
          {size && (
            <canvas ref={canvasRef} data-testid="overlay-canvas" width={Math.round(size.w * scale)} height={Math.round(size.h * scale)}
              onPointerDown={pointer('down')} onPointerMove={pointer('move')} onPointerUp={pointer('up')} onPointerCancel={pointer('up')}
              style={{ cursor }} className={`absolute inset-0 h-full w-full ${onPointer ? 'touch-none' : 'pointer-events-none'}`} />
          )}
        </div>
      </div>
      {mode === 'still' ? <p className="text-xs text-muted-foreground">{t.still}</p> : (
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="px-3" aria-label={playing ? t.pause : t.play}
            onClick={() => { const v = videoRef.current; if (v) { if (v.paused) void v.play().catch(() => {}); else v.pause(); } }}>
            {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <input type="range" min={0} max={duration || 0} step={0.01} value={Math.min(now, duration)} aria-label={t.seek}
            onChange={e => { const v = videoRef.current; if (v) v.currentTime = Number(e.target.value); setNow(Number(e.target.value)); }} className="min-w-0 flex-1 accent-accent" />
          <span data-testid="preview-time" className="shrink-0 text-xs tabular-nums">{clockText(Math.floor(now * 10) / 10)} / {clockText(Math.floor(duration * 10) / 10)}</span>
        </div>
      )}
    </div>
  );
}

/** A time typed as "1:02.5"; reports seconds when the field is left or Enter is pressed. */
export function TimeField({ label, value, onChange, placeholder, className = '' }: { label: string; value: number | null; onChange: (n: number | null) => void; placeholder?: string; className?: string }) {
  const shown = value === null ? '' : clockText(value);
  const [text, setText] = useState(shown);
  useEffect(() => { setText(shown); }, [shown]);
  const commit = () => {
    if (text === shown) return;
    if (!text.trim() && placeholder !== undefined) { onChange(null); return; }
    const n = parseClock(text);
    if (n === null) setText(shown); else { onChange(n); setText(clockText(n)); }
  };
  return (
    <input type="text" inputMode="text" autoComplete="off" aria-label={label} value={text} placeholder={placeholder}
      onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') commit(); }}
      className={`min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums ${className}`} />
  );
}
