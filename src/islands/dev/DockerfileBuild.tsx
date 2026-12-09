import { useEffect, useRef, useState } from 'react';
import { Container, Download, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { Dropzone } from '@/components/ui/Dropzone';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import type { EngineProgress } from '@/services/unkernel/engine';
import { bootPercent } from '@/tools/dev/linux-terminal.lib';
import {
  MAX_CONTEXT_BYTES, PLATFORMS, buildArgv, classifyFailure, contextFiles, thrownKind, parseResult, validateBuild,
  type BuildResult, type Platform,
} from '@/tools/dev/dockerfile.lib';
import { DOCKERFILE_COPY } from '@/tools/dev/dockerfile.copy';
import { REGISTRIES, RUN_HOSTS } from '../../../worker/build-allowlist.js';
import type { Lang } from '@/i18n/config';
import RunPanel from './dockerfile/RunPanel';

const ACK_KEY = 'gwt.dockerfile-build.ack';
const DEFAULT_DOCKERFILE = 'FROM alpine:3.20\nRUN apk add --no-cache curl\nCMD ["curl", "--version"]';
const MAX_LOG_LINES = 2000;
const MAX_LOG_CHARS = 512 * 1024;
const field = 'block w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
const ARCHIVE_RE = /\.(zip|tar|tar\.gz|tgz)$/i;

type Ctx = { kind: 'none' } | { kind: 'files'; files: File[] } | { kind: 'archive'; file: File; ext: string };
type Made = BuildResult & { docker: Uint8Array; oci: Uint8Array; base: string };

const fileBase = (tag: string) => tag.replace(/[/:]/g, '-');
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const relPath = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;

function archiveExt(name: string): string {
  const n = name.toLowerCase();
  return n.endsWith('.zip') ? 'zip' : n.endsWith('.tar') ? 'tar' : 'tar.gz';
}

export default function DockerfileBuild({ lang = 'en' }: { lang?: Lang }) {
  const t = DOCKERFILE_COPY[lang] ?? DOCKERFILE_COPY.en;
  const support = useUnkernelSupport();
  const [ack, setAck] = useState(false);
  const [showHosts, setShowHosts] = useState(false);
  const [dockerfile, setDockerfile] = useState(DEFAULT_DOCKERFILE);
  const [ctx, setCtx] = useState<Ctx>({ kind: 'none' });
  const [platform, setPlatform] = useState<Platform>('linux/amd64');
  const [tag, setTag] = useState('');
  const [args, setArgs] = useState('');
  const [target, setTarget] = useState('');
  const [running, setRunning] = useState(false);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [log, setLog] = useState('');
  const [made, setMade] = useState<Made | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);
  const logEl = useRef<HTMLPreElement | null>(null);
  /** The run panel's teardown: stops the container before a new build (build.sh removes it). */
  const runTeardown = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    try { if (localStorage.getItem(ACK_KEY) === '1') setAck(true); } catch { /* storage unavailable */ }
    return () => abort.current?.abort();
  }, []);
  useEffect(() => { const el = logEl.current; if (el) el.scrollTop = el.scrollHeight; }, [log]);

  const blocked = support !== null && !support.ok;
  const pct = progress ? bootPercent(progress) : null;

  const changeAck = (v: boolean) => {
    setAck(v);
    try { if (v) localStorage.setItem(ACK_KEY, '1'); else localStorage.removeItem(ACK_KEY); } catch { /* storage unavailable */ }
  };

  const onContext = (files: File[]) => {
    if (running || files.length === 0) return;
    if (files.length === 1 && ARCHIVE_RE.test(files[0].name) && !relPath(files[0]).includes('/')) {
      setCtx({ kind: 'archive', file: files[0], ext: archiveExt(files[0].name) });
    } else setCtx({ kind: 'files', files });
  };

  const build = async () => {
    if (running) return;
    const v = validateBuild({ dockerfile, tag, buildArgs: args, target, platform });
    if (!v.ok) { setError(t.bad[v.field]); setStatus(''); return; }
    const ac = new AbortController();
    abort.current = ac;
    setRunning(true);
    await runTeardown.current?.();
    setMade(null); setError(''); setStatus(''); setLog(''); setProgress(null);
    setRunning(true); setWorking(false);
    let collected = '';
    let engineUp = false;
    const lines: string[] = [];
    let partial = '';
    const onOutput = (chunk: string) => {
      if (ac.signal.aborted) return;
      collected = (collected + chunk).slice(-MAX_LOG_CHARS);
      // A bare \r rewinds the current line (progress bars), so only \n starts a new one.
      for (const piece of chunk.split(/(\r?\n|\r)/)) {
        if (piece === '\r') partial = '';
        else if (piece === '\n' || piece === '\r\n') { lines.push(partial); partial = ''; }
        else partial += piece;
      }
      if (lines.length > MAX_LOG_LINES) lines.splice(0, lines.length - MAX_LOG_LINES);
      setLog(lines.concat(partial ? [partial] : []).join('\n'));
    };
    try {
      const files: Record<string, Uint8Array> = { Dockerfile: new TextEncoder().encode(dockerfile) };
      let archive: string | undefined;
      if (ctx.kind === 'archive') {
        if (ctx.file.size > MAX_CONTEXT_BYTES) { setError(t.tooBig); return; }
        archive = `ctx.${ctx.ext}`;
        files[archive] = new Uint8Array(await ctx.file.arrayBuffer());
      } else {
        // No context still yields a (placeholder) ctx/ directory: see contextFiles.
        const read = ctx.kind === 'files'
          ? await Promise.all(ctx.files.map(async f => ({ path: relPath(f), bytes: new Uint8Array(await f.arrayBuffer()) })))
          : [];
        const c = contextFiles(read);
        if (!c.ok) { setError(c.reason === 'too-big' ? t.tooBig : t.badContext); return; }
        Object.assign(files, c.files);
      }
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const { getEngine } = await import('@/services/unkernel/engine');
      const engine = await getEngine({ profile: 'docker', signal: ac.signal, onProgress: p => { if (!ac.signal.aborted) setProgress(p); } });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      setWorking(true); engineUp = true;
      const res = await engine.run('sh', buildArgv(v, platform, archive), {
        files, outputs: ['out/image.tar', 'out/image.oci.tar'], onOutput, signal: ac.signal,
      });
      if (ac.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const text = collected || res.stdout + res.stderr;
      if (res.exitCode !== 0) {
        const f = classifyFailure(text, res.exitCode);
        setError(f.kind === 'blocked-host' ? t.blockedHost(f.host) : t.fail(f.kind));
        return;
      }
      const result = parseResult(text);
      const docker = res.files['out/image.tar']; const oci = res.files['out/image.oci.tar'];
      if (!result || !docker?.length || !oci?.length) { setError(t.noOutput); return; }
      setMade({ ...result, docker, oci, base: fileBase(v.tag) });
      setStatus(t.done);
    } catch (e) {
      if (ac.signal.aborted || (e as Error)?.name === 'AbortError') { setStatus(t.cancelled); return; }
      const msg = (e as Error)?.message || String(e);
      console.error('dockerfile-build:', e);
      lines.push(msg); partial = '';
      setLog(lines.join('\n'));
      setError(t.fail(thrownKind(msg, engineUp)));
    } finally {
      if (abort.current === ac) abort.current = null;
      setRunning(false); setWorking(false);
    }
  };

  const save = async (bytes: Uint8Array, name: string) => {
    try { await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/x-tar' }), name); }
    catch (e) { if ((e as Error)?.name !== 'AbortError') setError((e as Error).message || String(e)); }
  };

  const registries = Object.keys(REGISTRIES);
  const ctxLabel = ctx.kind === 'files' ? t.contextFiles(ctx.files.length) : ctx.kind === 'archive' ? t.contextArchive(ctx.file.name) : t.contextNone;

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="dockerfile-build" />
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="space-y-2 border-2 border-border bg-surface p-3 text-sm" data-testid="dfb-ack-panel">
        <p className="font-bold">{t.ackTitle}</p>
        <p>{t.ackWhat}</p>
        <p>{t.ackAllowlist}</p>
        <p>{t.ackPrivacy}</p>
        <p>{t.ackCache}</p>
        <button type="button" onClick={() => setShowHosts(s => !s)} aria-expanded={showHosts} data-testid="dfb-hosts-toggle" className="text-xs font-bold underline decoration-2 underline-offset-2">
          {showHosts ? t.hideHosts : t.showHosts}
        </button>
        {showHosts && (
          <div className="space-y-1 text-xs" data-testid="dfb-hosts">
            <p className="font-bold">{t.hostsRegistries}</p>
            <p className="break-words font-mono">{registries.join(', ')}</p>
            <p className="font-bold">{t.hostsRuns}</p>
            <p className="break-words font-mono">{RUN_HOSTS.join(', ')}</p>
          </div>
        )}
        <label className="flex items-center gap-2 font-bold">
          <input type="checkbox" checked={ack} onChange={e => changeAck(e.target.checked)} data-testid="dfb-ack" className="h-4 w-4" />
          {t.ackLabel}
        </label>
      </div>

      <div className="space-y-3 border-2 border-border p-3">
        <label className="block space-y-1 text-sm font-bold">
          <span className="block">{t.dockerfile}</span>
          <textarea value={dockerfile} onChange={e => setDockerfile(e.target.value)} disabled={running} rows={8} spellCheck={false} data-testid="dfb-dockerfile" className={`${field} font-mono`} />
        </label>

        <div className="space-y-2">
          <p className="text-sm font-bold">{t.context}</p>
          <Dropzone onDrop={onContext}><p className="text-sm">{t.contextDrop}</p></Dropzone>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <label className="cursor-pointer border-2 border-border px-3 py-1.5 text-xs font-bold uppercase">
              {t.contextFolder}
              <input type="file" className="hidden" data-testid="dfb-folder" disabled={running}
                {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                onChange={e => { onContext(e.target.files ? Array.from(e.target.files) : []); e.target.value = ''; }} />
            </label>
            <span data-testid="dfb-context">{ctxLabel}</span>
            {ctx.kind !== 'none' && <Button variant="secondary" onClick={() => setCtx({ kind: 'none' })} disabled={running}>{t.contextClear}</Button>}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.platform}</span>
            <select value={platform} onChange={e => setPlatform(e.target.value as Platform)} disabled={running} data-testid="dfb-platform" className={field}>
              {PLATFORMS.map(p => <option key={p} value={p}>{t.platformLabel(p)}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.tag}</span>
            <input value={tag} onChange={e => setTag(e.target.value)} disabled={running} placeholder="gwt-build:latest" autoComplete="off" spellCheck={false} data-testid="dfb-tag" className={field} />
            <span className="block text-xs font-normal text-muted-foreground">{t.tagHelp}</span>
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.buildArgs}</span>
            <textarea value={args} onChange={e => setArgs(e.target.value)} disabled={running} rows={3} placeholder="VERSION=1.0" spellCheck={false} data-testid="dfb-args" className={`${field} font-mono`} />
            <span className="block text-xs font-normal text-muted-foreground">{t.buildArgsHelp}</span>
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span className="block">{t.target}</span>
            <input value={target} onChange={e => setTarget(e.target.value)} disabled={running} autoComplete="off" spellCheck={false} data-testid="dfb-target" className={field} />
            <span className="block text-xs font-normal text-muted-foreground">{t.targetHelp}</span>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={build} disabled={!ack || running || blocked} data-testid="dfb-run"><Container className="h-4 w-4" aria-hidden="true" /> {t.build}</Button>
          {running && <Button variant="secondary" onClick={() => abort.current?.abort()} data-testid="dfb-cancel"><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>}
        </div>

        {running && (
          !working && pct !== null && progress?.phase === 'image'
            ? <ProgressBar percent={pct} label={t.downloading(Math.round(pct))} />
            : <p className="text-sm font-bold uppercase tracking-wide">{working ? t.building : t.starting}</p>
        )}
      </div>

      <p role="status" aria-live="polite" data-testid="dfb-status" className="text-sm">{status}</p>

      {error && <Alert variant="error"><p data-testid="dfb-error">{error}</p></Alert>}

      {log && (
        <div className="space-y-1">
          <p className="text-sm font-bold">{t.log}</p>
          <pre ref={logEl} data-testid="dfb-log" className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-2 border-border bg-surface p-2 font-mono text-xs">{log}</pre>
        </div>
      )}

      {made && (
        <div className="space-y-3 border-2 border-border p-3" data-testid="dfb-result">
          <p className="font-bold">{t.resultTitle}: <code className="font-mono text-xs">{made.tag}</code></p>
          <dl className="grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
            <dt className="font-bold">{t.size}</dt><dd data-testid="dfb-size">{fmtSize(made.size)}</dd>
            <dt className="font-bold">{t.arch}</dt><dd data-testid="dfb-arch">{made.arch}</dd>
            <dt className="font-bold">{t.digest}</dt><dd className="break-all font-mono text-xs" data-testid="dfb-digest">{made.digest}</dd>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => save(made.docker, `${made.base}.tar`)} data-testid="dfb-dl-docker"><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadDocker(`${made.base}.tar`)}</Button>
            <Button variant="secondary" onClick={() => save(made.oci, `${made.base}.oci.tar`)} data-testid="dfb-dl-oci"><Download className="h-4 w-4" aria-hidden="true" /> {t.downloadOci(`${made.base}.oci.tar`)}</Button>
          </div>
          <div className="space-y-1 text-sm">
            <p>{t.loadHint}</p>
            <code className="block break-all bg-surface p-2 font-mono text-xs" data-testid="dfb-load">docker load -i {made.base}.tar</code>
            <CopyButton value={`docker load -i ${made.base}.tar`} label={t.copy} />
          </div>
        </div>
      )}

      {made && !running && <RunPanel lang={lang} imageTar={made.docker} tag={made.tag} arch={made.arch} teardownRef={runTeardown} />}
    </div>
  );
}
