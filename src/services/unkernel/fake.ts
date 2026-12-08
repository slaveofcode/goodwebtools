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
}

export function createFakeEngine(rules: FakeRule[]): UnkernelEngine {
  const run = async (cmd: string, args: string[], io?: RunIO): Promise<RunResult> => {
    if (io?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const line = [cmd, ...args].join(' ');
    const rule = rules.find((r) => new RegExp(r.match).test(line));
    if (!rule) return { stdout: '', stderr: `fake engine: no rule for "${line}"`, exitCode: 127, files: {} };
    const files: Record<string, Uint8Array> = {};
    for (const name of io?.outputs ?? []) if (rule.files?.[name]) files[name] = rule.files[name];
    return { stdout: rule.stdout ?? '', stderr: rule.stderr ?? '', exitCode: rule.exitCode ?? 0, files };
  };
  const spawnShell = (): ShellSession => {
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const output = new ReadableStream<Uint8Array>({ start: (c) => { ctl = c; } });
    return {
      output,
      write: async (data) => { ctl.enqueue(typeof data === 'string' ? new TextEncoder().encode(data) : data); },
      resize: () => {},
      close: async () => { try { ctl.close(); } catch { /* already closed */ } },
    };
  };
  return { run, spawnShell, vm: null, stop: async () => {} };
}
