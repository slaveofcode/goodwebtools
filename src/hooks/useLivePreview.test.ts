import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLivePreview } from './useLivePreview';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const flush = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };

describe('useLivePreview', () => {
  it('computes after the debounce once inputs are ready', async () => {
    const compute = vi.fn(async (_s: AbortSignal) => 'out:a');
    const { result } = renderHook(({ v }) => useLivePreview(v ? compute : null, [v], { delay: 200 }), { initialProps: { v: 'a' } });
    expect(result.current.result).toBeNull();
    await flush(199);
    expect(compute).not.toHaveBeenCalled();
    await flush(1);
    expect(compute).toHaveBeenCalledTimes(1);
    expect(result.current.result).toBe('out:a');
    expect(result.current.busy).toBe(false);
  });

  it('runs once for a burst of changes, with the latest inputs', async () => {
    const compute = vi.fn(async (v: string) => `out:${v}`);
    const { result, rerender } = renderHook(({ v }) => useLivePreview(() => compute(v), [v], { delay: 200 }), { initialProps: { v: '1' } });
    rerender({ v: '2' });
    await flush(100);
    rerender({ v: '3' });
    await flush(200);
    expect(compute).toHaveBeenCalledTimes(1);
    expect(compute).toHaveBeenLastCalledWith('3');
    expect(result.current.result).toBe('out:3');
  });

  it('keeps the previous result while recomputing and drops a stale one', async () => {
    let resolveFirst!: (s: string) => void;
    const runs: string[] = [];
    const { result, rerender } = renderHook(({ v }) => useLivePreview((signal) => {
      runs.push(v);
      if (v === 'slow') return new Promise<string>(r => { resolveFirst = r; signal.addEventListener('abort', () => {}); });
      return Promise.resolve(`out:${v}`);
    }, [v], { delay: 0 }), { initialProps: { v: 'a' } });
    await flush();
    expect(result.current.result).toBe('out:a');
    rerender({ v: 'slow' });
    await flush();
    expect(result.current.busy).toBe(true);
    expect(result.current.result).toBe('out:a');
    rerender({ v: 'b' });
    await flush();
    expect(result.current.result).toBe('out:b');
    resolveFirst('out:slow');
    await flush();
    expect(result.current.result).toBe('out:b');
    expect(runs).toEqual(['a', 'slow', 'b']);
  });

  it('aborts the previous run when inputs change', async () => {
    const signals: AbortSignal[] = [];
    const { rerender } = renderHook(({ v }) => useLivePreview((signal) => { signals.push(signal); return new Promise<string>(() => {}); }, [v], { delay: 0 }), { initialProps: { v: 1 } });
    await flush();
    rerender({ v: 2 });
    await flush();
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it('clears the result when the inputs are no longer ready', async () => {
    const { result, rerender } = renderHook(({ ready }) => useLivePreview(ready ? async () => 'x' : null, [ready], { delay: 0 }), { initialProps: { ready: true } });
    await flush();
    expect(result.current.result).toBe('x');
    rerender({ ready: false });
    await flush();
    expect(result.current.result).toBeNull();
    expect(result.current.busy).toBe(false);
  });

  it('reports an error and clears the result', async () => {
    const { result } = renderHook(() => useLivePreview(async () => { throw new Error('boom'); }, [], { delay: 0 }));
    await flush();
    expect(result.current.error).toBe('boom');
    expect(result.current.result).toBeNull();
  });
});
