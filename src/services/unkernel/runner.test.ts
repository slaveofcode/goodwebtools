import { describe, it, expect, vi } from 'vitest';
import { createRunner, RUN_DIR_PREFIX, type RunnerFs, type RunnerVm } from './runner';

function stubFs(): RunnerFs & { keys(): string[] } {
  const m = new Map<string, Uint8Array>();
  const dirs = new Set<string>();
  return {
    keys: () => [...dirs, ...m.keys()].sort(),
    list: (d) => {
      const base = d === '/' ? '/' : d + '/';
      const names = new Set<string>();
      for (const k of m.keys()) if (k.startsWith(base)) names.add(k.slice(base.length).split('/')[0]);
      return [...names];
    },
    stat: (p) => (m.has(p) ? { type: 'file' } : dirs.has(p) || [...m.keys()].some((k) => k.startsWith(p + '/')) ? { type: 'dir' } : undefined),
    rm: (p, o) => {
      m.delete(p); dirs.delete(p);
      if (o.recursive) for (const k of [...m.keys(), ...dirs]) if (k.startsWith(p + '/')) { m.delete(k); dirs.delete(k); }
    },
    mkdirp: (p) => { dirs.add(p); },
    writeFile: (p, b) => { m.set(p, b); },
    exists: (p) => m.has(p),
    readFile: (p) => m.get(p)!,
  };
}
const ok = { stdout: 'o', stderr: '', exitCode: 0 };
/** The share path (no /mnt/io) of a guest cwd. */
const share = (cwd: string) => cwd.replace(/^\/mnt\/io/, '');

