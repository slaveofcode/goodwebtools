import { useEffect, useRef, useState } from 'react';
import { Crop, Download } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { downloadService } from '@/services/download';
import { runWithFallback, type SlowReason } from '@/tools/media/run-media.lib';
import { runFFmpeg } from '@/tools/media/encode.lib';
import { ASPECTS, defaultCrop, clampCrop, ffmpegCropArgs, mbCrop, type AspectId, type CropRect } from '@/tools/media/video-crop.lib';
import { slowReasonText, mediaErrorText } from '@/tools/media/media-messages.lib';
import type { Engine } from '@/tools/media/engine.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; aspect: string; free: string; hint: string; crop: string; working: string; cancel: string; download: string;
  failed: string; another: string; size: string; fastMode: string; slowMode: string;
}> = {
  en: {
    intro: 'Crop a video to any area — or to 9:16 for TikTok, Reels and Shorts, 1:1 or 4:5 for feeds. Drag the box to choose what stays. Everything happens in your browser; nothing is uploaded.',
    drop: 'Drop a video, or click to choose', aspect: 'Shape', free: 'Free', hint: 'Drag the box to move it; drag its corner to resize.',
    crop: 'Crop video', working: 'Cropping…', cancel: 'Cancel', download: 'Download', failed: 'Could not crop this video.', another: 'Choose another video',
    size: 'Result size', fastMode: 'Fast mode (hardware)', slowMode: 'Compatibility mode — slower in this browser',
  },
  id: {
    intro: 'Potong video ke area mana pun — atau ke 9:16 untuk TikTok, Reels, dan Shorts, 1:1 atau 4:5 untuk feed. Geser kotaknya untuk memilih bagian yang disimpan. Semuanya terjadi di browser Anda; tidak ada yang diunggah.',
    drop: 'Letakkan video, atau klik untuk memilih', aspect: 'Bentuk', free: 'Bebas', hint: 'Geser kotak untuk memindahkannya; geser sudutnya untuk mengubah ukuran.',
    crop: 'Potong video', working: 'Memotong…', cancel: 'Batal', download: 'Unduh', failed: 'Video ini tidak bisa dipotong.', another: 'Pilih video lain',
    size: 'Ukuran hasil', fastMode: 'Mode cepat (perangkat keras)', slowMode: 'Mode kompatibilitas — lebih lambat di browser ini',
  },
};

const baseName = (name: string) => name.replace(/\.[^.]+$/, '') || 'video';

