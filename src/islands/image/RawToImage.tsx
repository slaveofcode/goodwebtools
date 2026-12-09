import { useEffect, useRef, useState } from 'react';
import { Aperture, Download, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { checkInputSize, safeName, stderrTail, uniqueNames } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { createZip } from '@/tools/files/zip.lib';
import { RAW_ACCEPT, RawTooLargeError, developRaw, encodeImageData, isRawName, megapixels, rawCopy, rawOutName, type RawFormat } from '@/tools/image/raw.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import type { Lang } from '@/i18n/config';

type Phase = 'idle' | 'running' | 'done';
interface Out { name: string; blob: Blob }

export default function RawToImage({ lang = 'en' }: { lang?: Lang }) {
  const t = rawCopy[lang] ?? rawCopy.en;
  const support = useUnkernelSupport();
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<RawFormat>('jpg');
  const [half, setHalf] = useState(false);
  const [wb, setWb] = useState<'camera' | 'auto'>('camera');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [current, setCurrent] = useState<{ i: number; name: string } | null>(null);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<Out[]>([]);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const onDrop = (dropped: File[]) => {
    setResults([]); setError(''); setStderr(''); setStatus(''); setPhase('idle');
    const raws = dropped.filter(f => isRawName(f.name));
    const skipped = dropped.length - raws.length;
    const problems: string[] = [];
    if (skipped > 0) problems.push(t.notRaw(skipped));
    const ok: File[] = [];
    for (const f of raws) {
      const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
      if (tooBig) problems.push(`${f.name}: ${tooBig}`); else ok.push(f);
    }
    setFiles(ok);
    if (problems.length) setError(problems.join(' '));
  };

  const convert = async () => {
    if (files.length === 0) return;
    const ac = new AbortController();
    abort.current = ac;
    setError(''); setStderr(''); setStatus(''); setResults([]); setProgress(null); setCurrent(null);
    setPhase('running');
    const outs: Out[] = [];
    const problems: string[] = [];
    const notes: string[] = [];
    const mobile = isMobileDevice();
    let lastTail = '';
    try {
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const inNames = uniqueNames(files.map(f => f.name));
      const outNames = uniqueNames(files.map(f => rawOutName(safeName(f.name), format)));
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setCurrent({ i: i + 1, name: file.name });
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const r = await developRaw((cmd, args, io) => runOrThrow(engine, cmd, args, io), inNames[i], bytes, { half, wb, mobile, signal: ac.signal });
          if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          if (!r.image) { problems.push(`${t.failed(file.name)} ${t.noOutput}`); lastTail = stderrTail(r.stderr); continue; }
          if (r.autoHalf !== null) notes.push(t.autoHalf(file.name, r.autoHalf));
          const blob = await encodeImageData(r.image, format);
          outs.push({ name: outNames[i], blob });
        } catch (e) {
          if (ac.signal.aborted || (e as Error)?.name === 'AbortError') throw e;
          if (e instanceof RawTooLargeError) { problems.push(t.tooManyPixels(file.name, megapixels(e.size))); continue; }
          problems.push(t.failed(file.name));
          lastTail = (e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e));
        }
      }
      setResults(outs);
      if (problems.length) { setError(problems.join(' ')); setStderr(lastTail); }
      if (outs.length) { setStatus([t.done(outs.length), ...notes].join(' ')); setPhase('done'); } else setPhase('idle');
    } catch (e) {
      setResults(outs);
      setPhase(outs.length ? 'done' : 'idle');
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      setError(t.failed(files[0]?.name ?? ''));
      setStderr((e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setCurrent(null);
    }
  };

  const cancel = () => abort.current?.abort();

  const save = async (o: Out) => {
    try { await downloadService.download(o.blob, o.name); }
    catch (e) { setError((e as Error).message || String(e)); }
  };

  const saveZip = async () => {
    try {
      const entries = await Promise.all(results.map(async o => ({ name: o.name, data: new Uint8Array(await o.blob.arrayBuffer()) })));
      await downloadService.download(new Blob([createZip(entries) as BlobPart], { type: 'application/zip' }), 'raw-to-image.zip');
    } catch (e) { setError((e as Error).message || String(e)); }
  };

  const reset = () => { setFiles([]); setResults([]); setError(''); setStderr(''); setStatus(''); setPhase('idle'); };

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const running = phase === 'running';

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="raw-to-image" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {files.length === 0 && phase !== 'done' && (
        <Dropzone onDrop={onDrop} accept={RAW_ACCEPT} multiple>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><Aperture className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}

      {files.length > 0 && phase !== 'done' && (
        <div className="space-y-3 border-2 border-border p-3">
          <ul className="space-y-0.5 text-sm font-bold" data-testid="raw-files">
            {files.map((f, i) => <li key={`${f.name}-${i}`} className="break-all">{f.name}</li>)}
          </ul>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm font-bold">
              <span className="block">{t.format}</span>
              <select value={format} onChange={e => setFormat(e.target.value as RawFormat)} disabled={running}
                className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal">
                <option value="jpg">JPG</option>
                <option value="png">PNG</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-bold">
              <span className="block">{t.wb}</span>
              <select value={wb} onChange={e => setWb(e.target.value as 'camera' | 'auto')} disabled={running}
                className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal">
                <option value="camera">{t.wbCamera}</option>
                <option value="auto">{t.wbAuto}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pb-1.5 text-sm">
              <input type="checkbox" checked={half} onChange={e => setHalf(e.target.checked)} disabled={running} /> {t.half}
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={convert} disabled={running || blocked}><Aperture className="h-4 w-4" aria-hidden="true" /> {t.convert(files.length)}</Button>
            {running && <Button variant="secondary" onClick={cancel}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>}
            {!running && <Button variant="ghost" onClick={reset}>{t.another}</Button>}
          </div>
        </div>
      )}

      {running && (
        <div className="space-y-2">
          {!current && pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{current ? t.converting(current.i, files.length, current.name) : t.starting}</p>}
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="raw-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.stderr}</p>
              <pre data-testid="raw-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}

      {results.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{t.note}</p>
          <div className="flex flex-wrap gap-2">
            {results.length > 1
              ? <Button onClick={saveZip}><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadZip}</Button>
              : <Button onClick={() => save(results[0])}><Download className="h-4 w-4" aria-hidden="true" /> {t.download} {results[0].name}</Button>}
            <Button variant="ghost" onClick={reset}>{t.another}</Button>
          </div>
          {results.length > 1 && (
            <ul className="flex flex-wrap gap-2">
              {results.map(o => <li key={o.name}><Button variant="secondary" onClick={() => save(o)}>{t.download} {o.name}</Button></li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
