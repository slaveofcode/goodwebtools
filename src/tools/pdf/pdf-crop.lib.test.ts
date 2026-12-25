import { describe, it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { mmToPt, ptToMm, viewMarginsToPdf, cropRect, pagesForScope, contentBounds, autoMargins, clampMargins, applyCrop, type Margins } from './pdf-crop.lib';

const m = (top: number, right: number, bottom: number, left: number): Margins => ({ top, right, bottom, left });

describe('units', () => {
  it('converts mm and points', () => {
    expect(mmToPt(25.4)).toBeCloseTo(72);
    expect(ptToMm(72)).toBeCloseTo(25.4);
  });
});

describe('viewMarginsToPdf', () => {
  it('keeps margins on an unrotated page', () => {
    expect(viewMarginsToPdf(m(1, 2, 3, 4), 0)).toEqual(m(1, 2, 3, 4));
  });
  it('maps a page shown turned 90° clockwise', () => {
    // shown top = the page's left edge, shown right = its top edge…
    expect(viewMarginsToPdf(m(1, 2, 3, 4), 90)).toEqual({ left: 1, top: 2, right: 3, bottom: 4 });
  });
  it('maps 180° and 270°', () => {
    expect(viewMarginsToPdf(m(1, 2, 3, 4), 180)).toEqual(m(3, 4, 1, 2));
    expect(viewMarginsToPdf(m(1, 2, 3, 4), 270)).toEqual({ right: 1, bottom: 2, left: 3, top: 4 });
    expect(viewMarginsToPdf(m(1, 2, 3, 4), -90)).toEqual(viewMarginsToPdf(m(1, 2, 3, 4), 270));
  });
});

describe('cropRect', () => {
  it('shrinks a box by its margins (PDF y grows upward)', () => {
    expect(cropRect({ x: 0, y: 0, width: 600, height: 800 }, m(10, 20, 30, 40))).toEqual({ x: 40, y: 30, width: 540, height: 760 });
  });
  it('respects a box that does not start at the origin', () => {
    expect(cropRect({ x: 100, y: 50, width: 200, height: 200 }, m(0, 0, 0, 10))).toEqual({ x: 110, y: 50, width: 190, height: 200 });
  });
});

describe('clampMargins', () => {
  it('never lets the crop get smaller than the minimum', () => {
    const c = clampMargins(m(500, 0, 500, -5), 600, 800, 20);
    expect(c.left).toBe(0);
    expect(800 - c.top - c.bottom).toBeGreaterThanOrEqual(20);
  });
});

describe('pagesForScope', () => {
  it('picks this page, all, odd and even pages (0-indexed)', () => {
    expect(pagesForScope('this', 2, 5)).toEqual([2]);
    expect(pagesForScope('all', 0, 3)).toEqual([0, 1, 2]);
    expect(pagesForScope('odd', 0, 5)).toEqual([0, 2, 4]);
    expect(pagesForScope('even', 0, 5)).toEqual([1, 3]);
  });
});

function img(w: number, h: number, dark: [number, number, number, number]) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const [x0, y0, x1, y1] = dark;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; }
  return data;
}

describe('contentBounds', () => {
  it('finds the box around non-white pixels', () => {
    expect(contentBounds(img(20, 10, [3, 2, 8, 6]), 20, 10)).toEqual({ x0: 3, y0: 2, x1: 8, y1: 6 });
  });
  it('returns null for a blank page', () => {
    expect(contentBounds(new Uint8ClampedArray(10 * 10 * 4).fill(255), 10, 10)).toBeNull();
  });
});

describe('autoMargins', () => {
  it('turns pixel bounds into point margins with padding', () => {
    // 100×200 px image of a 50×100 pt page: 1 px = 0.5 pt
    const r = autoMargins({ x0: 10, y0: 20, x1: 89, y1: 179 }, 100, 200, 50, 100, 1);
    expect(r).toEqual({ top: 9, right: 4, bottom: 9, left: 4 });
  });
  it('gives zero margins for a blank page', () => {
    expect(autoMargins(null, 10, 10, 10, 10, 2)).toEqual(m(0, 0, 0, 0));
  });
});

describe('applyCrop', () => {
  async function sample(rotate = 0) {
    const doc = await PDFDocument.create();
    doc.addPage([600, 800]);
    const p = doc.addPage([600, 800]);
    if (rotate) p.setRotation(degrees(rotate));
    return doc.save();
  }

  it('sets the CropBox on the chosen pages only', async () => {
    const out = await PDFDocument.load(await applyCrop(await sample(), [m(10, 20, 30, 40), null], { cutMedia: false }));
    const [a, b] = out.getPages();
    expect(a.getCropBox()).toEqual({ x: 40, y: 30, width: 540, height: 760 });
    expect(a.getMediaBox()).toEqual({ x: 0, y: 0, width: 600, height: 800 });
    expect(b.getCropBox()).toEqual({ x: 0, y: 0, width: 600, height: 800 });
  });

  it('also cuts the MediaBox when asked', async () => {
    const out = await PDFDocument.load(await applyCrop(await sample(), [m(10, 10, 10, 10), m(0, 0, 0, 0)], { cutMedia: true }));
    expect(out.getPages()[0].getMediaBox()).toEqual({ x: 10, y: 10, width: 580, height: 780 });
  });

  it('maps margins drawn on a rotated page', async () => {
    const out = await PDFDocument.load(await applyCrop(await sample(90), [null, m(50, 0, 0, 0)], { cutMedia: false }));
    // shown top of a 90° page is its left edge
    expect(out.getPages()[1].getCropBox()).toEqual({ x: 50, y: 0, width: 550, height: 800 });
  });
});
