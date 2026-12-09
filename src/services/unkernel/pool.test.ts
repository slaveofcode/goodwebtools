import { describe, it, expect, vi, type Mock } from 'vitest';
import { createEnginePool } from './pool';

interface FakeEngine { id: number; stop: Mock<[], Promise<void>> }

/** A boot that only settles when the test says so, recording its signal and progress hook. */
function stubBoot() {
  const boots: { key: string; signal: AbortSignal; progress: (p: number) => void; resolve: () => FakeEngine; reject: (e: unknown) => void }[] = [];
  let n = 0;
  const boot = vi.fn((key: string, signal: AbortSignal, progress: (p: number) => void) => new Promise<FakeEngine>((res, rej) => {
    const engine: FakeEngine = { id: ++n, stop: vi.fn<[], Promise<void>>(async () => {}) };
    boots.push({ key, signal, progress, resolve: () => { res(engine); return engine; }, reject: rej });
  }));
  return { boot, boots };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('engine pool', () => {
  it('shares one boot per key and resolves every waiter', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const a = pool.get('');
    const b = pool.get('');
    const c = pool.get('s');
    expect(boot).toHaveBeenCalledTimes(2);
    const e = boots[0].resolve();
    await expect(a).resolves.toBe(e);
    await expect(b).resolves.toBe(e);
    await expect(pool.get('')).resolves.toBe(e);
    expect(boot).toHaveBeenCalledTimes(2);
    boots[1].resolve();
    await c;
  });

  it('one cancelled waiter rejects alone while the boot continues for the others', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ac = new AbortController();
    const a = pool.get('', { signal: ac.signal });
    const b = pool.get('');
    ac.abort();
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    expect(boots[0].signal.aborted).toBe(false);
    const e = boots[0].resolve();
    await expect(b).resolves.toBe(e);
    expect(e.stop).not.toHaveBeenCalled();
  });

  it('aborts the boot when every waiter cancels, and the next get boots afresh', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ac1 = new AbortController();
    const ac2 = new AbortController();
    const a = pool.get('', { signal: ac1.signal });
    const b = pool.get('', { signal: ac2.signal });
    ac1.abort();
    expect(boots[0].signal.aborted).toBe(false);
    ac2.abort();
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    await expect(b).rejects.toMatchObject({ name: 'AbortError' });
    expect(boots[0].signal.aborted).toBe(true);
    expect(pool.size()).toBe(0);
    boots[0].reject(new Error('aborted'));
    const c = pool.get('');
    expect(boot).toHaveBeenCalledTimes(2);
    const e = boots[1].resolve();
    await expect(c).resolves.toBe(e);
  });

  it('stops an abandoned boot that finishes anyway', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ac = new AbortController();
    const a = pool.get('', { signal: ac.signal });
    ac.abort();
    await expect(a).rejects.toMatchObject({ name: 'AbortError' });
    const e = boots[0].resolve();
    await flush();
    expect(e.stop).toHaveBeenCalledTimes(1);
  });

  it('rejects at once for an already aborted signal without booting', async () => {
    const { boot } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ac = new AbortController();
    ac.abort();
    await expect(pool.get('', { signal: ac.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(boot).not.toHaveBeenCalled();
  });

  it('sends progress to every waiter still waiting', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ac = new AbortController();
    const seenA: number[] = [];
    const seenB: number[] = [];
    const a = pool.get('', { signal: ac.signal, onProgress: (p) => seenA.push(p) });
    const b = pool.get('', { onProgress: (p) => seenB.push(p) });
    boots[0].progress(1);
    ac.abort();
    boots[0].progress(2);
    expect(seenA).toEqual([1]);
    expect(seenB).toEqual([1, 2]);
    boots[0].resolve();
    await b;
    await a.catch(() => {});
  });

  it('a failed boot does not poison later attempts', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const a = pool.get('');
    boots[0].reject(new Error('download failed'));
    await expect(a).rejects.toThrow('download failed');
    const b = pool.get('');
    const e = boots[1].resolve();
    await expect(b).resolves.toBe(e);
  });

  it('forget drops a stopped engine so the next get boots again', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const a = pool.get('');
    const e = boots[0].resolve();
    await a;
    await flush();
    pool.forget('', e);
    expect(pool.size()).toBe(0);
    void pool.get('');
    expect(boot).toHaveBeenCalledTimes(2);
  });

  it('stopAll aborts boots in progress and stops booted engines', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const ready = pool.get('');
    const e = boots[0].resolve();
    await ready;
    await flush();
    const pending = pool.get('s');
    pool.stopAll();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(boots[1].signal.aborted).toBe(true);
    expect(e.stop).toHaveBeenCalledTimes(1);
    expect(pool.size()).toBe(0);
    const late = boots[1].resolve();
    await flush();
    expect(late.stop).toHaveBeenCalledTimes(1);
  });

  it('stopWhere stops only the selected keys and keeps the rest', async () => {
    const { boot, boots } = stubBoot();
    const pool = createEnginePool<FakeEngine, number>(boot);
    const a = pool.get('');
    const ea = boots[0].resolve();
    await a;
    const pending = pool.get('docker:');
    expect(pool.stopWhere((k) => k.startsWith('docker:'))).toBe(1);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(boots[1].signal.aborted).toBe(true);
    expect(ea.stop).not.toHaveBeenCalled();
    expect(pool.size()).toBe(1);
    expect(await pool.get('')).toBe(ea);
    expect(boot).toHaveBeenCalledTimes(2);
  });
});
