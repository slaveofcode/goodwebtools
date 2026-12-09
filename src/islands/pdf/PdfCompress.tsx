import { useEffect, useRef, useState } from 'react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { ResultActions } from '@/components/ui/ResultActions';
import { PdfPreview } from '@/components/ui/PdfPreview';
import { Alert } from '@/components/ui/Alert';
import { UnkernelToggle } from '@/components/unkernel/UnkernelToggle';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { useUnkernelEnabled } from '@/stores/unkernel.store';
import { compressPdf } from '@/tools/pdf/pdf.lib';
import { compressGsCopy, gsCompressArgs, GS_MAX_PRESET, pickSmaller } from '@/tools/pdf/ghostscript.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { checkInputSize, safeName, stderrTail } from '@/services/unkernel/engine.lib';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { formatBytes } from '@/tools/image/canvas.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  dropTitle: string;
  dropSubtitle: string;
  compressing: string;
  compressPdf: string;
  clear: string;
  result: string;
  smaller: (n: number) => string;
  alreadyOptimal: string;
  alreadyCompressed: string;
  compressionFailed: string;
}> = {
  en: {
    dropTitle: 'Drop a PDF here or click to browse',
    dropSubtitle: 'Recompress streams, images, and fonts; drop unused objects',
    compressing: 'Compressing…',
    compressPdf: 'Compress PDF',
    clear: 'Clear',
    result: 'Result',
    smaller: (n) => `−${n}% smaller`,
    alreadyOptimal: 'already optimal',
    alreadyCompressed:
      'This PDF is already well-compressed (mostly text/vector). Compression helps most on image-heavy PDFs.',
    compressionFailed: 'Compression failed',
  },
  id: {
    dropTitle: 'Letakkan PDF di sini atau klik untuk memilih',
    dropSubtitle: 'Kompres ulang stream, gambar, dan font; buang objek yang tidak terpakai',
    compressing: 'Mengompres…',
    compressPdf: 'Kompres PDF',
    clear: 'Bersihkan',
    result: 'Hasil',
    smaller: (n) => `−${n}% lebih kecil`,
    alreadyOptimal: 'sudah optimal',
    alreadyCompressed:
      'PDF ini sudah terkompres dengan baik (sebagian besar teks/vektor). Kompresi paling efektif pada PDF yang banyak gambar.',
    compressionFailed: 'Kompresi gagal',
  },
};

