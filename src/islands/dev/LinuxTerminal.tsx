import { useEffect, useRef, useState } from 'react';
import { Download, Play, RotateCcw, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { UnkernelInfo } from '@/components/unkernel/UnkernelInfo';
import { useUnkernelSupport } from '@/components/unkernel/useSupport';
import { downloadService } from '@/services/download.service';
import { checkInputSize, uniqueNames } from '@/services/unkernel/engine.lib';
import type { EngineProgress, ShellSession, UnkernelEngine } from '@/services/unkernel/engine';
import { isMobileDevice } from '@/tools/media/run-media.lib';
import {
  DEFAULT_NETWORK, NETWORKS, NETWORK_STORAGE_KEY, PACKAGE_SOURCES, PROGRAMS, TERMINAL_COPY, bootPercent,
  RENDERERS, RENDERER_STORAGE_KEY, needsBlockedHint, needsOfflineHint, networkProfile, storedNetwork, storedRenderer,
  type TerminalNetwork, type TerminalRenderer,
} from '@/tools/dev/linux-terminal.lib';
import type { TerminalView } from './terminal-view';
import type { Lang } from '@/i18n/config';

type Phase = 'idle' | 'booting' | 'ready' | 'ended' | 'error';

interface Session {
  engine: UnkernelEngine;
  shell: ShellSession;
  dispose: () => void;
}

export default function LinuxTerminal({ lang = 'en' }: { lang?: Lang }) {
  const t = TERMINAL_COPY[lang] ?? TERMINAL_COPY.en;
  const support = useUnkernelSupport();
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState<EngineProgress | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [files, setFiles] = useState<string[] | null>(null);
  const [net, setNet] = useState<TerminalNetwork>(DEFAULT_NETWORK);
  /** The network the next start boots with (read inside start, which outlives renders). */
  const netRef = useRef<TerminalNetwork>(DEFAULT_NETWORK);
  const [renderer, setRenderer] = useState<TerminalRenderer>('xterm');
  const rendererRef = useRef<TerminalRenderer>('xterm');

  const hostRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const downloadWrap = useRef<HTMLDivElement>(null);
  const term = useRef<TerminalView | null>(null);
  const session = useRef<Session | null>(null);
  /** Bumped by every start/reset/unmount so stale boots and output pumps stop. */
  const gen = useRef(0);
  /** The generation of the start still waiting for its engine, if any. */
  const booting = useRef<number | null>(null);
  /** Cancels the wait for the engine (and the boot itself when nobody else waits). */
  const bootAbort = useRef<AbortController | null>(null);

  /** The terminal, or null when this start went stale or the island unmounted meanwhile. */
  const ensureTerminal = async (id: number) => {
    if (term.current?.renderer === rendererRef.current) return term.current;
    term.current?.dispose();
    term.current = null;
    const host = hostRef.current;
    if (!host) return null;
    const { createTerminalView } = await import('./terminal-view');
    const stale = () => id !== gen.current || hostRef.current !== host;
    if (stale()) return null;
    const view = await createTerminalView(rendererRef.current, host, t.terminal, stale);
    if (!view) return null;
    if (stale()) { view.dispose(); return null; }
    term.current = view;
    if (import.meta.env.DEV) (window as unknown as { __GWT_TERMINAL_TEXT__?: () => string }).__GWT_TERMINAL_TEXT__ = () => term.current?.text() ?? '';
    return view;
  };

  const start = async () => {
    const id = ++gen.current;
    setPhase('booting'); setError(''); setStatus(''); setProgress(null); setFiles(null);
    booting.current = id;
    try {
      const terminal = await ensureTerminal(id);
      if (!terminal) return;
      const xt = terminal.term;
      const { getEngine } = await import('@/services/unkernel/engine');
      bootAbort.current?.abort();
      const ac = new AbortController();
      bootAbort.current = ac;
      const n = netRef.current;
      const engine = await getEngine({ profile: networkProfile(n), signal: ac.signal, onProgress: p => { if (id === gen.current) setProgress(p); } });
      if (id !== gen.current) {
        // Abandoned (unmount or reset) mid-boot: stop the VM unless a newer start
        // waits for, or already runs on, the same cached engine.
        const newerBooting = booting.current !== null && booting.current > id;
        if (!newerBooting && session.current?.engine !== engine) void engine.stop().catch(() => {});
        return;
      }
      const shell = engine.spawnShell({ cols: xt.cols, rows: xt.rows });
      const subs = [
        xt.onData(d => { void shell.write(d).catch(() => {}); }),
        xt.onResize(({ cols, rows }) => shell.resize(cols, rows)),
      ];
      session.current = { engine, shell, dispose: () => subs.forEach(s => s.dispose()) };
      // Say up front what the network allows, and once more when a command runs into its limit.
      const note = (text: string) => xt.write(`\x1b[2m${text}\x1b[0m\r\n`);
      note(t.net[n].banner);
      const hintFor = n === 'off' ? needsOfflineHint : needsBlockedHint;
      const hintText = n === 'off' ? t.offlineHint : n === 'packages' ? t.blockedHint : t.webBlockedHint;
      void (async () => {
        const reader = shell.output.getReader();
        const dec = new TextDecoder();
        let recent = '';
        let hinted = false;
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done || id !== gen.current) break;
            xt.write(value);
            if (hinted) continue;
            recent = (recent + dec.decode(value, { stream: true })).slice(-400);
            if (hintFor(recent)) { hinted = true; xt.write('\r\n'); note(hintText); }
          }
        } catch { /* the pty went away; treated like an exit */ }
        if (id === gen.current) setPhase('ended');
      })();
      setPhase('ready');
      xt.focus();
    } catch (e) {
      if (id !== gen.current) return;
      setError(t.failed((e as Error).message || String(e)));
      setPhase('error');
    } finally {
      if (booting.current === id) booting.current = null;
    }
  };

  const teardown = async () => {
    gen.current++;
    bootAbort.current?.abort();
    bootAbort.current = null;
    const s = session.current;
    session.current = null;
    if (!s) return;
    s.dispose();
    await s.shell.close().catch(() => {});
    await s.engine.stop().catch(() => {});
  };

  const reset = async () => {
    await teardown();
    term.current?.term.reset();
    await start();
  };

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(NETWORK_STORAGE_KEY); } catch { /* storage blocked */ }
    const n = storedNetwork(saved);
    netRef.current = n;
    setNet(n);
    let savedRenderer: string | null = null;
    try { savedRenderer = localStorage.getItem(RENDERER_STORAGE_KEY); } catch { /* storage blocked */ }
    const r = storedRenderer(savedRenderer);
    rendererRef.current = r;
    setRenderer(r);
  }, []);

  /** Switch the network; a running (or booting) Linux restarts with it. */
  const chooseNetwork = (n: TerminalNetwork) => {
    if (n === netRef.current) return;
    netRef.current = n;
    setNet(n);
    if (n !== 'web') { try { localStorage.setItem(NETWORK_STORAGE_KEY, n); } catch { /* storage blocked */ } }
    if (phase !== 'idle') void reset();
  };

  /** Switch the renderer; a running Linux restarts in the new terminal. */
  const chooseRenderer = (r: TerminalRenderer) => {
    if (r === rendererRef.current) return;
    rendererRef.current = r;
    setRenderer(r);
    try { localStorage.setItem(RENDERER_STORAGE_KEY, r); } catch { /* storage blocked */ }
    if (phase !== 'idle') void reset();
  };

  const typeCommand = (command: string) => {
    const s = session.current;
    if (!s) return;
    void s.shell.write(command + '\r').catch(() => {});
    term.current?.term.focus();
  };

  useEffect(() => () => {
    void teardown();
    term.current?.dispose();
    term.current = null;
  }, []);

  const onUpload = async (list: FileList | null) => {
    const s = session.current;
    if (!s || !list?.length) return;
    const picked = [...list];
    const tooBig = checkInputSize(picked.reduce((n, f) => n + f.size, 0), isMobileDevice(), lang);
    if (tooBig) { setStatus(tooBig); return; }
    const names = uniqueNames(picked.map(f => f.name));
    for (let i = 0; i < picked.length; i++) s.engine.putFile(names[i], new Uint8Array(await picked[i].arrayBuffer()));
    setStatus(t.uploaded(names.join(', ')));
    term.current?.term.focus();
  };

  const toggleDownloads = () => {
    const s = session.current;
    setFiles(f => (f || !s ? null : s.engine.listFiles()));
  };

  const focusDownload = () => downloadWrap.current?.querySelector('button')?.focus();

  const download = async (name: string) => {
    const s = session.current;
    if (!s) return;
    setFiles(null);
    try {
      const bytes = s.engine.readFile(name);
      await downloadService.download(new Blob([bytes as BlobPart]), name.split('/').pop() || name);
    } catch (e) {
      setStatus((e as Error).message || String(e));
    }
    focusDownload();
  };

  const alive = phase === 'ready' || phase === 'ended';
  const pct = progress ? bootPercent(progress) : null;
  const blocked = support !== null && !support.ok;

  return (
    <div className="space-y-4">
      <UnkernelInfo lang={lang} toolId="linux-terminal" />
      <div className="grid gap-3 md:grid-cols-2">
      <fieldset className="space-y-2 border-2 border-border p-3" data-testid="terminal-network">
        <legend className="px-1 text-sm font-bold">{t.network}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {NETWORKS.map(n => (
            <label key={n} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="terminal-network" value={n} checked={net === n}
                disabled={phase === 'booting'} onChange={() => chooseNetwork(n)} />
              {t.net[n].label}
            </label>
          ))}
        </div>
        {net === 'web' && <p className="border-l-4 border-accent pl-2 text-sm" role="note">{t.webWarning}</p>}
      </fieldset>

      <fieldset className="space-y-2 border-2 border-border p-3" data-testid="terminal-renderer">
        <legend className="px-1 text-sm font-bold">{t.renderer}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {RENDERERS.map(r => (
            <label key={r} className="inline-flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="terminal-renderer" value={r} checked={renderer === r}
                disabled={phase === 'booting'} onChange={() => chooseRenderer(r)} />
              {t.rendererName[r]}
            </label>
          ))}
        </div>
        <p className="text-xs opacity-70">{t.rendererHelp}</p>
      </fieldset>
      </div>

      <div className="space-y-1 text-sm">
        <p>{t.net[net].notice}</p>
        <p className="font-bold">{t.programs}:</p>
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs opacity-80" data-testid="programs">
          {PROGRAMS.map(p => <li key={p.name}>{p.name}</li>)}
        </ul>
      </div>

      <div role="toolbar" aria-label={t.toolbar} className="flex flex-wrap items-start gap-2">
        <Button variant="secondary" disabled={!alive} onClick={() => fileInput.current?.click()} aria-label={t.uploadLabel} title={t.uploadLabel}>
          <Upload className="h-4 w-4" aria-hidden="true" />{t.upload}
        </Button>
        <input ref={fileInput} type="file" multiple className="hidden" tabIndex={-1} aria-hidden="true"
          data-testid="terminal-upload" onChange={e => { void onUpload(e.target.files); e.target.value = ''; }} />
        <div className="relative" ref={downloadWrap}
          onKeyDown={e => { if (e.key === 'Escape' && files !== null) { setFiles(null); focusDownload(); } }}>
          <Button variant="secondary" disabled={!alive} onClick={toggleDownloads}
            aria-label={t.downloadLabel} title={t.downloadLabel} aria-expanded={files !== null} aria-controls="terminal-files">
            <Download className="h-4 w-4" aria-hidden="true" />{t.download}
          </Button>
          {files !== null && (
            <div id="terminal-files" className="absolute left-0 z-10 mt-1 max-h-64 min-w-56 overflow-auto border-2 border-border bg-surface p-1 shadow-brutal-sm">
              {files.length === 0
                ? <p className="p-2 text-sm">{t.noFiles}</p>
                : <ul>{files.map(f => (
                  <li key={f}>
                    <button type="button" className="block w-full px-2 py-1 text-left font-mono text-sm hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                      aria-label={t.downloadOne(f)} onClick={() => { void download(f); }}>{f}</button>
                  </li>
                ))}</ul>}
            </div>
          )}
        </div>
        <Button variant="secondary" disabled={!alive && phase !== 'error'} onClick={() => { void reset(); }} aria-label={t.resetLabel} title={t.resetLabel}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />{t.reset}
        </Button>
      </div>

      {net !== 'off' && (
        <div className="space-y-1">
          <div role="group" aria-label={t.sources} className="flex flex-wrap gap-2">
            {PACKAGE_SOURCES.map(src => (
              <Button key={src.id} variant="secondary" disabled={phase !== 'ready'} title={src.command}
                onClick={() => typeCommand(src.command)}>{t.source[src.id]}</Button>
            ))}
          </div>
          <p className="text-xs opacity-70">{t.sourcesHelp}</p>
        </div>
      )}

      <div className="relative h-[60vh] min-h-[320px] border-2 border-border bg-black p-2" role="region" aria-label={t.terminal}>
        <div ref={hostRef} className="h-full w-full" data-testid="terminal" />
        {phase !== 'ready' && phase !== 'ended' && (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            {phase === 'booting' ? (
              <div className="w-full max-w-sm text-white">
                {pct !== null && progress
                  ? <ProgressBar percent={pct} label={t.phase[progress.phase]} />
                  : <p role="status" className="text-center text-sm font-bold uppercase tracking-wide">{t.phase[progress?.phase ?? 'kernel']}</p>}
              </div>
            ) : (
              <Button onClick={() => { void start(); }} disabled={blocked}>
                <Play className="h-4 w-4" aria-hidden="true" />{t.start}
              </Button>
            )}
          </div>
        )}
      </div>

      {error && <Alert variant="error">{error}</Alert>}
      <p role="status" aria-live="polite" className="text-sm" data-testid="terminal-status">
        {phase === 'ended' ? t.ended : status}
      </p>
      <p className="text-xs opacity-70">{t.hint}</p>
    </div>
  );
}
