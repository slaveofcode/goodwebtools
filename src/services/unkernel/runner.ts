/** Run/queue/abort orchestration, separated from the SDK so it can be tested with stubs. */
import type { RunIO, RunResult } from './engine';
import { walkFiles } from './engine.lib';

export interface RunnerFs {
  list(path: string): string[];
  stat(path: string): { type: string } | undefined;
  rm(path: string, opts: { recursive: boolean; force: boolean }): void;
  mkdirp(path: string): void;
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
    opts: { input?: string; encoding: 'utf8'; cwd: string; signal?: AbortSignal; user?: string },
  ): Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
  /** Optional: a program on pipes, used for live output (`RunIO.onOutput`). */
  spawn?(cmd: string, args: string[], opts: { pty: false; cwd: string; signal?: AbortSignal; user?: string }): Promise<RunnerProc>;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

/** Where the share is mounted in the guest. */
export const IO_MOUNT = '/mnt/io';
/** Names of the per-run working directories directly under the share (hidden, never reused). */
export const RUN_DIR_PREFIX = '.gwt-run-';

/** Whether a share path (relative, no leading slash) lies in a run's working directory. */
export const isRunPath = (rel: string): boolean => rel.startsWith(RUN_DIR_PREFIX);

/**
 * Runs on pipes and reports output as it arrives; the program is killed on abort. With
 * `maxOutput`, each stream keeps at most that many characters: past it the program is
 * killed and `truncated` is set, so a runaway loop cannot fill host memory.
 */
async function spawnStreaming(
  vm: RunnerVm, cmd: string, args: string[], cwd: string, signal: AbortSignal, onOutput: (chunk: string) => void,
  maxOutput = Infinity, user?: string,
): Promise<{ stdout: string; stderr: string; exitCode: number | null; truncated: boolean }> {
  const proc = await vm.spawn!(cmd, args, { pty: false, cwd, signal, ...(user ? { user } : {}) });
  const kill = () => { try { proc.kill('SIGKILL'); } catch { /* gone */ } void proc.close().catch(() => {}); };
  if (signal.aborted) kill(); else signal.addEventListener('abort', kill, { once: true });
  let truncated = false;
  try {
    void proc.stdin.getWriter().close().catch(() => {});
    const pump = async (stream: ReadableStream<Uint8Array>) => {
      const reader = stream.getReader();
      const dec = new TextDecoder();
      let all = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (truncated) continue; // draining after the kill
        let text = dec.decode(value, { stream: true });
        if (all.length + text.length > maxOutput) {
          text = text.slice(0, maxOutput - all.length);
          truncated = true;
          kill();
        }
        all += text;
        if (text) onOutput(text);
      }
      return all;
    };
    const [stdout, stderr] = await Promise.all([pump(proc.stdout), pump(proc.stderr)]);
    const end = await proc.ended;
    return { stdout, stderr, exitCode: end.type === 'exit' ? (end.code ?? 0) : null, truncated };
  } finally {
    signal.removeEventListener('abort', kill);
  }
}

/**
 * Every run gets a fresh, never-reused directory under the share
 * (`/mnt/io/.gwt-run-<n>-<random>/`): inputs are written there, the program starts
 * there, `outputs`/`outputDir` are read from there, and it is removed afterwards
 * (success, failure or abort). The guest's 9p mount caches metadata and pages
 * (`cache=0x3,metatimeout=1000`), so reusing a name the host just replaced or deleted
 * lets the guest see the old file (or a stale dentry: "nonexistent directory") for
 * about a second; a name the guest has never looked up cannot be stale.
 *
 * An explicit `cwd` that is absolute is used as is (inputs are still in the run
 * directory, so relative names in `args` will not find them); a relative one is
 * resolved inside the run directory. Other files in the share (Linux Terminal uploads)
 * are left alone; only run directories a failed cleanup left behind are swept.
 *
 * Runs are serialized. An abort kills just the program (exec's `signal`) and rejects
 * immediately without waiting for exec to settle; the VM stays alive. `isStopped`
 * makes runs on a stopped engine fail clearly. `opts.user` runs every program as that
 * guest user (default: the guest's default user, `user`; the docker profile uses root).
 */
export function createRunner(vm: RunnerVm, fs: RunnerFs, isStopped: () => boolean, opts: { user?: string } = {}) {
  let queue: Promise<unknown> = Promise.resolve();
  let seq = 0;
  const sweep = () => {
    for (const n of fs.list('/')) if (isRunPath(n)) fs.rm('/' + n, { recursive: true, force: true });
  };

  const runOnce = async (cmd: string, args: string[], io: RunIO = {}): Promise<RunResult> => {
    if (isStopped()) throw new Error('Linux engine stopped');
    if (io.signal?.aborted) throw abortError();
    sweep();
    const dir = `${RUN_DIR_PREFIX}${++seq}-${Math.random().toString(36).slice(2, 8)}`;
    const cleanup = () => { if (!isStopped()) { try { fs.rm('/' + dir, { recursive: true, force: true }); } catch { /* best effort */ } } };
    let onAbort: (() => void) | undefined;
    try {
      fs.mkdirp('/' + dir);
      for (const [name, bytes] of Object.entries(io.files ?? {})) fs.writeFile(`/${dir}/${name}`, bytes);
      const cwd = io.cwd === undefined ? `${IO_MOUNT}/${dir}`
        : io.cwd.startsWith('/') ? io.cwd
        : `${IO_MOUNT}/${dir}/${io.cwd}`.replace(/\/+$/, '');

      const ctl = new AbortController();
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => { ctl.abort(); reject(abortError()); };
      });
      aborted.catch(() => {});
      io.signal?.addEventListener('abort', onAbort!, { once: true });
      const stream = (io.onOutput || io.maxOutput !== undefined) && vm.spawn;
      const r: { stdout: string; stderr: string; exitCode: number | null; truncated?: boolean } = await Promise.race([
        stream
          ? spawnStreaming(vm, cmd, args, cwd, ctl.signal, io.onOutput ?? (() => {}), io.maxOutput, opts.user)
          : vm.exec(cmd, args, { input: io.input, encoding: 'utf8', cwd, signal: ctl.signal, ...(opts.user ? { user: opts.user } : {}) }),
        aborted,
      ]);
      if (io.onOutput && !vm.spawn) io.onOutput(r.stdout + r.stderr);
      const files: Record<string, Uint8Array> = {};
      for (const name of io.outputs ?? []) if (fs.exists(`/${dir}/${name}`)) files[name] = fs.readFile(`/${dir}/${name}`);
      if (io.outputDir) {
        const sub = `${dir}/${io.outputDir.replace(/^\/+|\/+$/g, '')}`;
        if (fs.stat('/' + sub)?.type === 'dir') {
          for (const rel of walkFiles(fs, sub)) files[rel.slice(sub.length + 1)] = fs.readFile('/' + rel);
        }
      }
      return { stdout: r.stdout, stderr: r.stderr, exitCode: r.exitCode ?? -1, files, ...(r.truncated ? { truncated: true } : {}) };
    } finally {
      if (onAbort) io.signal?.removeEventListener('abort', onAbort);
      cleanup();
    }
  };

  return (cmd: string, args: string[], io?: RunIO): Promise<RunResult> => {
    const next = queue.then(() => runOnce(cmd, args, io), () => runOnce(cmd, args, io));
    queue = next.catch(() => {});
    return next;
  };
}