export default function VideoCrop({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState('');
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [aspect, setAspect] = useState<AspectId>('9:16');
  const [rect, setRect] = useState<CropRect | null>(null);
  const [scale, setScale] = useState(1);
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [slowWhy, setSlowWhy] = useState<SlowReason | null>(null);
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null);
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const drag = useRef<{ mode: 'move' | 'resize'; x: number; y: number; start: CropRect } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => { setResult(null); setEngine(null); }, [rect]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !size) return;
    const update = () => setScale(v.clientWidth / size.w || 1);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(v);
    return () => ro.disconnect();
  }, [size, url]);

  const onDrop = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f); setUrl(URL.createObjectURL(f)); setSize(null); setRect(null); setResult(null); setError('');
  };

  const pickAspect = (a: AspectId) => { setAspect(a); if (size) setRect(defaultCrop(a, size.w, size.h)); };
  const ratio = ASPECTS.find(a => a.id === aspect)?.ratio ?? null;

  const onPointerDown = (mode: 'move' | 'resize') => (e: React.PointerEvent) => {
    if (!rect) return;
    e.preventDefault(); e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, x: e.clientX, y: e.clientY, start: rect };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !size) return;
    const dx = (e.clientX - d.x) / scale, dy = (e.clientY - d.y) / scale;
    if (d.mode === 'move') {
      setRect(clampCrop({ ...d.start, left: d.start.left + dx, top: d.start.top + dy }, size.w, size.h));
    } else {
      let width = d.start.width + dx, height = d.start.height + dy;
      if (ratio) {
        width = Math.min(width, (size.h - d.start.top) * ratio, size.w - d.start.left);
        height = width / ratio;
      }
      setRect(clampCrop({ ...d.start, width: Math.min(width, size.w - d.start.left), height: Math.min(height, size.h - d.start.top) }, size.w, size.h));
    }
  };
  const onPointerUp = () => { drag.current = null; };

  const run = async () => {
    if (!file || !rect) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true); setPercent(0); setError(''); setResult(null); setEngine(null);
    const onProgress = (p: number) => setPercent(Math.min(100, Math.round(p * 100)));
    try {
      const r = await runWithFallback(
        { kind: 'crop', inputExt: file.name.split('.').pop() || '', needVideo: 'avc', needAudio: 'copy' },
        signal => mbCrop(file, rect, onProgress, signal),
        () => runFFmpeg({ in: file }, ['-i', 'in', ...ffmpegCropArgs(rect), 'out.mp4'], { name: 'out.mp4', mime: 'video/mp4' }, onProgress),
        ctrl.signal,
        { inputBytes: file.size },
      );
      setEngine(r.engine); setSlowWhy(r.slowReason);
      setResult({ blob: r.value, name: `${baseName(file.name)}-cropped.mp4` });
    } catch (e) {
      const known = mediaErrorText(e, lang);
      if (known) { setError(known); return; }
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(t.failed);
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  if (!file) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t.intro}</p>
        <Dropzone onDrop={onDrop} multiple={false} accept="video/*,.mkv,.mov,.ts,.mts,.avi">
          <p className="text-sm font-bold">{t.drop}</p>
        </Dropzone>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t.aspect}>
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.aspect}</span>
        {ASPECTS.map(a => (
          <Button key={a.id} variant={aspect === a.id ? 'primary' : 'secondary'} aria-pressed={aspect === a.id} onClick={() => pickAspect(a.id)}>
            {a.id === 'free' ? t.free : a.id}
          </Button>
        ))}
      </div>
      <div className="flex justify-center bg-black">
        <div className="relative inline-block overflow-hidden" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <video ref={videoRef} src={url} muted playsInline controls={false} className="block max-h-[60vh] w-auto max-w-full"
            onLoadedMetadata={e => {
              const v = e.currentTarget;
              const s = { w: v.videoWidth, h: v.videoHeight };
              setSize(s); setRect(defaultCrop(aspect, s.w, s.h));
              v.currentTime = Math.min(1, (v.duration || 0) / 2);
            }} />
          {rect && (
            <div data-testid="crop-box" role="presentation" onPointerDown={onPointerDown('move')}
              className="absolute cursor-move touch-none border-2 border-white"
              style={{ left: rect.left * scale, top: rect.top * scale, width: rect.width * scale, height: rect.height * scale, boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)' }}>
              <div onPointerDown={onPointerDown('resize')} data-testid="crop-handle"
                className="absolute -bottom-2 -right-2 h-5 w-5 cursor-nwse-resize touch-none border-2 border-black bg-white" />
            </div>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t.hint}</p>
      {rect && <p className="text-sm"><span className="font-bold uppercase tracking-wide text-muted-foreground">{t.size}:</span> <span data-testid="crop-size" className="font-mono">{rect.width} × {rect.height}</span></p>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void run()} disabled={busy || !rect}><Crop className="h-4 w-4" />{t.crop}</Button>
        {busy && <Button variant="ghost" onClick={() => abortRef.current?.abort()}>{t.cancel}</Button>}
        <Button variant="ghost" onClick={() => { setFile(null); setUrl(''); setResult(null); }} disabled={busy}>{t.another}</Button>
      </div>
      {busy && <ProgressBar percent={percent} label={t.working} />}
      {error && <Alert variant="error">{error}</Alert>}
      {result && (
        <div className="space-y-2">
          {engine && <p data-testid="engine-line" className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{engine === 'mediabunny' ? t.fastMode : t.slowMode}</p>}
          {engine === 'ffmpeg' && slowWhy && <p data-testid="slow-reason" className="text-xs text-muted-foreground">{lang === 'id' ? 'Alasan' : 'Reason'}: {slowReasonText(slowWhy, lang)}</p>}
          <Button onClick={() => downloadService.download(result.blob, result.name)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </div>
  );
}
