import { describe, it, expect, vi } from 'vitest';
import { createRunner, type RunnerFs, type RunnerVm } from './runner';

function stubFs(): RunnerFs {
  const m = new Map<string, Uint8Array>();
  return {
    list: (d) => {
      const base = d === '/' ? '/' : d + '/';
      const names = new Set<string>();
      for (const k of m.keys()) if (k.startsWith(base)) names.add(k.slice(base.length).split('/')[0]);
      return [...names];
    },
    stat: (p) => (m.has(p) ? { type: 'file' } : [...m.keys()].some((k) => k.startsWith(p + '/')) ? { type: 'dir' } : undefined),
    rm: (p) => { m.delete(p); },
    writeFile: (p, b) => { m.set(p, b); },
    exists: (p) => m.has(p),
    readFile: (p) => m.get(p)!,
  };
}
const ok = { stdout: 'o', stderr: '', exitCode: 0 };

describe('createRunner', () => {
  it('returns output files and maps null exit code to -1', async () => {
    const fs = stubFs();
    const vm: RunnerVm = { exec: vi.fn(async () => { fs.writeFile('/out.txt', new Uint8Array([1])); return { ...ok, exitCode: null }; }) };
    const r = await createRunner(vm, fs, () => false)('x', [], { outputs: ['out.txt', 'nope'] });
    expect(r.exitCode).toBe(-1);
    expect(Object.keys(r.files)).toEqual(['out.txt']);
  });

  it('returns every file under outputDir, keyed relative to it', async () => {
    const fs = stubFs();
    const vm: RunnerVm = { exec: vi.fn(async () => {
      fs.writeFile('/out/a.txt', new Uint8Array([1]));
      fs.writeFile('/out/sub/b.txt', new Uint8Array([2]));
      fs.writeFile('/other.txt', new Uint8Array([3]));
      return ok;
    }) };
    const r = await createRunner(vm, fs, () => false)('x', [], { outputDir: 'out' });
    expect(Object.keys(r.files).sort()).toEqual(['a.txt', 'sub/b.txt']);
    expect([...r.files['sub/b.txt']]).toEqual([2]);
  });

  it('returns no files for a missing outputDir', async () => {
    const vm: RunnerVm = { exec: vi.fn(async () => ok) };
    const r = await createRunner(vm, stubFs(), () => false)('x', [], { outputDir: 'out' });
    expect(r.files).toEqual({});
  });

  it('rejects an already-aborted signal before exec', async () => {
    const vm: RunnerVm = { exec: vi.fn() };
    const ac = new AbortController(); ac.abort();
    await expect(createRunner(vm, stubFs(), () => false)('x', [], { signal: ac.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(vm.exec).not.toHaveBeenCalled();
  });

  it('rejects promptly on abort even if exec never settles, and signals exec', async () => {
    let execSignal: AbortSignal | undefined;
    const vm: RunnerVm = { exec: vi.fn((_c, _a, o) => { execSignal = o.signal; return new Promise(() => {}); }) };
    const ac = new AbortController();
    const p = createRunner(vm, stubFs(), () => false)('x', [], { signal: ac.signal });
    await Promise.resolve();
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(execSignal?.aborted).toBe(true);
  });

  it('does not stall the queue behind an aborted run', async () => {
    let n = 0;
    const vm: RunnerVm = { exec: vi.fn(() => (++n === 1 ? new Promise(() => {}) : Promise.resolve(ok))) };
    const run = createRunner(vm, stubFs(), () => false);
    const ac = new AbortController();
    const p1 = run('a', [], { signal: ac.signal });
    const p2 = run('b', []);
    await Promise.resolve();
    ac.abort();
    await expect(p1).rejects.toMatchObject({ name: 'AbortError' });
    await expect(p2).resolves.toMatchObject({ stdout: 'o' });
  });

  it('rejects cleanly when the engine is stopped', async () => {
    const vm: RunnerVm = { exec: vi.fn() };
    let stopped = false;
    const run = createRunner(vm, stubFs(), () => stopped);
    stopped = true;
    await expect(run('x', [])).rejects.toThrow('Linux engine stopped');
    expect(vm.exec).not.toHaveBeenCalled();
  });

  describe('onOutput streaming', () => {
    const enc = new TextEncoder();
    const stream = (parts: string[]) => new ReadableStream<Uint8Array>({ start(c) { for (const p of parts) c.enqueue(enc.encode(p)); c.close(); } });
    const proc = (o: string[], e: string[], code = 0) => ({
      stdout: stream(o), stderr: stream(e), ended: Promise.resolve({ type: 'exit' as const, code }),
      stdin: { getWriter: () => ({ close: async () => {} }) }, kill: vi.fn(), close: vi.fn(async () => {}),
    });

    it('uses spawn on pipes, reports each chunk live and still returns the full output', async () => {
      const spawn = vi.fn(async () => proc(['a', 'b'], ['err']));
      const vm: RunnerVm = { exec: vi.fn(), spawn };
      const chunks: string[] = [];
      const r = await createRunner(vm, stubFs(), () => false)('esptool', ['x'], { onOutput: (c) => chunks.push(c) });
      expect(vm.exec).not.toHaveBeenCalled();
      expect(spawn).toHaveBeenCalledWith('esptool', ['x'], expect.objectContaining({ pty: false, cwd: '/mnt/io' }));
      expect(chunks.join('')).toContain('err');
      expect(r).toMatchObject({ stdout: 'ab', stderr: 'err', exitCode: 0 });
    });

    it('passes the exit code through', async () => {
      const vm: RunnerVm = { exec: vi.fn(), spawn: vi.fn(async () => proc([], [], 2)) };
      const r = await createRunner(vm, stubFs(), () => false)('x', [], { onOutput: () => {} });
      expect(r.exitCode).toBe(2);
    });

    it('kills the program on abort and rejects', async () => {
      const p = { ...proc([], []), ended: new Promise<never>(() => {}), stdout: new ReadableStream<Uint8Array>(), stderr: new ReadableStream<Uint8Array>() };
      const vm: RunnerVm = { exec: vi.fn(), spawn: vi.fn(async () => p) };
      const ac = new AbortController();
      const run = createRunner(vm, stubFs(), () => false)('x', [], { onOutput: () => {}, signal: ac.signal });
      await new Promise((r) => setTimeout(r, 0));
      ac.abort();
      await expect(run).rejects.toMatchObject({ name: 'AbortError' });
      expect(p.kill).toHaveBeenCalledWith('SIGKILL');
    });

    it('falls back to exec when the VM cannot spawn', async () => {
      const vm: RunnerVm = { exec: vi.fn(async () => ok) };
      const chunks: string[] = [];
      await createRunner(vm, stubFs(), () => false)('x', [], { onOutput: (c) => chunks.push(c) });
      expect(vm.exec).toHaveBeenCalled();
      expect(chunks).toEqual(['o']);
    });
  });
});
