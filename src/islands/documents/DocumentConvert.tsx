import { useEffect, useRef, useState } from 'react';
import { FileType2, Download, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { checkInputSize, safeName, stderrTail } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { PANDOC_INPUT_ACCEPT, PANDOC_TARGETS, convertCopy, isPandocInput, pandocArgs, type PandocTarget } from '@/tools/documents/pandoc.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import type { Lang } from '@/i18n/config';

type Phase = 'idle' | 'running' | 'done';

export default function DocumentConvert({ lang = 'en' }: { lang?: Lang }) {
  const t = convertCopy[lang] ?? convertCopy.en;
  const support = useUnkernelSupport();
  const [file, setFile] = useState<File | null>(null);
  const [to, setTo] = useState<PandocTarget>('docx');
  const [toc, setToc] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const onDrop = (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setResult(null); setError(''); setStderr(''); setStatus(''); setPhase('idle');
    if (!isPandocInput(f.name)) { setFile(null); setError(t.unsupported); return; }
    const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
    if (tooBig) { setFile(null); setError(tooBig); return; }
    setFile(f);
  };

  const convert = async () => {
    if (!file) return;
    const ac = new AbortController();
    abort.current = ac;
    setError(''); setStderr(''); setStatus(''); setResult(null); setProgress(null);
    setPhase('running'); setConverting(false);
    try {
      const inName = safeName(file.name);
      const { args, outName } = pandocArgs(inName, to, { toc, standalone });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setConverting(true);
      const r = await runOrThrow(engine, 'pandoc', args, { files: { [inName]: bytes }, outputs: [outName], signal: ac.signal });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const out = r.files[outName];
      if (!out || out.length === 0) { setError(t.noOutput); setStderr(stderrTail(r.stderr)); setPhase('idle'); return; }
      setResult({ name: outName, blob: new Blob([out as BlobPart]) });
      setStatus(t.done(outName));
      setPhase('done');
    } catch (e) {
      setPhase('idle');
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      const tail = (e as { stderrTail?: string }).stderrTail;
      setError(t.failed);
      setStderr(tail ?? ((e as Error).message || String(e)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setConverting(false);
    }
  };

  const cancel = () => abort.current?.abort();

  const save = async () => {
    if (!result) return;
    try { await downloadService.download(result.blob, result.name); }
    catch (e) { setError((e as Error).message || String(e)); }
  };

  const reset = () => { setFile(null); setResult(null); setError(''); setStderr(''); setStatus(''); setPhase('idle'); };

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const running = phase === 'running';

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="document-convert" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {!file && phase !== 'done' && (
        <div>
          <Dropzone onDrop={onDrop} accept={PANDOC_INPUT_ACCEPT} multiple={false}>
            <div className="space-y-1">
              <p className="flex items-center justify-center gap-2 text-lg font-bold"><FileType2 className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
              <p className="text-sm text-muted-foreground">{t.dropSub}</p>
            </div>
          </Dropzone>
          <p className="mt-2 text-xs text-muted-foreground">{t.formats}</p>
        </div>
      )}

      {file && phase !== 'done' && (
        <div className="space-y-3 border-2 border-border p-3">
          <p className="break-all text-sm font-bold" data-testid="doc-file">{file.name}</p>
          <div className="flex flex-wrap items-end gap-4">
            <label className="space-y-1 text-sm font-bold">
              <span className="block">{t.to}</span>
              <select
                value={to}
                onChange={e => setTo(e.target.value as PandocTarget)}
                disabled={running}
                className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
              >
                {PANDOC_TARGETS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={toc} onChange={e => setToc(e.target.checked)} disabled={running} /> {t.toc}
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={standalone} onChange={e => setStandalone(e.target.checked)} disabled={running} aria-describedby="doc-standalone-hint" /> {t.standalone}
            </label>
          </div>
          <p id="doc-standalone-hint" className="text-xs text-muted-foreground">{t.standaloneHint}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={convert} disabled={running || blocked}><FileType2 className="h-4 w-4" aria-hidden="true" /> {t.convert}</Button>
            {running && <Button variant="secondary" onClick={cancel}><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>}
            {!running && <Button variant="ghost" onClick={reset}>{t.another}</Button>}
          </div>
        </div>
      )}

      {running && (
        <div className="space-y-2">
          {!converting && pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{converting ? t.converting : t.starting}</p>}
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="doc-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.stderr}</p>
              <pre data-testid="doc-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}

      {phase === 'done' && result && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={save}><Download className="h-4 w-4" aria-hidden="true" /> {t.download} {result.name}</Button>
          <Button variant="ghost" onClick={reset}>{t.another}</Button>
        </div>
      )}
    </div>
  );
}
