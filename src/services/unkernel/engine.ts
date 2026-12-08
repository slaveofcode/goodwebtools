/**
 * Browser Linux engine (unkernel: Linux compiled to wasm). Lazy-loaded; one VM per
 * page and option set. The VM never has a network device. Inputs/outputs go through
 * an in-memory file system mounted at /mnt/io.
 */
import { UNKERNEL_IMAGE } from './image';
import { stderrTail, walkFiles } from './engine.lib';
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

interface E2EWindow {
  __E2E_UNKERNEL__?: import('./fake').FakeRule[];
  /** The commands the scripted engine ran, in order (latest engine). */
  __E2E_UNKERNEL_CALLS__?: string[];
  __gwtUnkernelSelfTest?: (opts?: { base?: boolean }) => Promise<{ stdout: string; exitCode: number | null; isolated: boolean }>;
}

export function getEngine(opts: EngineOptions = {}): Promise<UnkernelEngine> {
  // E2E hook: a scripted engine injected by Playwright. Behind import.meta.env.DEV so
  // it is tree-shaken from production.
  if (import.meta.env.DEV) {
    const rules = (window as unknown as E2EWindow).__E2E_UNKERNEL__;
    if (rules) return import('./fake').then(({ createFakeEngine }) => {
      const e = createFakeEngine(rules);
      (window as unknown as E2EWindow).__E2E_UNKERNEL_CALLS__ = e.calls;
      return e;
    });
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

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    reset();
    try { await vm.stop(); } catch { /* already gone */ }
  };

  const run = createRunner(vm as unknown as RunnerVm, memFs, () => stopped);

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
    const ptyP = vm.spawn(undefined, undefined, { cwd: '/mnt/io', ...size });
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

  return {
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
