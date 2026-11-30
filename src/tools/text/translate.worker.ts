// Runs translation off the main thread so the page stays responsive.
import { createTranslator } from './translate.engine';
import type { Direction } from './translate.lib';

interface WorkerCtx { postMessage(msg: unknown): void; onmessage: ((e: MessageEvent) => void) | null }
const ctx = self as unknown as WorkerCtx;

export type TranslateRequest = { id: number; type: 'translate'; direction: Direction; pieces: string[]; stub?: boolean };

/** Dev-only E2E stub: deterministic, downloads nothing. */
const stub = (direction: Direction) => ({ translate: async (t: string[]) => t.map(x => `[${direction}] ${x}`) });

const BATCH = 1;

ctx.onmessage = async (e: MessageEvent<TranslateRequest>) => {
  const { id, direction, pieces } = e.data;
  try {
    const tr = e.data.stub ? stub(direction) : await createTranslator(direction, ratio => ctx.postMessage({ id, type: 'progress', ratio }));
    ctx.postMessage({ id, type: 'ready' });
    const out: string[] = [];
    for (let i = 0; i < pieces.length; i += BATCH) {
      out.push(...(await tr.translate(pieces.slice(i, i + BATCH))));
      ctx.postMessage({ id, type: 'partial', done: out.length, texts: out.slice() });
    }
    ctx.postMessage({ id, type: 'result', texts: out });
  } catch (err) {
    console.warn('[translate] failed', err);
    ctx.postMessage({ id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
