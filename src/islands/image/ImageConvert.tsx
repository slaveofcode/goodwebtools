import { useEffect, useRef, useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ImageResult } from '@/components/ui/ImageResult';
import { processImage } from '@/tools/image/canvas.lib';
import { imageToIco, imageToGif, imageToSvg, canvasSupportsType } from '@/tools/image/encode.lib';
import { usePasteImage } from '@/hooks/usePasteImage';
import { UnkernelToggle } from '@/components/unkernel/UnkernelToggle';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useUnkernelEnabled } from '@/stores/unkernel.store';
import { ImageDecodeError } from '@/tools/image/decode.lib';
import { RAW_ACCEPT, RawTooLargeError, developRaw as developRawImage, encodeImageData, isRawName, megapixels, rawCopy } from '@/tools/image/raw.lib';
import { UnkernelBootProgress } from '@/components/unkernel/UnkernelBootProgress';
import { checkInputSize, quickSupport, safeName } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR: Record<Lang, {
  drop: string;
  sub: (avif: boolean) => string;
  outputFormat: string;
  quality: string;
  converting: string;
  convertTo: (label: string) => string;
  clear: string;
  conversionFailed: string;
  raw: { blocked: string; link: string; developing: string; failed: string; stderr: string; cancel: string; cancelled: string };
  notes: Record<string, string>;
}> = {
  en: {
    drop: 'Drop an image or click to browse',
    sub: (avif) => `Convert to PNG, JPEG, WebP${avif ? ', AVIF' : ''}, GIF, ICO, or SVG · or paste (⌘V)`,
    outputFormat: 'Output format',
    quality: 'Quality',
    converting: 'Converting…',
    convertTo: (label) => `Convert to ${label}`,
    clear: 'Clear',
    conversionFailed: 'Conversion failed',
    raw: {
      blocked: 'Camera RAW files can’t be opened here. Use the',
      link: 'Camera RAW to JPG/PNG tool',
      developing: 'Developing the RAW photo with LibRaw…',
      failed: 'LibRaw could not read this RAW file.',
      stderr: 'LibRaw output',
      cancel: 'Cancel',
      cancelled: 'Cancelled.',
    },
    notes: {
      avif: 'AVIF (AV1 image) — great compression, modern browsers.',
      gif: 'Single frame, 256 colors.',
      ico: 'Multi-size favicon: 16, 32, and 48px in one .ico.',
      svg: 'Wraps the image inside an SVG (embedded, not vectorized).',
    },
  },
  id: {
    drop: 'Letakkan gambar atau klik untuk memilih',
    sub: (avif) => `Konversi ke PNG, JPEG, WebP${avif ? ', AVIF' : ''}, GIF, ICO, atau SVG · atau tempel (⌘V)`,
    outputFormat: 'Format keluaran',
    quality: 'Kualitas',
    converting: 'Mengonversi…',
    convertTo: (label) => `Konversi ke ${label}`,
    clear: 'Bersihkan',
    conversionFailed: 'Konversi gagal',
    raw: {
      blocked: 'File Camera RAW tidak bisa dibuka di sini. Gunakan',
      link: 'tool Camera RAW ke JPG/PNG',
      developing: 'Mengembangkan foto RAW dengan LibRaw…',
      failed: 'LibRaw tidak bisa membaca file RAW ini.',
      stderr: 'Keluaran LibRaw',
      cancel: 'Batal',
      cancelled: 'Dibatalkan.',
    },
    notes: {
      avif: 'AVIF (AV1 image) — kompresi bagus, browser modern.',
      gif: 'Satu frame, 256 warna.',
      ico: 'Favicon multi-ukuran: 16, 32, dan 48px dalam satu .ico.',
      svg: 'Membungkus gambar di dalam SVG (disematkan, bukan divektorkan).',
    },
  },
};

type Kind = 'canvas' | 'ico' | 'gif' | 'svg';

interface Format {
  key: string;
  ext: string;
  label: string;
  kind: Kind;
  mime?: string;
  lossy?: boolean;
  detect?: string; // feature-detect this mime before offering
  note?: string;
}

