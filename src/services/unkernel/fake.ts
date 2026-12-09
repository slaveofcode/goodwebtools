/**
 * Scripted engine for Playwright. Only imported behind import.meta.env.DEV (see
 * engine.ts), so it never ships. Mirrors the agent's e2e-provider pattern.
 */
import type { UnkernelEngine, RunIO, RunResult, ShellSession } from './engine';

export interface FakeRule {
  /** Regex source matched against `cmd + ' ' + args.join(' ')` (cmd alone when no args). */
  match: string;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  files?: Record<string, Uint8Array>;
  /** Delivered to `onOutput` one per call, with `delayMs` spread across them (a streaming log); stdout/stderr are then not re-sent. */
  lines?: string[];
  /** Wait this long before answering (aborts with AbortError when io.signal fires). */
  delayMs?: number;
}

/** What the scripted shell prints before each command line. */
export const FAKE_PROMPT = '/mnt/io # ';

const enc = new TextEncoder();
const crlf = (s: string) => s.replace(/\r?\n/g, '\r\n');

/** The run driver's shell line (dockerrun.lib SHELL_LINE): the fake shell then shows a container prompt. */
const CONTAINER_SHELL = /^exec sh \/usr\/share\/gwt\/run\.sh shell$/;
export const FAKE_CONTAINER_PROMPT = '/ # ';

export function createFakeEngine(rules: FakeRule[]): UnkernelEngine & { serialPorts: unknown[]; usbDevices: unknown[]; calls: string[]; openShells: () => number } {
  const find = (line: string) => rules.find((r) => new RegExp(r.match).test(line));
  const share = new Map<string, Uint8Array>();
  const serialPorts: unknown[] = [];
  const usbDevices: unknown[] = [];
  /** Every `run`, as `cmd args`, in order. */
  const calls: string[] = [];
  let shells = 0;

  const run = async (cmd: string, args: string[], io?: RunIO): Promise<RunResult> => {
    if (io?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const line = [cmd, ...args].join(' ');
    calls.push(line);
    const rule = find(line);
    const wait = (ms: number) => new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      io?.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
    if (rule?.lines && io?.onOutput) {
      const step = (rule.delayMs ?? 0) / rule.lines.length;
      for (const l of rule.lines) {
        if (step) await wait(step);
        if (io.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        io.onOutput(l);
      }
    } else if (rule?.delayMs) await wait(rule.delayMs);
    if (!rule) return { stdout: '', stderr: `fake engine: no rule for "${line}"`, exitCode: 127, files: {} };
    const files: Record<string, Uint8Array> = {};
    if (io?.onOutput) {
      if (!rule.lines) {
        if (rule.stdout) io.onOutput(rule.stdout);
        if (rule.stderr) io.onOutput(rule.stderr);
      }
    }
    for (const name of io?.outputs ?? []) if (rule.files?.[name]) files[name] = rule.files[name];
    if (io?.outputDir) {
      const prefix = io.outputDir.replace(/^\/+|\/+$/g, '') + '/';
      for (const [name, bytes] of Object.entries(rule.files ?? {})) if (name.startsWith(prefix)) files[name.slice(prefix.length)] = bytes;
    }
    const max = io?.maxOutput ?? Infinity;
    const stdout = rule.stdout ?? '';
    const stderr = rule.stderr ?? '';
    if (stdout.length > max || stderr.length > max) {
      return { stdout: stdout.slice(0, max), stderr: stderr.slice(0, max), exitCode: -1, files, truncated: true };
    }
    return { stdout, stderr, exitCode: rule.exitCode ?? 0, files };
  };

  /** Output for one command line: `echo` and `ls` are built in, then the rules. */
  const answer = (line: string): string => {
    const [cmd, ...args] = line.trim().split(/\s+/);
    if (!cmd) return '';
    if (cmd === 'echo') return args.join(' ') + '\n';
    if (cmd === 'ls') return [...share.keys()].sort().map((n) => n + '\n').join('');
    const rule = find(line.trim());
    if (!rule) return `sh: ${cmd}: not found\n`;
    return (rule.stdout ?? '') + (rule.stderr ?? '');
  };

  /**
   * A line-mode shell like a pty in cooked mode: echoes what is typed (backspace
   * erases), and on Enter prints the command's output and a new prompt. `exit` ends it.
   * The run driver's shell line switches to a container prompt; other lines (the
   * driver's serve line among them) answer from the rules.
   */
  const spawnShell = (): ShellSession => {
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    let closed = false;
    let prompt = FAKE_PROMPT;
    shells++;
    const output = new ReadableStream<Uint8Array>({
      start: (c) => {
        ctl = c;
        c.enqueue(enc.encode(FAKE_PROMPT));
      },
    });
    const close = async () => {
      if (closed) return;
      closed = true;
      shells--;
      try { ctl.close(); } catch { /* already closed */ }
    };
    let line = '';
    const write = async (data: Uint8Array | string) => {
      if (closed) return;
      const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
      let out = '';
      for (const ch of text) {
        if (ch === '\r' || ch === '\n') {
          const cmd = line;
          line = '';
          if (cmd.trim() === 'exit') {
            ctl.enqueue(enc.encode(out + '\r\n'));
            return close();
          }
          // An `exec` line whose rule sets a failing exit code replaces the shell and ends it.
          const failing = cmd.trim().startsWith('exec ') ? find(cmd.trim()) : undefined;
          if (failing?.exitCode) {
            ctl.enqueue(enc.encode(out + '\r\n' + crlf(answer(cmd))));
            return close();
          }
          if (CONTAINER_SHELL.test(cmd.trim())) prompt = FAKE_CONTAINER_PROMPT;
          out += '\r\n' + crlf(CONTAINER_SHELL.test(cmd.trim()) ? '' : answer(cmd)) + prompt;
        } else if (ch === '\x7f' || ch === '\b') {
          if (line) { line = line.slice(0, -1); out += '\b \b'; }
        } else if (ch >= ' ') {
          line += ch;
          out += ch;
        }
      }
      if (out) ctl.enqueue(enc.encode(out));
    };
    return { output, write, resize: () => {}, close };
  };

  const attachSerial = async (port: unknown) => {
    serialPorts.push(port);
    return async () => { const i = serialPorts.indexOf(port); if (i >= 0) serialPorts.splice(i, 1); };
  };

  const attachUsb = async (device: unknown) => {
    usbDevices.push(device);
    return async () => { const i = usbDevices.indexOf(device); if (i >= 0) usbDevices.splice(i, 1); };
  };

  return {
    run,
    spawnShell,
    attachSerial,
    attachUsb,
    serialPorts,
    usbDevices,
    calls,
    openShells: () => shells,
    putFile: (name, bytes) => { share.set(name, bytes); },
    readFile: (path) => {
      const b = share.get(path);
      if (!b) throw new Error(`No such file: ${path}`);
      return b;
    },
    listFiles: () => [...share.keys()].sort(),
    vm: null,
    stop: async () => {},
  };
}
