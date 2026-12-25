import type { OcrBox } from './ocr-preprocess.lib';

export type OcrBackend = 'webgpu' | 'wasm';

export interface RawLine {
  text: string;
  box: OcrBox;
  confidence: number;
}

export interface OcrEngine {
  backend: OcrBackend;
  recognize(canvas: HTMLCanvasElement): Promise<RawLine[]>;
}

/**
 * Create the on-device OCR engine (English default model). This is the only file
 * that touches the OCR SDK; keep it thin so the SDK stays swappable. WebGPU is
 * used when the browser exposes it, otherwise the SDK falls back to WASM.
 *
 * `ppu-paddle-ocr/web` returns `RecognitionResult` items ({ text, box, confidence })
 * which already match our RawLine shape; `flatten: true` yields them in reading order.
 */
export async function createEngine(): Promise<OcrEngine> {
  // E2E hook: scripted lines injected by Playwright, one list per call. Behind
  // import.meta.env.DEV so it is tree-shaken from production.
  if (import.meta.env.DEV) {
    const script = (globalThis as { __E2E_OCR__?: { pages: RawLine[][]; delayMs?: number } }).__E2E_OCR__;
    if (script) {
      let call = 0;
      return {
        backend: 'wasm',
        async recognize() {
          await new Promise(r => setTimeout(r, script.delayMs ?? 0));
          return script.pages[call++ % script.pages.length];
        },
      };
    }
  }
  const { PaddleOcrService, isWebGpuAvailable } = await import('ppu-paddle-ocr/web');
  const backend: OcrBackend = (await isWebGpuAvailable()) ? 'webgpu' : 'wasm';
  const service = new PaddleOcrService();
  await service.initialize();

  return {
    backend,
    async recognize(canvas: HTMLCanvasElement): Promise<RawLine[]> {
      const result = await service.recognize(canvas, { flatten: true });
      return result.results.map((r): RawLine => ({
        text: r.text,
        box: r.box,
        confidence: r.confidence,
      }));
    },
  };
}
