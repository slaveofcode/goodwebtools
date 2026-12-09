/**
 * One engine per key, shared by every caller, with cancellable waits. Separated from the
 * SDK so the waiter bookkeeping can be tested with stubs.
 *
 * - A caller passes an optional `signal`. Aborting it rejects that caller's wait with an
 *   AbortError right away; the boot carries on while anyone else still waits for it.
 * - When every waiter of a boot still in progress has cancelled, the boot's own signal
 *   is aborted (the download, compile and boot stop) and the key is forgotten, so the
 *   next caller starts a fresh boot. If the boot finishes anyway, its engine is stopped.
 * - A waiter without a signal never cancels; a boot it waits for always completes.
 * - Progress reaches every caller still waiting, not only the first.
 * - `stopAll` aborts every boot in progress (its waiters reject with AbortError) and
 *   stops every booted engine; `stopWhere` does the same for the keys it selects.
 */
export interface Stoppable {
  stop(): Promise<void>;
}

export interface PoolGetOptions<P> {
  signal?: AbortSignal;
  onProgress?: (p: P) => void;
}

interface Waiter<E, P> {
  onProgress?: (p: P) => void;
  resolve: (e: E) => void;
  reject: (err: unknown) => void;
}

interface Entry<E, P> {
  promise: Promise<E>;
  ac: AbortController;
  ready: boolean;
  engine?: E;
  /** Set when nobody waits any more (all cancelled, or stopAll): the boot was aborted. */
  abandoned: boolean;
  waiters: Set<Waiter<E, P>>;
}

export const abortError = () => new DOMException('Aborted', 'AbortError');

export function createEnginePool<E extends Stoppable, P>(
  boot: (key: string, signal: AbortSignal, onProgress: (p: P) => void) => Promise<E>,
) {
  const entries = new Map<string, Entry<E, P>>();

  const drop = (key: string, e: Entry<E, P>) => {
    if (entries.get(key) === e) entries.delete(key);
  };

  const abandon = (key: string, e: Entry<E, P>) => {
    e.abandoned = true;
    drop(key, e);
    e.ac.abort();
  };

  const start = (key: string): Entry<E, P> => {
    const e: Entry<E, P> = {
      promise: undefined as unknown as Promise<E>,
      ac: new AbortController(),
      ready: false,
      abandoned: false,
      waiters: new Set(),
    };
    const fanOut = (p: P) => { for (const w of e.waiters) w.onProgress?.(p); };
    e.promise = (async () => boot(key, e.ac.signal, fanOut))();
    e.promise.then(
      (engine) => {
        e.ready = true;
        e.engine = engine;
        // Finished although nobody wanted it any more (the abort came too late).
        if (e.abandoned) { void engine.stop().catch(() => {}); return; }
        const ws = [...e.waiters];
        e.waiters.clear();
        for (const w of ws) w.resolve(engine);
      },
      (err) => {
        drop(key, e);
        const ws = [...e.waiters];
        e.waiters.clear();
        for (const w of ws) w.reject(err);
      },
    );
    entries.set(key, e);
    return e;
  };

  /** The engine for `key`, booting it on first use. */
  const get = (key: string, opts: PoolGetOptions<P> = {}): Promise<E> => {
    const { signal, onProgress } = opts;
    if (signal?.aborted) return Promise.reject(abortError());
    const e = entries.get(key) ?? start(key);
    if (e.ready) return e.promise;
    return new Promise<E>((resolve, reject) => {
      const onAbort = () => {
        if (!e.waiters.delete(w)) return;
        reject(abortError());
        if (e.waiters.size === 0 && !e.ready && !e.abandoned) abandon(key, e);
      };
      const w: Waiter<E, P> = {
        onProgress,
        resolve: (v) => { signal?.removeEventListener('abort', onAbort); resolve(v); },
        reject: (err) => { signal?.removeEventListener('abort', onAbort); reject(err); },
      };
      e.waiters.add(w);
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  };

  /** Forget `key`'s engine (it stopped itself) so the next `get` boots a new one. */
  const forget = (key: string, engine: E) => {
    const e = entries.get(key);
    if (e?.engine === engine) drop(key, e);
  };

  /**
   * Abort every boot in progress and stop every booted engine whose key `pred` selects.
   * Returns how many keys were stopped.
   */
  const stopWhere = (pred: (key: string) => boolean): number => {
    const picked = [...entries.entries()].filter(([key]) => pred(key));
    for (const [key, e] of picked) {
      entries.delete(key);
      if (e.engine) { void e.engine.stop().catch(() => {}); continue; }
      const ws = [...e.waiters];
      e.waiters.clear();
      abandon(key, e);
      for (const w of ws) w.reject(abortError());
    }
    return picked.length;
  };

  /** Abort every boot in progress and stop every booted engine. */
  const stopAll = () => { stopWhere(() => true); };

  /** Number of keys with an engine booted or booting (for tests). */
  const size = () => entries.size;

  return { get, forget, stopAll, stopWhere, size };
}
