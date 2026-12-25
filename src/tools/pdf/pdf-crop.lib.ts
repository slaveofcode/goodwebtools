// Crop PDF Pages: margins are drawn on the page as it is shown (rotation
// applied, CropBox as the frame) and saved as a new CropBox — and optionally
// MediaBox, which really cuts the page — with pdf-lib.
import { PDFDocument } from 'pdf-lib';

/** Distances in PDF points from each edge of the page as shown. */
export interface Margins { top: number; right: number; bottom: number; left: number }
export interface Box { x: number; y: number; width: number; height: number }
export type CropScope = 'this' | 'all' | 'odd' | 'even';

export const ZERO_MARGINS: Margins = { top: 0, right: 0, bottom: 0, left: 0 };
const PT_PER_MM = 72 / 25.4;
export const mmToPt = (mm: number) => mm * PT_PER_MM;
export const ptToMm = (pt: number) => pt / PT_PER_MM;

/** Margins drawn on a page shown turned `rotation`° clockwise, as margins of the unrotated page. */
export function viewMarginsToPdf(m: Margins, rotation: number): Margins {
  const r = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  if (r === 90) return { left: m.top, top: m.right, right: m.bottom, bottom: m.left };
  if (r === 180) return { top: m.bottom, right: m.left, bottom: m.top, left: m.right };
  if (r === 270) return { right: m.top, bottom: m.right, left: m.bottom, top: m.left };
  return { ...m };
}

/** The box left after taking the margins off `box` (PDF coordinates: y grows upward). */
export function cropRect(box: Box, m: Margins): Box {
  return { x: box.x + m.left, y: box.y + m.bottom, width: box.width - m.left - m.right, height: box.height - m.top - m.bottom };
}

/** Margins kept ≥ 0 and leaving at least `min` points of page each way. */
export function clampMargins(m: Margins, width: number, height: number, min = 18): Margins {
  const c = (v: number) => (Number.isFinite(v) ? Math.max(0, v) : 0);
  const out = { top: c(m.top), right: c(m.right), bottom: c(m.bottom), left: c(m.left) };
  const fit = (a: 'left' | 'top', b: 'right' | 'bottom', size: number) => {
    const over = out[a] + out[b] - Math.max(0, size - min);
    if (over > 0) {
      const total = out[a] + out[b];
      out[a] -= (over * out[a]) / total;
      out[b] -= (over * out[b]) / total;
    }
  };
  fit('left', 'right', width);
  fit('top', 'bottom', height);
  return out;
}

/** 0-indexed pages a crop applies to. */
export function pagesForScope(scope: CropScope, current: number, count: number): number[] {
  const all = Array.from({ length: count }, (_, i) => i);
  if (scope === 'this') return [current];
  if (scope === 'odd') return all.filter(i => i % 2 === 0); // pages 1, 3, 5…
  if (scope === 'even') return all.filter(i => i % 2 === 1);
  return all;
}

/** Pixel box around everything that isn't (near) white, or null for a blank page. */
export function contentBounds(rgba: Uint8ClampedArray, width: number, height: number, threshold = 240): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3] < 16) continue; // transparent = paper
      if (rgba[i] < threshold || rgba[i + 1] < threshold || rgba[i + 2] < threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** Margins (points, page as shown) that trim the white around `bounds`, keeping `padPt` of air. */
export function autoMargins(bounds: { x0: number; y0: number; x1: number; y1: number } | null, imgW: number, imgH: number, pageW: number, pageH: number, padPt = 6): Margins {
  if (!bounds) return { ...ZERO_MARGINS };
  const sx = pageW / imgW, sy = pageH / imgH;
  const f = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  return {
    top: f(bounds.y0 * sy - padPt),
    right: f((imgW - 1 - bounds.x1) * sx - padPt),
    bottom: f((imgH - 1 - bounds.y1) * sy - padPt),
    left: f(bounds.x0 * sx - padPt),
  };
}

/**
 * Apply per-page margins (null = leave the page alone) and return the new PDF.
 * `cutMedia` also sets the MediaBox (and Bleed/Trim boxes), so the cut-off part
 * is gone for every viewer and printer, not just hidden.
 */
export async function applyCrop(bytes: Uint8Array | ArrayBuffer, crops: (Margins | null)[], opts: { cutMedia: boolean }): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  src.getPages().forEach((page, i) => {
    const m = crops[i];
    if (!m) return;
    const box = page.getCropBox();
    const pdfM = clampMargins(viewMarginsToPdf(m, page.getRotation().angle), box.width, box.height, 1);
    const r = cropRect(box, pdfM);
    page.setCropBox(r.x, r.y, r.width, r.height);
    if (opts.cutMedia) {
      page.setMediaBox(r.x, r.y, r.width, r.height);
      page.setBleedBox(r.x, r.y, r.width, r.height);
      page.setTrimBox(r.x, r.y, r.width, r.height);
    }
  });
  // A fresh document drops any leftover encryption dictionary (see pdf.lib watermark).
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, src.getPageIndices());
  pages.forEach(p => out.addPage(p));
  return out.save();
}
