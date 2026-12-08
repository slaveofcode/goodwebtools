/** Run/queue/abort orchestration, separated from the SDK so it can be tested with stubs. */
import type { RunIO, RunResult } from './engine';
import { walkFiles } from './engine.lib';

export interface RunnerFs {
  list(path: string): string[];
  stat(path: string): { type: string } | undefined;
  rm(path: string, opts: { recursive: boolean; force: boolean }): void;
  writeFile(path: string, bytes: Uint8Array): void;
  exists(path: string): boolean;
  readFile(path: string): Uint8Array;
}

/** What the runner uses of a program on pipes (unkernel's Subprocess). */
export interface RunnerProc {
  stdout: ReadableStream<Uint8Array>;
  stderr: ReadableStream<Uint8Array>;
  ended: Promise<{ type: string; code?: number }>;
  stdin: { getWriter(): { close(): Promise<void> } };
  kill(signal?: string): void;
  close(): Promise<void>;
}

export interface RunnerVm {
  exec(
    cmd: string,
    args: string[],
    opts: { input?: string; encoding: 'utf8'; cwd: string; signal?: AbortSignal },
  ): Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
  /** Optional: a program on pipes, used for live output (`RunIO.onOutput`). */
  spawn?(cmd: string, args: string[], opts: { pty: false; cwd: string; signal?: AbortSignal }): Promise<RunnerProc>;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

/**
 * Runs are serialized (the guest share is one directory). An abort kills just the
 * program (exec's `signal`) and rejects immediately without waiting for exec to
 * settle; the VM stays alive. `isStopped` makes runs on a stopped engine fail clearly.
 */
/** Runs on pipes and reports output as it arrives; the program is killed on abort. */
async function spawnStreaming(
  vm: RunnerVm, cmd: string, args: string[], cwd: string, signal: AbortSignal, onOutput: (chunk: string) => void,
): Promise<{ stdout: string; stderr: string; exitCode: number | null }> {
  const proc = await vm.spawn!(cmd, args, { pty: false, cwd, signal });
  const kill = () => { try { proc.kill('SIGKILL'); } catch { /* gone */ } void proc.close().catch(() => {}); };
  if (signal.aborted) kill(); else signal.addEventListener('abort', kill, { once: true });
  try {
    void proc.stdin.getWriter().close().catch(() => {});
    const pump = async (stream: ReadableStream<Uint8Array>) => {
      const reader = stream.getReader();
      const dec = new TextDecoder();
      let all = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = dec.decode(value, { stream: true });
        all += text;
        if (text) onOutput(text);
      }
      return all;
    };
    const [stdout, stderr] = await Promise.all([pump(proc.stdout), pump(proc.stderr)]);
    const end = await proc.ended;
    return { stdout, stderr, exitCode: end.type === 'exit' ? (end.code ?? 0) : null };
  } finally {
    signal.removeEventListener('abort', kill);
  }
}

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
        io.onOutput && vm.spawn
          ? spawnStreaming(vm, cmd, args, io.cwd ?? '/mnt/io', ctl.signal, io.onOutput)
          : vm.exec(cmd, args, { input: io.input, encoding: 'utf8', cwd: io.cwd ?? '/mnt/io', signal: ctl.signal }),
        aborted,
      ]);
      if (io.onOutput && !vm.spawn) io.onOutput(r.stdout + r.stderr);
      const files: Record<string, Uint8Array> = {};
      for (const name of io.outputs ?? []) if (fs.exists('/' + name)) files[name] = fs.readFile('/' + name);
      if (io.outputDir) {
        const dir = io.outputDir.replace(/^\/+|\/+$/g, '');
        for (const rel of walkFiles(fs, dir)) files[rel.slice(dir.length + 1)] = fs.readFile('/' + rel);
      }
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
