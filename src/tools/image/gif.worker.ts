import { composite, decodeGif, editGif, encodeGif, type EditOptions, type EncodeOptions, type Gif, type RgbaFrame } from './gif.lib';

export type GifRequest =
  | { type: 'open'; bytes: Uint8Array }
  | { type: 'frame'; index: number }
  | { type: 'edit'; bytes: Uint8Array; options: EditOptions }
  | { type: 'encode'; frames: RgbaFrame[]; options: Omit<EncodeOptions, 'onProgress'> };

let gif: Gif | null = null;
// Stepping forward continues from the last frame instead of starting over.
let frames: Generator<RgbaFrame> | null = null;
let at = -1;

self.onmessage = (e: MessageEvent<GifRequest>) => {
  const post = (m: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
  try {
    const m = e.data;
    if (m.type === 'open') {
      gif = decodeGif(m.bytes);
      frames = null; at = -1;
      post({ value: { width: gif.width, height: gif.height, plays: gif.plays, delays: gif.frames.map(f => f.delay) } });
    } else if (m.type === 'frame') {
      if (!gif) throw new Error('no file');
      if (!frames || m.index <= at) { frames = composite(gif); at = -1; }
      let data: Uint8ClampedArray | null = null;
      while (at < m.index) { const n = frames.next(); if (n.done) break; data = n.value.data; at++; }
      if (!data) throw new Error('no such frame');
      post({ value: data }, [data.buffer]);
    } else {
      let last = 0;
      const onProgress = (done: number) => { if (done - last > 0.02) { last = done; post({ progress: done }); } };
      if (m.type === 'encode') {
        const value = encodeGif(m.frames, { ...m.options, onProgress });
        post({ value }, [value.buffer]);
      } else {
        const value = editGif(m.bytes, m.options, onProgress);
        post({ value }, [value.bytes.buffer]);
      }
    }
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