const FORMATS: Format[] = [
  { key: 'png', ext: 'png', label: 'PNG', kind: 'canvas', mime: 'image/png' },
  { key: 'jpeg', ext: 'jpg', label: 'JPEG', kind: 'canvas', mime: 'image/jpeg', lossy: true },
  { key: 'webp', ext: 'webp', label: 'WebP', kind: 'canvas', mime: 'image/webp', lossy: true },
  {
    key: 'avif',
    ext: 'avif',
    label: 'AVIF',
    kind: 'canvas',
    mime: 'image/avif',
    lossy: true,
    detect: 'image/avif',
    note: 'AVIF (AV1 image) — great compression, modern browsers.',
  },
  { key: 'gif', ext: 'gif', label: 'GIF', kind: 'gif', note: 'Single frame, 256 colors.' },
  {
    key: 'ico',
    ext: 'ico',
    label: 'ICO (favicon)',
    kind: 'ico',
    note: 'Multi-size favicon: 16, 32, and 48px in one .ico.',
  },
  {
    key: 'svg',
    ext: 'svg',
    label: 'SVG',
    kind: 'svg',
    note: 'Wraps the image inside an SVG (embedded, not vectorized).',
  },
];

export default function ImageConvert({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [key, setKey] = useState('png');
  const [quality, setQuality] = useState(90);
  const [avifOk, setAvifOk] = useState(false);
  const [result, setResult] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rawBlocked, setRawBlocked] = useState(false);
  const [rawBusy, setRawBusy] = useState(false);
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const abort = useRef<AbortController | null>(null);
  // Bumped when a new image is dropped or pasted, or the tool is cleared, so a conversion
  // still in flight for the previous image drops its result instead of showing it under
  // the new image's name.
  const gen = useRef(0);
  // RAW files are read through the Linux engine only while the global switch is on AND this
  // browser supports it. Read at run time, so flipping the switch applies to the next run.
  const [unkernelOn] = useUnkernelEnabled();
  const support = useUnkernelSupport();
  const engineOn = unkernelOn && support?.ok === true;

  useEffect(() => () => abort.current?.abort(), []);

  useEffect(() => {
    canvasSupportsType('image/avif').then(setAvifOk);
  }, []);

  const available = FORMATS.filter(f => !f.detect || (f.detect === 'image/avif' && avifOk));
  const fmt = available.find(f => f.key === key) ?? available[0];
  const outName = file ? file.name.replace(/\.[^.]+$/, '') + '.' + fmt.ext : `image.${fmt.ext}`;

  /** A new image or a clear supersedes any conversion in flight: abort it and drop its result. */
  const supersede = () => {
    gen.current++;
    abort.current?.abort();
  };

  const onDrop = (files: File[]) => {
    supersede();
    setFile(files.find(f => f.type.startsWith('image/') || isRawName(f.name)) ?? null);
    setResult(null);
    setError('');
    setRawBlocked(false);
    setStderr('');
    setStatus('');
  };

  /** Develop a RAW photo with dcraw_emu in the Linux engine; returns it as a lossless PNG file. */
  const developRaw = async (f: File, signal: AbortSignal): Promise<{ file: File; note: string }> => {
    const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
    if (tooBig) throw new Error(tooBig);
    const inName = safeName(f.name);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
    const engine = await getEngine({ signal, onProgress: p => { if (!signal.aborted) setProgress(p); } });
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    setProgress(null);
    const r = await developRawImage((cmd, args, io) => runOrThrow(engine, cmd, args, io), inName, bytes,
      { half: false, wb: 'camera', mobile: isMobileDevice(), signal });
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!r.image) throw new Error(t.raw.failed);
    const png = await encodeImageData(r.image, 'png');
    const note = r.autoHalf !== null ? (rawCopy[lang] ?? rawCopy.en).autoHalf(f.name, r.autoHalf) : '';
    return { file: new File([png], f.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' }), note };
  };

  usePasteImage(f => onDrop([f]));

  const run = async () => {
    if (!file) return;
    const my = gen.current;
    const stale = () => my !== gen.current;
    setError('');
    setRawBlocked(false);
    setStderr('');
    setStatus('');
    setResult(null);
    const isRaw = isRawName(file.name);
    if (isRaw) {
      // The SDK's full support check (loads the SDK, cached) runs only here, when a RAW is converted.
      setBusy(true);
      let ok = false;
      if (unkernelOn && (support ?? quickSupport()).ok) {
        const { unkernelSupport } = await import('@/services/unkernel/engine');
        ok = (await unkernelSupport()).ok;
      }
      if (stale()) { setBusy(false); return; }
      if (!ok) { setBusy(false); setRawBlocked(true); return; }
    }
    setBusy(true);
    const ac = new AbortController();
    try {
      let src = file;
      let note = '';
      if (isRaw) {
        abort.current = ac;
        setRawBusy(true);
        ({ file: src, note } = await developRaw(file, ac.signal));
      }
      let blob: Blob;
      if (fmt.kind === 'ico') blob = await imageToIco(src);
      else if (fmt.kind === 'gif') blob = await imageToGif(src);
      else if (fmt.kind === 'svg') blob = await imageToSvg(src);
      else {
        const out = await processImage(src, {
          mimeType: fmt.mime!,
          quality: fmt.lossy ? quality / 100 : undefined,
        });
        blob = out.blob;
      }
      if (stale()) return;
      setResult(blob);
      if (note) setStatus(note);
    } catch (e) {
      if (stale()) return;
      if (e instanceof RawTooLargeError) setError((rawCopy[lang] ?? rawCopy.en).tooManyPixels(file.name, megapixels(e.size)));
      else if (ac.signal.aborted || (e as Error)?.name === 'AbortError') setStatus(t.raw.cancelled);
      else if (e instanceof ImageDecodeError && e.kind === 'raw') setRawBlocked(true);
      else if ((e as { stderrTail?: string }).stderrTail !== undefined) { setError(t.raw.failed); setStderr((e as { stderrTail: string }).stderrTail); }
      else setError(e instanceof Error ? e.message : t.conversionFailed);
    } finally {
      if (abort.current === ac) abort.current = null;
      setProgress(null);
      setRawBusy(false);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <UnkernelToggle lang={lang} toolId="image-convert" />
      <Dropzone onDrop={onDrop} accept={engineOn ? `image/*,${RAW_ACCEPT}` : 'image/*'} multiple={false}>
        <div className="space-y-1">
          <p className="text-lg font-bold">{t.drop}</p>
          <p className="text-sm text-muted-foreground">
            {t.sub(avifOk)}
          </p>
        </div>
      </Dropzone>

      {file && <p className="text-sm font-bold text-foreground">{file.name}</p>}

      <div className="space-y-1.5">
        <span className="block text-sm font-bold uppercase tracking-wide text-muted-foreground">
          {t.outputFormat}
        </span>
        <div className="flex flex-wrap gap-2">
          {available.map(f => (
            <Button
              key={f.key}
              variant={fmt.key === f.key ? 'primary' : 'secondary'}
              aria-pressed={fmt.key === f.key}
              onClick={() => setKey(f.key)}
            >
              {f.label}
            </Button>
          ))}
        </div>
        {fmt.note && <p className="text-xs text-muted-foreground">{t.notes[fmt.key] ?? fmt.note}</p>}
      </div>

      {fmt.lossy && (
        <label className="block space-y-1.5">
          <span className="flex justify-between text-sm font-bold uppercase tracking-wide text-muted-foreground">
            <span>{t.quality}</span>
            <span>{quality}%</span>
          </span>
          <input
            type="range"
            min={10}
            max={100}
            value={quality}
            onChange={e => setQuality(Number(e.target.value))}
            className="w-full accent-accent"
          />
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={run} disabled={!file || busy}>
          {busy ? t.converting : t.convertTo(fmt.label)}
        </Button>
        {rawBusy && <Button variant="secondary" onClick={() => abort.current?.abort()}>{t.raw.cancel}</Button>}
        <Button variant="ghost" onClick={() => { supersede(); setFile(null); setResult(null); setError(''); setRawBlocked(false); setStderr(''); setStatus(''); }}>
          {t.clear}
        </Button>
      </div>

      {rawBusy && (progress
        ? <UnkernelBootProgress lang={lang} progress={progress} />
        : <p role="status" className="text-sm font-bold uppercase tracking-wide" data-testid="imgconv-raw-busy">{t.raw.developing}</p>)}
      {status && <p role="status" className="text-sm" data-testid="imgconv-status">{status}</p>}

      {rawBlocked && (
        <Alert variant="error">
          {t.raw.blocked}{' '}
          <a href={localizePath('/tools/raw-to-image', lang)} className="font-bold underline">{t.raw.link}</a>.
        </Alert>
      )}
      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.raw.stderr}</p>
              <pre data-testid="imgconv-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}
      {result && <ImageResult blob={result} filename={outName} originalSize={file?.size} />}
    </div>
  );
}
