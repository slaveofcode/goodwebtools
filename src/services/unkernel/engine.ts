/**
 * Browser Linux engine (unkernel: Linux compiled to wasm). Lazy-loaded; one VM per
 * page and option set. The VM never has a network device. Inputs/outputs go through
 * an in-memory file system mounted at /mnt/io.
 */
import { UNKERNEL_IMAGE } from './image';
import { stderrTail } from './engine.lib';

export type EngineProgress = { phase: 'kernel' | 'boot' | 'image'; loaded: number; total?: number };

export interface RunIO {
  /** Input files, written to /mnt/io/<name>. */
  files?: Record<string, Uint8Array>;
  /** Names (relative to /mnt/io) to read back after the run, when they exist. */
  outputs?: string[];
  input?: string;
  signal?: AbortSignal;
  /** Defaults to /mnt/io. */
  cwd?: string;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  files: Record<string, Uint8Array>;
}

/** An interactive shell on a pty. */
export interface ShellSession {
  output: ReadableStream<Uint8Array>;
  write(data: Uint8Array | string): Promise<void>;
  resize(cols: number, rows: number): void;
  close(): Promise<void>;
}

export interface UnkernelEngine {
  run(cmd: string, args: string[], io?: RunIO): Promise<RunResult>;
  spawnShell(): ShellSession;
  /** The underlying unkernel KernelHandle (untyped to keep the SDK out of consumers). */
  vm: unknown;
  stop(): Promise<void>;
}

export interface EngineOptions {
  serial?: boolean;
  usb?: boolean;
  onProgress?: (p: EngineProgress) => void;
}

export class UnkernelRunError extends Error {
  exitCode: number;
  stderrTail: string;
  constructor(exitCode: number, stderr: string) {
    const tail = stderrTail(stderr);
    super(`Command failed with exit code ${exitCode}${tail ? `: ${tail}` : ''}`);
    this.name = 'UnkernelRunError';
    this.exitCode = exitCode;
    this.stderrTail = tail;
  }
}

/** Like `engine.run` but throws UnkernelRunError when the exit code is not 0. */
export async function runOrThrow(engine: UnkernelEngine, cmd: string, args: string[], io?: RunIO): Promise<RunResult> {
  const r = await engine.run(cmd, args, io);
  if (r.exitCode !== 0) throw new UnkernelRunError(r.exitCode, r.stderr);
  return r;
}

let supportCache: Promise<{ ok: true } | { ok: false; reason: string }> | null = null;

export function unkernelSupport(): Promise<{ ok: true } | { ok: false; reason: string }> {
  supportCache ??= (async () => {
    try {
      const { checkSupport } = await import('unkernel/web');
      const r = await checkSupport();
      return r.ok ? { ok: true as const } : { ok: false as const, reason: r.problems.join('; ') || 'Unsupported browser' };
    } catch (e) {
      return { ok: false as const, reason: (e as Error).message || 'Unsupported browser' };
    }
  })();
  return supportCache;
}

const engines = new Map<string, Promise<UnkernelEngine>>();
let hideHooked = false;

function hookPageHide() {
  if (hideHooked || typeof window === 'undefined') return;
  hideHooked = true;
  window.addEventListener('pagehide', () => {
    const all = [...engines.values()];
    engines.clear();
    for (const p of all) p.then((e) => e.stop()).catch(() => {});
  });
}

interface E2EWindow { __E2E_UNKERNEL__?: import('./fake').FakeRule[]; __gwtUnkernelSelfTest?: () => Promise<RunResult> }

export function getEngine(opts: EngineOptions = {}): Promise<UnkernelEngine> {
  // E2E hook: a scripted engine injected by Playwright. Behind import.meta.env.DEV so
  // it is tree-shaken from production.
  if (import.meta.env.DEV) {
    const rules = (window as unknown as E2EWindow).__E2E_UNKERNEL__;
    if (rules) return import('./fake').then(({ createFakeEngine }) => createFakeEngine(rules));
  }
  const key = `${opts.serial ? 's' : ''}${opts.usb ? 'u' : ''}`;
  let p = engines.get(key);
  if (!p) {
    p = boot(opts, () => { if (engines.get(key) === p) engines.delete(key); });
    engines.set(key, p);
    // A failed boot must not poison later attempts.
    p.catch(() => { if (engines.get(key) === p) engines.delete(key); });
    hookPageHide();
  }
  return p;
}

async function boot(opts: EngineOptions, reset: () => void): Promise<UnkernelEngine> {
  const { createKernel, MemoryFs } = await import('unkernel/web');
  const memFs = new MemoryFs();
  const vm = await createKernel({
    distro: UNKERNEL_IMAGE,
    worker: self.crossOriginIsolated,
    mounts: { '/mnt/io': memFs },
    serial: opts.serial,
    usb: opts.usb,
    onProgress: (p) => {
      if (!opts.onProgress) return;
      if (p.stage === 'download') {
        opts.onProgress({ phase: p.what === 'kernel' ? 'kernel' : 'image', loaded: p.loaded, total: p.total || undefined });
      } else {
        opts.onProgress({ phase: 'boot', loaded: 0 });
      }
    },
  });

  let queue: Promise<unknown> = Promise.resolve();
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    reset();
    try { await vm.stop(); } catch { /* already gone */ }
  };

  const runOnce = async (cmd: string, args: string[], io: RunIO = {}): Promise<RunResult> => {
    if (io.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    for (const name of memFs.list('/')) memFs.rm('/' + name, { recursive: true, force: true });
    for (const [name, bytes] of Object.entries(io.files ?? {})) memFs.writeFile('/' + name, bytes);

    let aborted = false;
    const onAbort = () => { aborted = true; void stop(); };
    io.signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const r = await vm.exec(cmd, args, { input: io.input, encoding: 'utf8', cwd: io.cwd ?? '/mnt/io' });
      if (aborted) throw new DOMException('Aborted', 'AbortError');
      const files: Record<string, Uint8Array> = {};
      for (const name of io.outputs ?? []) if (memFs.exists('/' + name)) files[name] = memFs.readFile('/' + name);
      return { stdout: r.stdout, stderr: r.stderr, exitCode: r.exitCode ?? -1, files };
    } catch (e) {
      if (aborted) throw new DOMException('Aborted', 'AbortError');
      throw e;
    } finally {
      io.signal?.removeEventListener('abort', onAbort);
      if (!stopped) for (const name of memFs.list('/')) memFs.rm('/' + name, { recursive: true, force: true });
    }
  };

  const run: UnkernelEngine['run'] = (cmd, args, io) => {
    // The guest share is one directory, so runs are serialized.
    const next = queue.then(() => runOnce(cmd, args, io), () => runOnce(cmd, args, io));
    queue = next.catch(() => {});
    return next;
  };

  const spawnShell = (): ShellSession => {
    const ptyP = vm.spawn(undefined, undefined, { cwd: '/mnt/io' });
    const output = new ReadableStream<Uint8Array>({
      async start(ctl) {
        try {
          const reader = (await ptyP).output.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            ctl.enqueue(value);
          }
          ctl.close();
        } catch (e) { ctl.error(e); }
      },
    });
    return {
      output,
      write: async (d) => (await ptyP).write(d),
      resize: (c, r) => { void ptyP.then((p) => p.resize(c, r)); },
      close: async () => { await (await ptyP).close(); },
    };
  };

  return { run, spawnShell, vm, stop };
}

// DEV-only: lets Playwright boot the real kernel and run a command (tree-shaken from production).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as E2EWindow).__gwtUnkernelSelfTest = async () => (await getEngine()).run('uname', ['-a']);
}
