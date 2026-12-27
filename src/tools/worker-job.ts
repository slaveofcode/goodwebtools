/**
 * Run one job in a worker of its own and stop it at once when `signal` fires.
 * The worker answers with { value }, { error } or, any number of times, { progress }.
 */
export function workerJob<T>(worker: Worker, request: unknown, signal: AbortSignal, onProgress?: (done: number) => void, transfer: Transferable[] = []): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const end = () => { worker.terminate(); signal.removeEventListener('abort', stop); };
    const stop = () => { end(); reject(new DOMException('Aborted', 'AbortError')); };
    signal.addEventListener('abort', stop);
    worker.onmessage = (e: MessageEvent<{ value?: T; error?: string; progress?: number }>) => {
      if (e.data.progress !== undefined) { onProgress?.(e.data.progress); return; }
      end();
      if (e.data.error !== undefined) reject(new Error(e.data.error)); else resolve(e.data.value as T);
    };
    worker.onerror = e => { e.preventDefault(); end(); reject(new Error(e.message || 'worker failed')); };
    if (signal.aborted) stop(); else worker.postMessage(request, transfer);
  });
}
