import type { Run } from './pdf-text.lib';
import type { PageText } from './pdf-slides.lib';

export interface RenderedPage {
  blob: Blob;
  width: number;
  height: number;
}

export interface PdfRenderer {
  pageCount: number;
  /** Render a single 1-indexed page to an image blob (PNG by default). */
  renderPage(
    pageNumber: number,
    scale: number,
    mimeType?: string,
    quality?: number
  ): Promise<RenderedPage>;
  /** Render to a canvas on white, turned `extraRotation`° clockwise on top of the page's own rotation. */
  renderCanvas(pageNumber: number, scale: number, extraRotation?: number): Promise<HTMLCanvasElement>;
  /** Size in points of a 1-indexed page as shown (rotation and CropBox applied). */
  pageSize(pageNumber: number): Promise<{ width: number; height: number }>;
  /** The text of a 1-indexed page, in reading order, one string per text run. */
  pageText(pageNumber: number): Promise<string[]>;
  /** The text of a 1-indexed page with its line breaks. */
  pageLines(pageNumber: number): Promise<string>;
  /** The pieces of text of a 1-indexed page and where they are on the page as shown. */
  pageRuns(pageNumber: number): Promise<Run[]>;
  /**
   * Take a page apart for a slide: its text, and a picture of everything else at `scale`
   * (or of the whole page when `whole` is set or the text can't be separated).
   */
  pageLayers(pageNumber: number, scale: number, whole?: boolean): Promise<{ text: PageText; canvas: HTMLCanvasElement }>;
  /** Tear down the pdf.js document and its worker. */
  destroy(): void;
}

/** Where pdf.js finds its picture decoders and character maps: pass it to every getDocument call. */
export const pdfjsAssets = () => ({ wasmUrl: `${location.origin}/pdfjs/wasm/`, cMapUrl: `${location.origin}/pdfjs/cmaps/`, cMapPacked: true });

/**
 * Open a PDF (from raw bytes) once and render its pages on demand. The document
 * and worker stay alive until destroy(), so flipping between pages is fast
 * (no re-parse). Without the decoders in /pdfjs/, many scans (JBIG2, JPEG 2000) come out blank.
 * pdf.js and its worker load in the browser only.
 */
export async function openPdfRenderer(data: ArrayBuffer | Uint8Array): Promise<PdfRenderer> {
  const pdfjs = await import('pdfjs-dist');
  const PdfjsWorker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?worker')).default;
  const worker = new PdfjsWorker();
  pdfjs.GlobalWorkerOptions.workerPort = worker;

  const loadingTask = pdfjs.getDocument({ data, ...pdfjsAssets() });
  const pdf = await loadingTask.promise;

  return {
    pageCount: pdf.numPages,
    async renderPage(pageNumber, scale, mimeType = 'image/png', quality = 0.92) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas not supported');
      // JPEG has no alpha — paint a white background first.
      if (mimeType === 'image/jpeg') {
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvasContext: context, viewport, canvas }).promise;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          result => (result ? resolve(result) : reject(new Error('Failed to encode page'))),
          mimeType,
          quality
        )
      );
      return { blob, width: canvas.width, height: canvas.height };
    },
    async renderCanvas(pageNumber, scale, extraRotation = 0) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale, rotation: (page.rotate + extraRotation) % 360 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas not supported');
      await page.render({ canvasContext: context, viewport, canvas, background: '#ffffff' }).promise;
      return canvas;
    },
    async pageSize(pageNumber) {
      const { width, height } = (await pdf.getPage(pageNumber)).getViewport({ scale: 1 });
      return { width, height };
    },
    async pageText(pageNumber) {
      const content = await (await pdf.getPage(pageNumber)).getTextContent();
      return content.items.map(item => ('str' in item ? item.str : '')).filter(Boolean);
    },
    async pageLines(pageNumber) {
      const content = await (await pdf.getPage(pageNumber)).getTextContent();
      return content.items.map(item => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join('').trim();
    },
    async pageRuns(pageNumber) {
      const page = await pdf.getPage(pageNumber), { transform: v } = page.getViewport({ scale: 1 });
      return (await page.getTextContent()).items.flatMap(item => {
        if (!('str' in item) || !item.str) return [];
        const [a, b, , , e, f] = item.transform as number[];
        const dx = v[0] * a + v[2] * b, dy = v[1] * a + v[3] * b;
        return [{ text: item.str, x: v[0] * e + v[2] * f + v[4], y: v[1] * e + v[3] * f + v[5], width: item.width, height: item.height || Math.hypot(dx, dy), angle: (Math.atan2(dy, dx) * 180) / Math.PI }];
      });
    },
    async pageLayers(pageNumber, scale, whole = false) {
      const { readPageText } = await import('./pdf-slides.lib');
      const page = await pdf.getPage(pageNumber), layers = await pdf.getOptionalContentConfig();
      const draw = async (scale: number, keep?: (op: number) => boolean) => {
        const viewport = page.getViewport({ scale }), canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width)); canvas.height = Math.max(1, Math.round(viewport.height));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas not supported');
        const task = page.render({ canvasContext: context, viewport, canvas, background: '#ffffff', operationsFilter: keep } as Parameters<typeof page.render>[0]);
        await task.promise;
        return { canvas, task };
      };
      const none: PageText = { runs: [], skip: new Set(), hidden: 0 };
      if (whole) return { text: none, canvas: (await draw(scale)).canvas };
      // A quick small drawing first: afterwards the list of drawing steps is complete. It has to be the
      // list of this very drawing (page.getOperatorList() counts its steps differently).
      const { task } = await draw(Math.min(0.2, scale));
      const list = (task as unknown as { _internalRenderTask?: { operatorList?: { fnArray: number[]; argsArray: unknown[] } } })._internalRenderTask?.operatorList;
      const text = list ? readPageText(list, pdfjs.OPS as unknown as Record<string, number>, id => page.commonObjs.get(id), page.getViewport({ scale: 1 }).transform, p => layers.isVisible(p as Parameters<typeof layers.isVisible>[0])) : none;
      const { canvas } = await draw(scale, op => !text.skip.has(op));
      return { text, canvas };
    },
    destroy() {
      loadingTask.destroy();
      worker.terminate();
    },
  };
}