export default function PdfCompress({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [level, setLevel] = useState<'standard' | 'max'>('standard');
  const [gray, setGray] = useState(false);
  const [keptOriginal, setKeptOriginal] = useState(false);
  const [gsRunning, setGsRunning] = useState(false);
  const [gsConverting, setGsConverting] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);
  // Bumped when a new file is dropped or the tool is cleared, so a run still in flight
  // for the previous file drops its result instead of showing it under the new name.
  const gen = useRef(0);
  // The Linux engine is offered only while the global switch is on AND this browser supports it.
  // Read at run time, so flipping the switch mid-session applies to the next run.
  const [unkernelOn] = useUnkernelEnabled();
  const support = useUnkernelSupport();
  const engineOn = unkernelOn && support?.ok === true;
  const g = compressGsCopy[lang] ?? compressGsCopy.en;

  useEffect(() => () => abort.current?.abort(), []);

  /** A new file or a clear supersedes any run in flight: abort it and drop its result. */
  const supersede = () => {
    gen.current++;
    abort.current?.abort();
  };

  const onDrop = (files: File[]) => {
    supersede();
    setFile(files.find(f => f.type === 'application/pdf' || f.name.endsWith('.pdf')) ?? null);
    setResult(null);
    setError('');
    setStderr('');
    setStatus('');
    setKeptOriginal(false);
  };

  // Maximum: Ghostscript in the Linux engine, loaded only here so the default path stays light.
  const runGs = async (f: File, stale: () => boolean) => {
    const ac = new AbortController();
    abort.current = ac;
    setGsRunning(true);
    setGsConverting(false);
    setProgress(null);
    try {
      const inName = safeName(f.name);
      const { args, outName } = gsCompressArgs(inName, GS_MAX_PRESET, gray);
      const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
      if (tooBig) { setError(tooBig); return; }
      const bytes = new Uint8Array(await f.arrayBuffer());
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setGsConverting(true);
      const r = await runOrThrow(engine, 'gs', args, { files: { [inName]: bytes }, outputs: [outName], signal: ac.signal });
      if (ac.signal.aborted || stale()) throw new DOMException('Aborted', 'AbortError');
      const out = r.files[outName];
      if (!out || out.length === 0) { setError(g.noOutput); setStderr(stderrTail(r.stderr)); return; }
      if (pickSmaller(f.size, out.length) === 'original') {
        setResult(f);
        setKeptOriginal(true);
      } else {
        setResult(new Blob([out as BlobPart], { type: 'application/pdf' }));
      }
    } catch (e) {
      if (stale()) return;
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(g.cancelled); return; }
      setError(g.failed);
      setStderr((e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setGsRunning(false);
      setGsConverting(false);
    }
  };

  const run = async () => {
    if (!file) return;
    const my = gen.current;
    const stale = () => my !== gen.current;
    setBusy(true);
    setError('');
    setStderr('');
    setStatus('');
    setResult(null);
    setKeptOriginal(false);
    try {
      if (engineOn && level === 'max') await runGs(file, stale);
      else {
        const out = await compressPdf(file);
        if (!stale()) setResult(out);
      }
    } catch (e) {
      if (!stale()) setError(e instanceof Error ? e.message : t.compressionFailed);
    } finally {
      setBusy(false);
    }
  };

  const pct = progress ? bootPercent(progress) : null;

  const reduction =
    file && result ? Math.round((1 - result.size / file.size) * 100) : null;

  return (
    <div className="space-y-4">
      <UnkernelToggle lang={lang} toolId="pdf-compress" />
      <Dropzone onDrop={onDrop} accept="application/pdf" multiple={false}>
        <div className="space-y-1">
          <p className="text-lg font-bold">{t.dropTitle}</p>
          <p className="text-sm text-muted-foreground">
            {t.dropSubtitle}
          </p>
        </div>
      </Dropzone>

      {file && (
        <p className="text-sm text-muted-foreground">
          <span className="font-bold text-foreground">{file.name}</span> — {formatBytes(file.size)}
        </p>
      )}

      {engineOn && (
        <div className="space-y-2 border-2 border-border p-3">
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm font-bold">
              <span className="block">{g.level}</span>
              <select
                value={level}
                onChange={e => setLevel(e.target.value as 'standard' | 'max')}
                disabled={busy}
                className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
              >
                <option value="standard">{g.standard}</option>
                <option value="max">{g.maximum}</option>
              </select>
            </label>
            {level === 'max' && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={gray} onChange={e => setGray(e.target.checked)} disabled={busy} /> {g.grayscale}
              </label>
            )}
          </div>
          {level === 'max' && <p className="text-xs text-muted-foreground">{g.maximumHelp}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={run} disabled={!file || busy}>
          {busy ? t.compressing : t.compressPdf}
        </Button>
        {gsRunning && <Button variant="secondary" onClick={() => abort.current?.abort()}>{g.cancel}</Button>}
        <Button variant="ghost" onClick={() => { supersede(); setFile(null); setResult(null); setError(''); setStderr(''); setStatus(''); setKeptOriginal(false); }} disabled={gsRunning}>
          {t.clear}
        </Button>
      </div>

      {gsRunning && (
        <div className="space-y-2">
          {!gsConverting && pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={g.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{gsConverting ? g.running : g.starting}</p>}
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="pdfc-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{g.stderr}</p>
              <pre data-testid="pdfc-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}

      {result && (
        <>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.result}</span>
            <span className="font-mono">{formatBytes(result.size)}</span>
            {reduction !== null && (
              <span
                className={
                  reduction > 0
                    ? 'font-bold text-green-600 dark:text-green-400'
                    : 'font-bold text-muted-foreground'
                }
              >
                {reduction > 0 ? t.smaller(reduction) : t.alreadyOptimal}
              </span>
            )}
          </div>
          {reduction !== null && reduction <= 0 && (
            <Alert variant="success">
              {keptOriginal ? g.keptOriginal : t.alreadyCompressed}
            </Alert>
          )}
          <PdfPreview source={result} />
          <ResultActions blob={result} filename="compressed.pdf" disabled={busy} />
        </>
      )}
    </div>
  );
}
