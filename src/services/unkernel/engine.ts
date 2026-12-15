/**
 * Browser Linux engine (unkernel: Linux compiled to wasm). Lazy-loaded; one VM per
 * page and option set. The default profile has no network device; the `docker` profile
 * has only the build relay network. Inputs/outputs go through an in-memory file system
 * mounted at /mnt/io.
 */
import { engineKey, parseEngineKey, profileIsRoot, keepEngineOnSwap, profileKernelOptions, shellSpawnOptions, type EngineProfile, quickSupport, stderrTail, walkFiles, anySignal, type SupportResult } from './engine.lib';
import { abortError, createEnginePool } from './pool';
import { createRunner, isRunPath, type RunnerVm } from './runner';

export type EngineProgress = { phase: 'kernel' | 'boot' | 'image'; loaded: number; total?: number };

/**
 * One command's files. Each run gets its own fresh working directory under /mnt/io
 * (never reused, removed afterwards), so pass and read files by relative name, never
 * as /mnt/io/<name>.
 */
export interface RunIO {
  /** Input files, written to the run's working directory under these (relative) names. */
  files?: Record<string, Uint8Array>;
  /** Names (relative to the run's working directory) to read back after the run, when they exist. */
  outputs?: string[];
  /**
   * A directory in the run's working directory: after the run, every regular file in it
   * (recursively) is returned in `files`, keyed by its path relative to it (e.g. `sub/a.txt`).
   */
  outputDir?: string;
  input?: string;
  signal?: AbortSignal;
  /**
   * Defaults to the run's working directory. A relative path is resolved inside it; an
   * absolute one is used as is (inputs and outputs still live in the run directory).
   */
  cwd?: string;
  /** Called with output (stdout and stderr, in arrival order) while the program runs. `input` is ignored then. */
  onOutput?: (chunk: string) => void;
  /**
   * Keep at most this many characters of each of stdout and stderr: past it the program
   * is killed and the result has `truncated: true`. Runs on pipes, so `input` is ignored.
   */
  maxOutput?: number;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  files: Record<string, Uint8Array>;
  /** Set when `maxOutput` cut the output off (the program was killed). */
  truncated?: boolean;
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
  /** Root's login shell on a pty, started in /mnt/io. */
  spawnShell(size?: { cols: number; rows: number }): ShellSession;
  /**
   * The /mnt/io share, for shell sessions (paths relative to /mnt/io). `run` works in a
   * hidden directory of its own there and leaves other files alone. The guest caches
   * the share's metadata for about a second, so a shell may briefly see the old version
   * of a file replaced here under the same name.
   */
  putFile(name: string, bytes: Uint8Array): void;
  readFile(path: string): Uint8Array;
  /** Every regular file under /mnt/io, sorted (run working directories excluded). */
  listFiles(): string[];
  /**
   * Attach a Web Serial port (from `navigator.serial.requestPort()`, in a click) to the
   * guest as /dev/ttyACM0. Needs `getEngine({ serial: true })`. Returns a function that
   * detaches it (closing the port).
   */
  attachSerial(port: unknown): Promise<() => Promise<void>>;
  /**
   * Attach a WebUSB device (from `navigator.usb.requestDevice()`, in a click) to the guest's
   * USB root hub. Needs `getEngine({ usb: true })`. Returns a function that detaches it.
   */
  attachUsb(device: unknown): Promise<() => Promise<void>>;
  /** The underlying unkernel KernelHandle (untyped to keep the SDK out of consumers). */
  vm: unknown;
  stop(): Promise<void>;
}