describe('createRunner', () => {
  it('returns output files and maps null exit code to -1', async () => {
    const fs = stubFs();
    const vm: RunnerVm = { exec: vi.fn(async (_c, _a, o) => { fs.writeFile(share(o.cwd) + '/out.txt', new Uint8Array([1])); return { ...ok, exitCode: null }; }) };
    const r = await createRunner(vm, fs, () => false)('x', [], { outputs: ['out.txt', 'nope'] });
    expect(r.exitCode).toBe(-1);
    expect(Object.keys(r.files)).toEqual(['out.txt']);
  });

  it('returns every file under outputDir, keyed relative to it', async () => {
    const fs = stubFs();
    const vm: RunnerVm = { exec: vi.fn(async (_c, _a, o) => {
      const d = share(o.cwd);
      fs.writeFile(d + '/out/a.txt', new Uint8Array([1]));
      fs.writeFile(d + '/out/sub/b.txt', new Uint8Array([2]));
      fs.writeFile(d + '/other.txt', new Uint8Array([3]));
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

  describe('per-run working directory', () => {
    const dirOf = (vm: RunnerVm, call: number) => (vm.exec as ReturnType<typeof vi.fn>).mock.calls[call][2].cwd as string;

    it('writes inputs into a fresh directory, runs there and removes it afterwards', async () => {
      const fs = stubFs();
      const seen: string[][] = [];
      const vm: RunnerVm = { exec: vi.fn(async () => { seen.push(fs.keys()); return ok; }) };
      const run = createRunner(vm, fs, () => false);
      await run('cat', ['in.txt'], { files: { 'in.txt': new Uint8Array([1]) } });
      await run('cat', ['in.txt'], { files: { 'in.txt': new Uint8Array([2]) } });
      const [a, b] = [dirOf(vm, 0), dirOf(vm, 1)];
      expect(a).toMatch(new RegExp(`^/mnt/io/\\${RUN_DIR_PREFIX}\\d+-\\w+$`));
      expect(b).not.toBe(a);
      expect(seen[0]).toContain(share(a) + '/in.txt');
      expect(seen[1]).toContain(share(b) + '/in.txt');
      expect(seen[1].some((k) => k.startsWith(share(a)))).toBe(false);
      expect(fs.keys()).toEqual([]);
    });

    it('creates the directory even without inputs', async () => {
      const fs = stubFs();
      let existed = false;
      const vm: RunnerVm = { exec: vi.fn(async (_c, _a, o) => { existed = fs.stat(share(o.cwd))?.type === 'dir'; return ok; }) };
      await createRunner(vm, fs, () => false)('ls', []);
      expect(existed).toBe(true);
    });

    it('removes the directory when the program fails or exec throws', async () => {
      const fs = stubFs();
      let n = 0;
      const vm: RunnerVm = { exec: vi.fn(async () => { if (++n === 2) throw new Error('boom'); return { ...ok, exitCode: 3 }; }) };
      const run = createRunner(vm, fs, () => false);
      await expect(run('x', [], { files: { a: new Uint8Array([1]) } })).resolves.toMatchObject({ exitCode: 3 });
      expect(fs.keys()).toEqual([]);
      await expect(run('x', [], { files: { a: new Uint8Array([1]) } })).rejects.toThrow('boom');
      expect(fs.keys()).toEqual([]);
    });

    it('removes the directory on abort', async () => {
      const fs = stubFs();
      const vm: RunnerVm = { exec: vi.fn(() => new Promise<never>(() => {})) };
      const ac = new AbortController();
      const p = createRunner(vm, fs, () => false)('x', [], { files: { a: new Uint8Array([1]) }, signal: ac.signal });
      await Promise.resolve();
      expect(fs.keys().length).toBeGreaterThan(0);
      ac.abort();
      await expect(p).rejects.toMatchObject({ name: 'AbortError' });
      expect(fs.keys()).toEqual([]);
    });

    it('leaves other files in the share alone and sweeps leftover run directories', async () => {
      const fs = stubFs();
      fs.writeFile('/upload.txt', new Uint8Array([9]));
      fs.writeFile(`/${RUN_DIR_PREFIX}0-old/in.txt`, new Uint8Array([1]));
      const vm: RunnerVm = { exec: vi.fn(async () => ok) };
      await createRunner(vm, fs, () => false)('x', []);
      expect(fs.keys()).toEqual(['/upload.txt']);
    });

    it('reads outputs from the run directory only', async () => {
      const fs = stubFs();
      fs.writeFile('/out.txt', new Uint8Array([9]));
      const vm: RunnerVm = { exec: vi.fn(async () => ok) };
      const r = await createRunner(vm, fs, () => false)('x', [], { outputs: ['out.txt'], outputDir: 'out' });
      expect(r.files).toEqual({});
    });

    it('uses an absolute cwd as is (inputs still go to the run directory)', async () => {
      const fs = stubFs();
      let inputs: string[] = [];
      const vm: RunnerVm = { exec: vi.fn(async () => { inputs = fs.keys(); return ok; }) };
      await createRunner(vm, fs, () => false)('x', [], { cwd: '/tmp', files: { a: new Uint8Array([1]) } });
      expect(dirOf(vm, 0)).toBe('/tmp');
      expect(inputs.some((k) => k.startsWith(`/${RUN_DIR_PREFIX}`) && k.endsWith('/a'))).toBe(true);
    });

    it('resolves a relative cwd inside the run directory', async () => {
      const fs = stubFs();
      const vm: RunnerVm = { exec: vi.fn(async () => ok) };
      await createRunner(vm, fs, () => false)('x', [], { cwd: 'sub/', files: { 'sub/a': new Uint8Array([1]) } });
      expect(dirOf(vm, 0)).toMatch(new RegExp(`^/mnt/io/\\${RUN_DIR_PREFIX}[^/]+/sub$`));
    });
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
      expect(spawn).toHaveBeenCalledWith('esptool', ['x'], expect.objectContaining({ pty: false, cwd: expect.stringMatching(new RegExp(`^/mnt/io/\\${RUN_DIR_PREFIX}`)) }));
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

describe('maxOutput', () => {
  const enc = new TextEncoder();
  it('keeps at most maxOutput characters per stream, kills the program and flags truncation', async () => {
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const stdout = new ReadableStream<Uint8Array>({ start(c) { ctl = c; c.enqueue(enc.encode('x'.repeat(6))); c.enqueue(enc.encode('y'.repeat(6))); } });
    let end!: (v: { type: string; code?: number }) => void;
    const p = {
      stdout, stderr: new ReadableStream<Uint8Array>({ start(c) { c.close(); } }),
      ended: new Promise<{ type: string; code?: number }>((r) => { end = r; }),
      stdin: { getWriter: () => ({ close: async () => {} }) },
      kill: vi.fn(() => { ctl.close(); end({ type: 'signal' }); }),
      close: vi.fn(async () => {}),
    };
    const vm: RunnerVm = { exec: vi.fn(), spawn: vi.fn(async () => p) };
    const r = await createRunner(vm, stubFs(), () => false)('python3', ['a.py'], { maxOutput: 10 });
    expect(vm.exec).not.toHaveBeenCalled();
    expect(r.stdout).toBe('xxxxxxyyyy');
    expect(r.truncated).toBe(true);
    expect(r.exitCode).toBe(-1);
    expect(p.kill).toHaveBeenCalledWith('SIGKILL');
  });

  it('leaves short output alone', async () => {
    const stream = (s: string) => new ReadableStream<Uint8Array>({ start(c) { if (s) c.enqueue(enc.encode(s)); c.close(); } });
    const p = {
      stdout: stream('hi'), stderr: stream(''), ended: Promise.resolve({ type: 'exit', code: 0 }),
      stdin: { getWriter: () => ({ close: async () => {} }) }, kill: vi.fn(), close: vi.fn(async () => {}),
    };
    const vm: RunnerVm = { exec: vi.fn(), spawn: vi.fn(async () => p) };
    const r = await createRunner(vm, stubFs(), () => false)('x', [], { maxOutput: 10 });
    expect(r).toMatchObject({ stdout: 'hi', exitCode: 0 });
    expect(r.truncated).toBeUndefined();
    expect(p.kill).not.toHaveBeenCalled();
  });
});

describe('createRunner user option', () => {
  it('passes the user to exec only when set', async () => {
    const exec = vi.fn(async (_c: string, _a: string[], _o: object) => ok);
    const vm: RunnerVm = { exec };
    await createRunner(vm, stubFs(), () => false)('x', []);
    await createRunner(vm, stubFs(), () => false, { user: 'root' })('x', []);
    expect(exec.mock.calls[0][2]).not.toHaveProperty('user');
    expect(exec.mock.calls[1][2]).toMatchObject({ user: 'root' });
  });
});
