import { bestThreshold, traceImage, type TraceOptions } from './trace.lib';

export interface TraceRequest { rgba: Uint8ClampedArray; width: number; height: number; outWidth: number; outHeight: number; options: Omit<TraceOptions, 'threshold'> & { threshold: number | null } }

self.onmessage = (e: MessageEvent<TraceRequest>) => {
  const post = (m: unknown) => (self as unknown as Worker).postMessage(m);
  try {
    const { rgba, width, height, outWidth, outHeight, options } = e.data;
    const threshold = options.threshold ?? bestThreshold(rgba);
    post({ value: { ...traceImage(rgba, width, height, { ...options, threshold }, outWidth, outHeight, progress => post({ progress })), threshold } });
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
