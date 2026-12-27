export interface RasterizeOpts {
  scale?: number;
  width?: number;
  height?: number;
  type: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
  background?: string;
}

const UNITS: Record<string, number> = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, rem: 16 };
/** A length in pixels; null for "100%", "auto" and other sizes that depend on the page. */
const length = (s: string | undefined): number | null => {
  const m = s?.trim().match(/^\+?(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z%]*)$/i);
  const n = m ? parseFloat(m[1]) * (UNITS[m[2].toLowerCase()] ?? NaN) : NaN;
  return n > 0 && Number.isFinite(n) ? n : null;
};
/** The opening <svg …> tag; the shapes inside have widths of their own. */
const rootTag = (markup: string) => markup.match(/<svg\b(?:"[^"]*"|'[^']*'|[^>"'])*>/i)?.[0] ?? '';
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find(v => v !== undefined);

/** Read an SVG's intrinsic size from width/height, else viewBox, else 300x150. */
export function parseSvgSize(markup: string): {
  width: number;
  height: number;
  viewBox?: [number, number, number, number];
} {
  const tag = rootTag(markup);
  const w = length(attr(tag, 'width')), h = length(attr(tag, 'height'));
  const parts = attr(tag, 'viewBox')?.trim().split(/[\s,]+/).map(Number);
  const viewBox = parts?.length === 4 && parts.every(n => !Number.isNaN(n)) ? parts as [number, number, number, number] : undefined;
  const ratio = viewBox && viewBox[2] > 0 && viewBox[3] > 0 ? viewBox[2] / viewBox[3] : null;
  if (w && h) return { width: w, height: h, viewBox };
  if (w) return { width: w, height: ratio ? w / ratio : 150, viewBox };
  if (h) return { width: ratio ? h * ratio : 300, height: h, viewBox };
  return { width: ratio ? viewBox![2] : 300, height: ratio ? viewBox![3] : 150, viewBox };
}

/**
 * Prepare SVG markup for rasterization: ensure the SVG namespace is present and
 * force concrete width/height on the root <svg>. Without explicit pixel sizes a
 * viewBox-only or percentage-sized SVG loads as an <img> at 0×0, so drawImage
 * paints nothing and the export comes out blank.
 */
export function prepareForRaster(markup: string, w: number, h: number): string {
  const tag = rootTag(markup), size = parseSvgSize(markup);
  let out = tag.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
  if (!/\sxmlns\s*=/i.test(out)) out = out.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  // Without a viewBox the drawing would keep its size in a bigger or smaller frame.
  if (!size.viewBox) out = out.replace(/^<svg/i, `<svg viewBox="0 0 ${size.width} ${size.height}"`);
  out = out.replace(/\s*(\/?)>$/, ` width="${w}" height="${h}"$1>`);
  return markup.replace(tag, () => out);
}

// Keep the canvas within browser limits so toBlob() doesn't silently return null
// on an oversized canvas. 8192px per side stays under every browser's cap.
const MAX_SIDE = 8192;

/** The picture's size in pixels for these options, and whether it had to be made smaller to fit the limit. */
export function rasterSize(size: { width: number; height: number }, opts: Pick<RasterizeOpts, 'scale' | 'width' | 'height'>): { width: number; height: number; capped: boolean } {
  const k = opts.scale ?? 1;
  let width = opts.width ?? (opts.height ? (size.width * opts.height) / size.height : size.width * k);
  let height = opts.height ?? (opts.width ? (size.height * opts.width) / size.width : size.height * k);
  const over = Math.max(width, height) / MAX_SIDE;
  if (over > 1) { width /= over; height /= over; }
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)), capped: over > 1 };
}

/** Rasterize SVG markup to a PNG/JPEG/WebP blob at a scale or explicit size. */
export function rasterizeSvg(markup: string, opts: RasterizeOpts): Promise<Blob> {
  const { width: targetW, height: targetH } = rasterSize(parseSvgSize(markup), opts);

  // Load via a blob: URL — data: URLs silently fail to load once the encoded
  // string gets large (multi-MB SVGs), so the promise would hang forever. Force
  // the SVG to the target size so it always renders at concrete dimensions.
  const prepared = prepareForRaster(markup, targetW, targetH);
  const url = URL.createObjectURL(new Blob([prepared], { type: 'image/svg+xml' }));

  return new Promise<Blob>((resolve, reject) => {
    const img = new Image();
    const done = (fn: () => void) => { URL.revokeObjectURL(url); fn(); };
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return done(() => reject(new Error('Canvas is not supported in this browser')));
      if (opts.type === 'image/jpeg' || opts.background) {
        ctx.fillStyle = opts.background ?? '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      try {
        canvas.toBlob(
          (b) => done(() => (b ? resolve(b) : reject(new Error('Failed to encode image')))),
          opts.type,
          opts.quality,
        );
      } catch (e) {
        // Tainted canvas (SVG embeds external images) or unsupported type.
        done(() => reject(e instanceof Error ? e : new Error('Failed to encode image')));
      }
    };
    img.onerror = () => done(() => reject(new Error("Couldn't render this SVG.")));
    img.src = url;
  });
}
