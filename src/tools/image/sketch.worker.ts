import { sketch, type SketchOptions } from './sketch.lib';

export interface SketchRequest { rgba: Uint8ClampedArray; width: number; height: number; options: SketchOptions }

self.onmessage = (e: MessageEvent<SketchRequest>) => {
  const post = (m: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
  try {
    const value = sketch(e.data.rgba, e.data.width, e.data.height, e.data.options, progress => post({ progress }));
    post({ value }, [value.buffer]);
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
