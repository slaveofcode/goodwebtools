import { useEffect, useRef, useState } from 'react';
import { FileCheck2, Download, X } from 'lucide-react';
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
import { pdfaArgs, pdfaCopy, type PdfaLevel } from '@/tools/pdf/ghostscript.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import type { Lang } from '@/i18n/config';

type Phase = 'idle' | 'running' | 'done';

export default function PdfToPdfa({ lang = 'en' }: { lang?: Lang }) {
  const t = pdfaCopy[lang] ?? pdfaCopy.en;
  const support = useUnkernelSupport();
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<PdfaLevel>('2b');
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
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { setFile(null); setError(t.notPdf); return; }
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
      const { args, outName } = pdfaArgs(inName, level);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setConverting(true);
      const r = await runOrThrow(engine, 'gs', args, { files: { [inName]: bytes }, outputs: [outName], signal: ac.signal });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const out = r.files[outName];
      if (!out || out.length === 0) { setError(t.noOutput); setStderr(stderrTail(r.stderr)); setPhase('idle'); return; }
      setResult({ name: outName, blob: new Blob([out as BlobPart], { type: 'application/pdf' }) });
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
  const levelLabels: Record<PdfaLevel, string> = { '1b': t.l1b, '2b': t.l2b, '3b': t.l3b };

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="pdf-to-pdfa" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {!file && phase !== 'done' && (
        <Dropzone onDrop={onDrop} accept="application/pdf,.pdf" multiple={false}>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><FileCheck2 className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}

      {file && phase !== 'done' && (
        <div className="space-y-3 border-2 border-border p-3">
          <p className="break-all text-sm font-bold" data-testid="pdfa-file">{file.name}</p>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.level}</span>
            <select
              value={level}
              onChange={e => setLevel(e.target.value as PdfaLevel)}
              disabled={running}
              aria-describedby="pdfa-level-hint"
              className="block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal"
            >
              {(['1b', '2b', '3b'] as const).map(l => <option key={l} value={l}>{levelLabels[l]}</option>)}
            </select>
          </label>
          <p id="pdfa-level-hint" className="text-xs text-muted-foreground">{t.levelHelp}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={convert} disabled={running || blocked}><FileCheck2 className="h-4 w-4" aria-hidden="true" /> {t.convert}</Button>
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

      <p role="status" aria-live="polite" data-testid="pdfa-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.stderr}</p>
              <pre data-testid="pdfa-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}

      {phase === 'done' && result && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">{t.note}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={save}><Download className="h-4 w-4" aria-hidden="true" /> {t.download} {result.name}</Button>
            <Button variant="ghost" onClick={reset}>{t.another}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
