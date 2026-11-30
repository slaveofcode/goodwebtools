import type { Direction } from './translate.lib';

let worker: Worker | null = null;
let nextId = 1;
const getWorker = () => (worker ??= new Worker(new URL('./translate.worker.ts', import.meta.url), { type: 'module' }));

/** Dev-server E2E runs (`?e2e`) use a scripted stub instead of the real model. */
function stubRequested(): boolean {
  return import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');
}

type Reply =
  | { id: number; type: 'progress'; ratio: number }
  | { id: number; type: 'ready' }
  | { id: number; type: 'partial'; done: number; texts: string[] }
  | { id: number; type: 'result'; texts: string[] }
  | { id: number; type: 'error'; message: string };

export interface TranslateCallbacks {
  /** Model download progress 0..1 (first use only). */
  onProgress?: (ratio: number) => void;
  /** The model is loaded and translating. */
  onReady?: () => void;
  /** Translations so far, in order. */
  onPartial?: (texts: string[]) => void;
}

/** Translate sentence pieces on a background worker. */
export function translateInWorker(direction: Direction, pieces: string[], cb: TranslateCallbacks = {}): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const id = nextId++;
    const onMessage = (e: MessageEvent<Reply>) => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === 'progress') cb.onProgress?.(m.ratio);
      else if (m.type === 'ready') cb.onReady?.();
      else if (m.type === 'partial') cb.onPartial?.(m.texts);
      else if (m.type === 'result') { cleanup(); resolve(m.texts); }
      else if (m.type === 'error') { cleanup(); reject(new Error(m.message)); }
    };
    const onError = () => { cleanup(); reject(new Error('The translation worker crashed.')); };
    const cleanup = () => { w.removeEventListener('message', onMessage as EventListener); w.removeEventListener('error', onError); };
    w.addEventListener('message', onMessage as EventListener);
    w.addEventListener('error', onError);
    w.postMessage({ id, type: 'translate', direction, pieces, stub: stubRequested() });
  });
}
