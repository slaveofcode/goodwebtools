import '../pdf/mupdf-setup'; // must run before mupdf loads its wasm
import { convertEpub, type EpubPdfOptions } from './epub-pdf.lib';

export interface EpubPdfRequest { bytes: Uint8Array; options: EpubPdfOptions }

self.onmessage = async (e: MessageEvent<EpubPdfRequest>) => {
  const post = (m: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);
  try {
    const mupdf = await Promise.race([import('mupdf'), new Promise<never>((_, no) => setTimeout(() => no(new Error('engine-timeout')), 60_000))]);
    let last = 0;
    const value = convertEpub(mupdf, e.data.bytes, e.data.options, progress => { if (progress - last > 0.01) { last = progress; post({ progress }); } });
    post({ value }, [value.bytes.buffer]);
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
};
