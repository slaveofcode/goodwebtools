import { useEffect, useRef, useState } from 'react';
import { Download, Type, X } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { checkInputSize, stderrTail, uniqueNames } from '@/services/unkernel/engine.lib';
import type { EngineProgress } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import { createZip } from '@/tools/files/zip.lib';
import { BASIC_LATIN, FONT_ACCEPT, SUBSET_MAX, detectOutline, fmtBytes, fontArgs, dedupeNames, fontCopy, fontOutName, fontSizeDelta, isFontName, validateSubset, type FontTarget } from '@/tools/files/font.lib';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import type { Lang } from '@/i18n/config';

type Phase = 'idle' | 'running' | 'done';
type Choice = 'plain' | 'woff' | 'woff2';
interface Out { name: string; blob: Blob; before: number }

export default function FontConvert({ lang = 'en' }: { lang?: Lang }) {
  const t = fontCopy[lang] ?? fontCopy.en;
  const support = useUnkernelSupport();
  const [files, setFiles] = useState<File[]>([]);
  const [choice, setChoice] = useState<Choice>('woff2');
  const [subset, setSubset] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [current, setCurrent] = useState<{ i: number; name: string } | null>(null);
  const [error, setError] = useState('');
  const [stderr, setStderr] = useState('');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<Out[]>([]);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  // Elapsed seconds for the file being converted (restarts per file).
  const [secs, setSecs] = useState(0);
  const curI = current?.i ?? 0;
  useEffect(() => {
    setSecs(0);
    if (!curI) return;
    const id = setInterval(() => setSecs(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [curI]);

  const onDrop = (dropped: File[]) => {
    setResults([]); setError(''); setStderr(''); setStatus(''); setPhase('idle');
    const fonts = dropped.filter(f => isFontName(f.name));
    const skipped = dropped.length - fonts.length;
    const problems: string[] = [];
    if (skipped > 0) problems.push(t.notFont(skipped));
    const ok: File[] = [];
    for (const f of fonts) {
      const tooBig = checkInputSize(f.size, isMobileDevice(), lang);
      if (tooBig) problems.push(`${f.name}: ${tooBig}`); else ok.push(f);
    }
    setFiles(ok);
    if (problems.length) setError(problems.join(' '));
  };

  const subsetError = subset ? validateSubset(subset) : null;

  const convert = async () => {
    if (files.length === 0 || subsetError) return;
    const ac = new AbortController();
    abort.current = ac;
    setError(''); setStderr(''); setStatus(''); setResults([]); setProgress(null); setCurrent(null);
    setPhase('running');
    const outs: Out[] = [];
    const problems: string[] = [];
    let lastTail = '';
    try {
      const { getEngine, runOrThrow } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const inNames = uniqueNames(files.map(f => f.name));
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setCurrent({ i: i + 1, name: file.name });
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          // A plain output keeps the source's outline type: TrueType -> .ttf, CFF -> .otf.
          const to: FontTarget = choice === 'plain' ? (detectOutline(bytes) ?? 'ttf') : choice;
          const { cmd, args, outName } = fontArgs(inNames[i], to, subset || undefined);
          const r = await runOrThrow(engine, cmd, args, { files: { [inNames[i]]: bytes }, outputs: [outName], signal: ac.signal });
          if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const out = r.files[outName];
          if (!out || out.length === 0) { problems.push(`${t.failed(file.name)} ${t.noOutput}`); lastTail = stderrTail(r.stderr); continue; }
          outs.push({ name: fontOutName(file.name, to, !!subset), blob: new Blob([out as BlobPart], { type: 'font/' + to }), before: file.size });
        } catch (e) {
          if (ac.signal.aborted || (e as Error)?.name === 'AbortError') throw e;
          problems.push(t.failed(file.name));
          lastTail = (e as { stderrTail?: string }).stderrTail ?? ((e as Error).message || String(e));
        }
      }
      const uniq = dedupeNames(outs.map(o => o.name));
      outs.forEach((o, i) => { o.name = uniq[i]; });
      setResults(outs);
      if (problems.length) { setError(problems.join(' ')); setStderr(lastTail); }
      if (outs.length) { setStatus(t.done(outs.length)); setPhase('done'); } else setPhase('idle');
    } catch (e) {
      const uniq = dedupeNames(outs.map(o => o.name));
      outs.forEach((o, i) => { o.name = uniq[i]; });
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
      await downloadService.download(new Blob([createZip(entries) as BlobPart], { type: 'application/zip' }), 'fonts.zip');
    } catch (e) { setError((e as Error).message || String(e)); }
  };

  const reset = () => { setFiles([]); setResults([]); setError(''); setStderr(''); setStatus(''); setPhase('idle'); };

  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;
  const running = phase === 'running';
  const select = 'block border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="font-convert" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {files.length === 0 && phase !== 'done' && (
        <Dropzone onDrop={onDrop} accept={FONT_ACCEPT} multiple>
          <div className="space-y-1">
            <p className="flex items-center justify-center gap-2 text-lg font-bold"><Type className="h-5 w-5" aria-hidden="true" /> {t.drop}</p>
            <p className="text-sm text-muted-foreground">{t.dropSub}</p>
          </div>
        </Dropzone>
      )}

      {files.length > 0 && phase !== 'done' && (
        <div className="space-y-3 border-2 border-border p-3">
          <ul className="space-y-0.5 text-sm font-bold" data-testid="font-files">
            {files.map((f, i) => <li key={`${f.name}-${i}`} className="break-all">{f.name} <span className="font-normal text-muted-foreground">({fmtBytes(f.size)})</span></li>)}
          </ul>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.format}</span>
            <select value={choice} onChange={e => setChoice(e.target.value as Choice)} disabled={running} className={select}>
              <option value="woff2">{t.woff2Label}</option>
              <option value="woff">{t.woffLabel}</option>
              <option value="plain">{t.plain}</option>
            </select>
          </label>
          <div className="space-y-1">
            <label htmlFor="font-subset" className="block text-sm font-bold">{t.subsetTitle}</label>
            <p className="text-xs text-muted-foreground">{t.subsetHelp}</p>
            <textarea id="font-subset" value={subset} onChange={e => setSubset(e.target.value)} disabled={running} rows={2}
              placeholder={t.subsetPlaceholder} spellCheck={false} aria-invalid={!!subsetError}
              className="block w-full border-2 border-border bg-background px-2 py-1.5 font-mono text-sm" />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setSubset(BASIC_LATIN)} disabled={running}>{t.basicLatin}</Button>
              {subset && <Button variant="ghost" onClick={() => setSubset('')} disabled={running}>{t.clear}</Button>}
              <span className="text-xs text-muted-foreground">{t.chars(subset.length)} / {SUBSET_MAX}</span>
            </div>
            {subsetError && <p role="alert" className="text-xs font-bold text-destructive">{subsetError}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={convert} disabled={running || blocked || !!subsetError}><Type className="h-4 w-4" aria-hidden="true" /> {t.convert(files.length)}</Button>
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
          <p data-testid="font-running" className="text-xs text-muted-foreground">{t.running}{current ? ` ${t.elapsed(secs)}` : ''}</p>
        </div>
      )}

      <p role="status" aria-live="polite" data-testid="font-status" className="text-sm">{status}</p>

      {error && (
        <Alert variant="error">
          <p>{error}</p>
          {stderr && (
            <>
              <p className="mt-2 text-xs font-bold">{t.stderr}</p>
              <pre data-testid="font-stderr" className="mt-1 overflow-auto whitespace-pre-wrap break-words text-xs">{stderr}</pre>
            </>
          )}
        </Alert>
      )}

      {results.length > 0 && (
        <div className="space-y-2">
          <ul className="space-y-0.5 text-sm" data-testid="font-results">
            {results.map(o => <li key={o.name} className="break-all"><span className="font-bold">{o.name}</span> {t.sizes(fmtBytes(o.before), fmtBytes(o.blob.size), fontSizeDelta(o.before, o.blob.size))}</li>)}
          </ul>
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