export interface EngineOptions {
  /**
   * `docker` boots the Dockerfile Build image with the build relay network and a scratch
   * disk, and runs programs as root. Default `default`: gwt-1, no network.
   */
  profile?: EngineProfile;
  serial?: boolean;
  usb?: boolean;
  onProgress?: (p: EngineProgress) => void;
  /**
   * Cancels this caller's wait (it rejects with an AbortError). When every caller
   * waiting for a boot in progress has cancelled, the boot itself (download, compile,
   * boot) is aborted, and an engine that finishes anyway is stopped.
   */
  signal?: AbortSignal;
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

let supportCache: Promise<SupportResult> | null = null;

/**
 * The SDK's own `checkSupport()` (loads the SDK). Run before every boot; UI decisions
 * use the cheap `quickSupport()` from engine.lib instead, so pages do not download the
 * SDK just to render.
 */
export function unkernelSupport(): Promise<SupportResult> {
  supportCache ??= (async () => {
    const quick = quickSupport();
    if (!quick.ok) return quick;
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

const pool = createEnginePool<UnkernelEngine, EngineProgress>((key, signal, onProgress) => {
  return boot(parseEngineKey(key), signal, onProgress, key);
});

/**
 * Aborted (and replaced) when the engines are stopped on navigation, so runs still in
 * flight on the page being left end as cancelled (AbortError), not as failures.
 */
let pageRuns = new AbortController();

/** Abort the runs in flight and stop every engine (booted or booting). */
function stopAllEngines() {
  const ac = pageRuns;
  pageRuns = new AbortController();
  ac.abort();
  pool.stopAll();
}

/** Stop the engines the next page does not use (see keepEngineOnSwap). */
function stopEnginesFor(toPathname: string | undefined) {
  if (pool.stopWhere((key) => !keepEngineOnSwap(key, toPathname)) === 0) return;
  const ac = pageRuns;
  pageRuns = new AbortController();
  ac.abort();
}

let lifecycleHooked = false;

/**
 * Engines live as long as the page uses them: stopped on `pagehide` and, with the
 * client router, on `astro:before-swap` unless the next page is another Linux-engine
 * tool using the same profile (it then reuses the VM; keepEngineOnSwap). Chosen over an idle timeout: it frees the VM the
 * moment the user leaves, never stops one a slow tool is still using, and needs no
 * timer tuning. Islands also abort their own runs on unmount.
 */
function hookLifecycle() {
  if (lifecycleHooked || typeof window === 'undefined') return;
  lifecycleHooked = true;
  window.addEventListener('pagehide', stopAllEngines);
  document.addEventListener('astro:before-swap', (ev) => {
    const to = (ev as Event & { to?: URL }).to;
    stopEnginesFor(to?.pathname);
  });
}

/** `a` and `b` combined: aborted as soon as either is. */
interface E2EWindow {
  __E2E_UNKERNEL__?: import('./fake').FakeRule[];
  /** The commands the scripted engine ran, in order (latest engine). */
  __E2E_UNKERNEL_CALLS__?: string[];
  __E2E_UNKERNEL_ENGINE__?: { rules: import('./fake').FakeRule[]; engine: UnkernelEngine };
  /** The profile of the latest getEngine call (the scripted engine ignores it). */
  __E2E_UNKERNEL_PROFILE__?: EngineProfile;
  __gwtUnkernelSelfTest?: (opts?: { base?: boolean }) => Promise<{ stdout: string; exitCode: number | null; isolated: boolean }>;
}

export function getEngine(opts: EngineOptions = {}): Promise<UnkernelEngine> {
  // E2E hook: a scripted engine injected by Playwright. Behind import.meta.env.DEV so
  // it is tree-shaken from production.
  if (import.meta.env.DEV) {
    const rules = (window as unknown as E2EWindow).__E2E_UNKERNEL__;
    if (rules) {
      if (opts.signal?.aborted) return Promise.reject(abortError());
      (window as unknown as E2EWindow).__E2E_UNKERNEL_PROFILE__ = opts.profile ?? 'default';
      // One scripted engine per page and rule list, as the real pool keeps one VM
      // per page and profile (so a page's calls land in one list).
      const w = window as unknown as E2EWindow;
      if (w.__E2E_UNKERNEL_ENGINE__?.rules === rules) return Promise.resolve(w.__E2E_UNKERNEL_ENGINE__.engine);
      return import('./fake').then(({ createFakeEngine }) => {
        const e = createFakeEngine(rules);
        // A stopped engine leaves the pool, as a real one does (Reset boots afresh).
        e.stop = async () => { if (w.__E2E_UNKERNEL_ENGINE__?.engine === e) delete w.__E2E_UNKERNEL_ENGINE__; };
        w.__E2E_UNKERNEL_CALLS__ = e.calls;
        w.__E2E_UNKERNEL_ENGINE__ = { rules, engine: e };
        return e;
      });
    }
  }
  hookLifecycle();
  const key = engineKey({ profile: opts.profile ?? 'default', serial: !!opts.serial, usb: !!opts.usb });
  return pool.get(key, { signal: opts.signal, onProgress: opts.onProgress });
}

async function boot(
  opts: { serial: boolean; usb: boolean; profile: EngineProfile },
  signal: AbortSignal,
  onProgress: (p: EngineProgress) => void,
  key: string,
): Promise<UnkernelEngine> {
  const support = await unkernelSupport();
  if (!support.ok) throw new Error(support.reason);
  const { createKernel, MemoryFs } = await import('unkernel/web');
  if (signal.aborted) throw abortError();
  const memFs = new MemoryFs();
  const vm = await createKernel({
    ...profileKernelOptions(opts.profile, {
      origin: location.origin,
      coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
    }),
    worker: self.crossOriginIsolated,
    mounts: { '/mnt/io': memFs },
    serial: opts.serial,
    usb: opts.usb,
    signal,
    onProgress: (p) => {
      if (p.stage === 'download') {
        onProgress({ phase: p.what === 'kernel' ? 'kernel' : 'image', loaded: p.loaded, total: p.total || undefined });
      } else {
        onProgress({ phase: 'boot', loaded: 0 });
      }
    },
  });

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    pool.forget(key, engine);
    try { await vm.stop(); } catch { /* already gone */ }
  };

  const runner = createRunner(vm as unknown as RunnerVm, memFs, () => stopped, profileIsRoot(opts.profile) ? { user: 'root' } : {});
  const run = async (cmd: string, args: string[], io: RunIO = {}) => {
    const [signal, release] = anySignal(pageRuns.signal, io.signal);
    try { return await runner(cmd, args, { ...io, signal }); } finally { release(); }
  };

  const attachSerial = async (port: unknown) => {
    if (!opts.serial) throw new Error('Serial was not enabled for this engine');
    const { webSerialBackend } = await import('unkernel/web');
    if (!vm.serial) throw new Error('This Linux engine has no serial support');
    const serial = vm.serial;
    const slot = serial.attach(webSerialBackend(port as Parameters<typeof webSerialBackend>[0]));
    let detached = false;
    return async () => {
      if (detached) return;
      detached = true;
      try { await serial.detach(slot); } catch { /* already gone */ }
    };
  };

  const attachUsb = async (device: unknown) => {
    if (!opts.usb) throw new Error('USB was not enabled for this engine');
    const { webUsbBackend } = await import('unkernel/web');
    if (!vm.usb) throw new Error('This Linux engine has no USB support');
    const usb = vm.usb;
    const slot = await usb.attach(webUsbBackend(device as Parameters<typeof webUsbBackend>[0]));
    let detached = false;
    return async () => {
      if (detached) return;
      detached = true;
      try { await usb.detach(slot); } catch { /* already gone */ }
    };
  };

  const spawnShell = (size?: { cols: number; rows: number }): ShellSession => {
    const ptyP = vm.spawn(undefined, undefined, shellSpawnOptions(opts.profile, size));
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
      resize: (c, r) => { ptyP.then((p) => p.resize(c, r)).catch(() => { /* the pty never started: output reports it */ }); },
      close: async () => { await (await ptyP).close(); },
    };
  };

  const engine: UnkernelEngine = {
    run,
    spawnShell,
    attachSerial,
    attachUsb,
    putFile: (name, bytes) => memFs.writeFile('/' + name, bytes),
    readFile: (path) => memFs.readFile('/' + path),
    listFiles: () => walkFiles(memFs).filter((p) => !isRunPath(p)),
    vm,
    stop,
  };
  return engine;
}

// DEV-only: lets Playwright boot the real kernel and run a command (tree-shaken from
// production). `base` boots the SDK's bundled base system instead of the GoodWebTools
// image, which the dev server does not serve (it lives in R2).
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as E2EWindow).__gwtUnkernelSelfTest = async ({ base = false } = {}) => {
    const isolated = self.crossOriginIsolated;
    if (!base) return { ...(await (await getEngine()).run('uname', ['-a'])), isolated };
    const { createKernel } = await import('unkernel/web');
    const vm = await createKernel({ worker: isolated });
    try {
      const r = await vm.exec('echo', ['ok'], { encoding: 'utf8' });
      return { stdout: r.stdout, exitCode: r.exitCode, isolated };
    } finally {
      await vm.stop().catch(() => {});
    }
  };
}
