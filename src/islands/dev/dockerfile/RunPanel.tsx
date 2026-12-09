import { createContext, useCallback, useContext, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Play, RotateCcw, Square, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import type { UnkernelEngine } from '@/services/unkernel/engine';
import { DOCKERFILE_COPY, type RunCopy } from '@/tools/dev/dockerfile.copy';
import {
  inspectArgv, loadArgv, parseInspect, parseLoad, runErrorKind, stopArgv, type ImageConfig, type RunErrorKind,
} from '@/tools/dev/dockerrun.lib';
import type { Lang } from '@/i18n/config';
import { RunTab } from './RunTab';
import { FilesTab } from './FilesTab';
import { InspectTab } from './InspectTab';

export interface Container { arch: string; config: ImageConfig | null; raw: string }
type Tab = 'run' | 'terminal' | 'server' | 'files' | 'inspect';
const TABS: Tab[] = ['run', 'terminal', 'server', 'files', 'inspect'];

/** What the tabs share: the container, the one-action-at-a-time queue, and the panel's error line. */
export interface RunContextValue {
  lang: Lang;
  t: RunCopy;
  container: Container | null;
  busy: boolean;
  /**
   * Runs one action on the engine: sets busy (the panel's Cancel aborts `signal`) and
   * clears the error line. Undefined when another action is running, or this one was
   * cancelled or threw (the error line then says why).
   */
  runQueued<T>(fn: (engine: UnkernelEngine, signal: AbortSignal) => Promise<T>): Promise<T | undefined>;
  getEngine(): Promise<UnkernelEngine>;
  showError(text: string): void;
  /** The copy for a run.sh failure (its GWT-ERROR line), or null for a program's own exit code. */
  failText(stderr: string, exitCode: number): string | null;
  /** A pty session to close on stop, reset or a new build. Returns the unregister function. */
  registerSession(close: () => Promise<void>): () => void;
}

const RunContext = createContext<RunContextValue | null>(null);
export function useRun(): RunContextValue {
  const v = useContext(RunContext);
  if (!v) throw new Error('useRun outside RunPanel');
  return v;
}

const errorCopy = (t: RunCopy, k: RunErrorKind): string => ({
  'no-container': t.noContainer, 'no-shell': t.noShell, 'no-default-command': t.noDefaultCommand,
  'path-refused': t.pathRefused, 'url-refused': t.urlRefused, engine: t.engine,
})[k];

const loadEngine = async () => {
  const { getEngine } = await import('@/services/unkernel/engine');
  return getEngine({ profile: 'docker' });
};

export interface RunPanelProps {
  lang: Lang;
  imageTar: Uint8Array;
  tag: string;
  arch: string;
  /** Set to this panel's teardown (stop the container, close sessions); the page awaits it before a new build. */
  teardownRef: MutableRefObject<(() => Promise<void>) | null>;
  /** Extra tabs' content (Task 5: terminal and server), keyed by tab. */
  extraTabs?: Partial<Record<'terminal' | 'server', JSX.Element>>;
}

export default function RunPanel({ lang, imageTar, tag, arch, teardownRef, extraTabs }: RunPanelProps) {
  const t = (DOCKERFILE_COPY[lang] ?? DOCKERFILE_COPY.en).run;
  const [container, setContainer] = useState<Container | null>(null);
  const [starting, setStarting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('run');
  const [visited, setVisited] = useState<Set<Tab>>(new Set(['run']));
  const busyRef = useRef(false);
  const abort = useRef<AbortController | null>(null);
  /** True once a load ran: the guest may have a gwt-run to stop. */
  const loaded = useRef(false);
  const sessions = useRef(new Set<() => Promise<void>>());

  const closeSessions = async () => {
    const all = [...sessions.current];
    sessions.current.clear();
    await Promise.all(all.map(c => c().catch(() => { /* already gone */ })));
  };

  const runQueued = useCallback(async <T,>(fn: (engine: UnkernelEngine, signal: AbortSignal) => Promise<T>): Promise<T | undefined> => {
    if (busyRef.current) { setError(t.busy); return undefined; }
    const ac = new AbortController();
    abort.current = ac;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const engine = await loadEngine();
      if (ac.signal.aborted) return undefined;
      return await fn(engine, ac.signal);
    } catch (e) {
      if (!ac.signal.aborted && (e as Error)?.name !== 'AbortError') {
        console.error('dockerfile-run:', e);
        setError(`${t.engine} (${(e as Error)?.message || String(e)})`);
      }
      return undefined;
    } finally {
      if (abort.current === ac) abort.current = null;
      busyRef.current = false;
      setBusy(false);
    }
  }, [t]);

  const failText = useCallback((stderr: string, exitCode: number) => {
    const k = runErrorKind(stderr, exitCode);
    return k ? errorCopy(t, k) : null;
  }, [t]);

  const registerSession = useCallback((close: () => Promise<void>) => {
    sessions.current.add(close);
    return () => { sessions.current.delete(close); };
  }, []);

  const start = async () => {
    setStarting(true);
    await closeSessions();
    const ok = await runQueued(async (engine, signal) => {
      loaded.current = true;
      const r = await engine.run('sh', loadArgv('image.tar', tag), { files: { 'image.tar': imageTar }, signal });
      const l = r.exitCode === 0 ? parseLoad(r.stdout) : null;
      if (!l) { setError(failText(r.stderr, r.exitCode) ?? t.engine); return false; }
      const i = await engine.run('sh', inspectArgv(), { signal });
      const config = i.exitCode === 0 ? parseInspect(i.stdout) : null;
      let raw = '';
      try { raw = JSON.stringify(JSON.parse(i.stdout.trim().split('\n').reverse().find(x => x.startsWith('GWT-INSPECT '))?.slice(12) ?? 'null'), null, 2); } catch { raw = i.stdout; }
      setContainer({ arch: l.arch, config, raw });
      return true;
    });
    setStarting(false);
    if (ok) { setTab('run'); setVisited(new Set(['run'])); }
  };

  const stopContainer = async (engine: UnkernelEngine) => {
    await closeSessions();
    await engine.run('sh', stopArgv());
    loaded.current = false;
    setContainer(null);
  };

  const stop = () => runQueued(engine => stopContainer(engine));

  // The page awaits this before a new build: build.sh removes every container, so the
  // container's processes and sessions go first.
  useEffect(() => {
    teardownRef.current = async () => {
      abort.current?.abort();
      await closeSessions();
      if (loaded.current) {
        try { await stopContainer(await loadEngine()); } catch { /* the build starts over anyway */ }
      }
      setContainer(null);
    };
    return () => { teardownRef.current = null; };
  });
  useEffect(() => () => { abort.current?.abort(); void closeSessions(); }, []);

  const shownArch = container?.arch ?? arch;
  const ctx: RunContextValue = {
    lang, t, container, busy, runQueued, getEngine: loadEngine, showError: setError, failText, registerSession,
  };
  const label: Record<Tab, string> = { run: t.tabRun, terminal: t.tabTerminal, server: t.tabServer, files: t.tabFiles, inspect: t.tabInspect };
  const open = (k: Tab) => { setTab(k); setVisited(v => (v.has(k) ? v : new Set(v).add(k))); };

  return (
    <RunContext.Provider value={ctx}>
      <section className="space-y-3 border-2 border-border p-3" data-testid="dfr-panel" aria-label={t.runTitle}>
        <h2 className="font-bold">{t.runTitle}</h2>
        <p className="text-sm text-muted-foreground">{t.runIntro}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
          {shownArch !== 'arm64' && <li>{t.emulated(shownArch)}</li>}
          <li>{t.relayOnly}</li>
          <li>{t.onlyLocal}</li>
        </ul>
        <div className="flex flex-wrap gap-2">
          {!container
            ? <Button onClick={start} disabled={busy} data-testid="dfr-start"><Play className="h-4 w-4" aria-hidden="true" /> {t.startContainer}</Button>
            : <>
                <Button variant="secondary" onClick={start} disabled={busy} data-testid="dfr-reset"><RotateCcw className="h-4 w-4" aria-hidden="true" /> {t.reset}</Button>
                <Button variant="secondary" onClick={stop} disabled={busy} data-testid="dfr-stop"><Square className="h-4 w-4" aria-hidden="true" /> {t.stop}</Button>
              </>}
          {busy && <Button variant="secondary" onClick={() => abort.current?.abort()} data-testid="dfr-cancel"><X className="h-4 w-4" aria-hidden="true" /> {t.cancel}</Button>}
        </div>
        {starting && <p className="text-sm font-bold uppercase tracking-wide" role="status">{t.starting}</p>}
        {error && <Alert variant="error"><p data-testid="dfr-error">{error}</p></Alert>}

        {container && (
          <div className="space-y-3">
            <div role="tablist" className="flex flex-wrap gap-1 border-b-2 border-border">
              {TABS.map(k => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => open(k)} data-testid={`dfr-tab-${k}`}
                  className={`border-2 border-b-0 px-3 py-1.5 text-xs font-bold uppercase ${tab === k ? 'border-border bg-accent text-accent-foreground' : 'border-transparent'}`}>
                  {label[k]}
                </button>
              ))}
            </div>
            {/* Visited tabs stay mounted (hidden), so a terminal or server survives a tab switch. */}
            {TABS.filter(k => visited.has(k)).map(k => (
              <div key={k} role="tabpanel" hidden={tab !== k}>
                {k === 'run' && <RunTab />}
                {k === 'files' && <FilesTab />}
                {k === 'inspect' && <InspectTab />}
                {(k === 'terminal' || k === 'server') && (extraTabs?.[k] ?? null)}
              </div>
            ))}
          </div>
        )}
      </section>
    </RunContext.Provider>
  );
}
