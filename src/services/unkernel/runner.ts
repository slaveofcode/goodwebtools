/** Run/queue/abort orchestration, separated from the SDK so it can be tested with stubs. */
import type { RunIO, RunResult } from './engine';

export interface RunnerFs {
  list(path: string): string[];
  rm(path: string, opts: { recursive: boolean; force: boolean }): void;
  writeFile(path: string, bytes: Uint8Array): void;
  exists(path: string): boolean;
  readFile(path: string): Uint8Array;
}

export interface RunnerVm {
  exec(
    cmd: string,
    args: string[],
    opts: { input?: string; encoding: 'utf8'; cwd: string; signal?: AbortSignal },
  ): Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

/**
 * Runs are serialized (the guest share is one directory). An abort kills just the
 * program (exec's `signal`) and rejects immediately without waiting for exec to
 * settle; the VM stays alive. `isStopped` makes runs on a stopped engine fail clearly.
 */
export function createRunner(vm: RunnerVm, fs: RunnerFs, isStopped: () => boolean) {
  let queue: Promise<unknown> = Promise.resolve();
  const clear = () => { for (const n of fs.list('/')) fs.rm('/' + n, { recursive: true, force: true }); };

  const runOnce = async (cmd: string, args: string[], io: RunIO = {}): Promise<RunResult> => {
    if (isStopped()) throw new Error('Linux engine stopped');
    if (io.signal?.aborted) throw abortError();
    clear();
    for (const [name, bytes] of Object.entries(io.files ?? {})) fs.writeFile('/' + name, bytes);

    const ctl = new AbortController();
    let onAbort!: () => void;
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => { ctl.abort(); reject(abortError()); };
    });
    aborted.catch(() => {});
    io.signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const r = await Promise.race([
        vm.exec(cmd, args, { input: io.input, encoding: 'utf8', cwd: io.cwd ?? '/mnt/io', signal: ctl.signal }),
        aborted,
      ]);
      const files: Record<string, Uint8Array> = {};
      for (const name of io.outputs ?? []) if (fs.exists('/' + name)) files[name] = fs.readFile('/' + name);
      return { stdout: r.stdout, stderr: r.stderr, exitCode: r.exitCode ?? -1, files };
    } finally {
      io.signal?.removeEventListener('abort', onAbort);
      if (!isStopped()) { try { clear(); } catch { /* best effort */ } }
    }
  };

  return (cmd: string, args: string[], io?: RunIO): Promise<RunResult> => {
    const next = queue.then(() => runOnce(cmd, args, io), () => runOnce(cmd, args, io));
    queue = next.catch(() => {});
    return next;
  };
}
