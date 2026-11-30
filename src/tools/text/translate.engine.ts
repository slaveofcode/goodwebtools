// Loads an OPUS-MT model with transformers.js (on the device, in a worker).
// Weights come through the same-origin /hf proxy so the browser caches them;
// after the first download, translation works offline.
import { MODELS, type Direction } from './translate.lib';

export interface Translator { translate(texts: string[]): Promise<string[]> }

const cache = new Map<Direction, Promise<Translator>>();

export function createTranslator(direction: Direction, onProgress?: (ratio: number) => void): Promise<Translator> {
  const hit = cache.get(direction);
  if (hit) return hit;
  const made = (async () => {
    const { pipeline, env } = await import('@huggingface/transformers');
    try {
      const origin = self.location?.origin ?? '';
      if (origin && !/localhost|127\.0\.0\.1|\[::1\]/.test(origin)) env.remoteHost = `${origin}/hf`;
    } catch { /* not in a worker — keep the default */ }
    const files = new Map<string, number>();
    const pipe = await pipeline('translation', MODELS[direction], {
      // Per-module dtype: the 8-bit decoders (q8/int8) hold the shared embedding
      // and fail in ONNX Runtime Web ("MatMulNBits: Missing required scale"), as
      // Whisper's did. q4f16 loads and translates identically: ~120 MB a direction.
      dtype: { encoder_model: 'q8', decoder_model_merged: 'q4f16' },
      device: 'wasm',
      progress_callback: (p: { status?: string; file?: string; progress?: number }) => {
        if (p?.status === 'progress' && p.file && typeof p.progress === 'number') {
          files.set(p.file, p.progress);
          const all = [...files.values()];
          onProgress?.(Math.min(1, all.reduce((a, b) => a + b, 0) / (all.length * 100)));
        }
      },
    });
    return {
      async translate(texts: string[]) {
        // One piece at a time: batching pads the inputs and the model then
        // adds stray characters to the shorter ones ("Selamat pagi.::").
        const out: string[] = [];
        for (const text of texts) {
          const r = await pipe(text, { max_new_tokens: 512 }) as { translation_text: string }[] | { translation_text: string };
          out.push((Array.isArray(r) ? r[0] : r)?.translation_text ?? '');
        }
        return out;
      },
    };
  })();
  made.catch(() => cache.delete(direction));
  cache.set(direction, made);
  return made;
}
