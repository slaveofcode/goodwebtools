import GifWorker from './gif.worker?worker';
import type { EditOptions, EditResult } from './gif.lib';
import type { GifRequest } from './gif.worker';

export interface GifInfo { width: number; height: number; plays: number; delays: number[] }

function ask<T>(worker: Worker, request: GifRequest, onProgress?: (done: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<{ value?: T; error?: string; progress?: number }>) => {
      if (e.data.progress !== undefined) onProgress?.(e.data.progress);
      else if (e.data.error !== undefined) reject(new Error(e.data.error));
      else resolve(e.data.value as T);
    };
    worker.onerror = e => { e.preventDefault(); reject(new Error(e.message || 'worker failed')); };
    worker.postMessage(request);
  });
}

/** An opened GIF: its facts, and any frame as pixels. */
export class GifReader {
  private worker = new GifWorker();
  private queue: Promise<unknown> = Promise.resolve();
  open(bytes: Uint8Array): Promise<GifInfo> { return this.next(() => ask(this.worker, { type: 'open', bytes })); }
  frame(index: number): Promise<Uint8ClampedArray> { return this.next(() => ask(this.worker, { type: 'frame', index })); }
  close() { this.worker.terminate(); }
  // One question at a time, so an answer always belongs to its question.
  private next<T>(job: () => Promise<T>): Promise<T> {
    const p = this.queue.then(job, job);
    this.queue = p.catch(() => {});
    return p;
  }
}

/** Run one edit in its own worker, so an outdated one can be stopped at once. */
export async function runGifEdit(bytes: Uint8Array, options: EditOptions, signal: AbortSignal, onProgress: (done: number) => void): Promise<EditResult> {
  const worker = new GifWorker();
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop);
  try {
    return await ask<EditResult>(worker, { type: 'edit', bytes, options }, onProgress);
  } finally {
    signal.removeEventListener('abort', stop);
    worker.terminate();
  }
}
