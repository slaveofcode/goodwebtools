/** Where pdf.js finds its picture decoders and character maps. */
const assets = () => ({ wasmUrl: `${location.origin}/pdfjs/wasm/`, cMapUrl: `${location.origin}/pdfjs/cmaps/`, cMapPacked: true });

/**
 * Load pdf.js and open a PDF: the one way to do it on this site. It uses pdf.js's compatible
 * build, because the default one only runs in browsers a few months old. Without the decoders in
 * /pdfjs/, many scans (JBIG2, JPEG 2000) come out blank. Browser only.
 * Call `close()` when done: it lets go of the document and stops the worker.
 */
export async function openPdfjs(data: ArrayBuffer | Uint8Array) {
  const [pdfjs, { default: PdfjsWorker }] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('./pdfjs.worker?worker')]);
  const port = new PdfjsWorker(), worker = pdfjs.PDFWorker.create({ port });
  const loadingTask = pdfjs.getDocument({ data, worker, ...assets() });
  const close = () => { void loadingTask.destroy().catch(() => {}).finally(() => { worker.destroy(); port.terminate(); }); };
  return { pdfjs, loadingTask, close };
}
