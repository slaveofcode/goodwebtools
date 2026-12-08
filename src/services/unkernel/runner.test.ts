import { describe, it, expect, vi } from 'vitest';
import { createRunner, type RunnerFs, type RunnerVm } from './runner';

function stubFs(): RunnerFs {
  const m = new Map<string, Uint8Array>();
  return {
    list: () => [...m.keys()].map((k) => k.slice(1)),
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
});
