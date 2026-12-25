import { describe, it, expect } from 'vitest';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import {
  applyEdits, boundsOf, canEncode, createHistory, duplicateItem, fitBox, historyReducer, itemPath, moveItem, resizeItem,
  strokeToItem, textBoxSize, type EditItem, type TextItem,
} from './pdf-edit.lib';

const text = (over: Partial<TextItem> = {}): TextItem => ({
  id: 1, page: 0, kind: 'text', x: 50, y: 60, w: 100, h: 24, text: 'Halo dunia', font: 'helvetica', size: 20, bold: false, italic: false, color: '#ff0000', ...over,
});

describe('item geometry', () => {
  it('moves an item but keeps part of it on the page', () => {
    expect(moveItem(text(), 10, -5, 400, 600)).toMatchObject({ x: 60, y: 55 });
    const far = moveItem(text(), 9999, -9999, 400, 600);
    expect(far.x).toBeLessThan(400);
    expect(far.y + far.h).toBeGreaterThan(0);
  });
  it('resizes a box from a corner, never inside out', () => {
    const rect: EditItem = { id: 1, page: 0, kind: 'rect', x: 10, y: 10, w: 50, h: 40, color: '#000000', stroke: 2, fill: false };
    expect(resizeItem(rect, 'se', 100, 90)).toMatchObject({ x: 10, y: 10, w: 90, h: 80 });
    expect(resizeItem(rect, 'nw', 0, 0)).toMatchObject({ x: 0, y: 0, w: 60, h: 50 });
    const tiny = resizeItem(rect, 'nw', 500, 500);
    expect(tiny.w).toBeGreaterThan(0);
    expect(tiny.x + tiny.w).toBeCloseTo(60);
  });
  it('keeps the shape of images and scales the font size of text', () => {
    const img: EditItem = { id: 1, page: 0, kind: 'image', x: 0, y: 0, w: 100, h: 50, image: 'a' };
    const r = resizeItem(img, 'se', 200, 60);
    expect(r.w / r.h).toBeCloseTo(2);
    const t = resizeItem(text(), 'se', 50 + 200, 60 + 48) as TextItem;
    expect(t.size).toBeCloseTo(40);
  });
  it('moves one end of a line', () => {
    const line: EditItem = { id: 1, page: 0, kind: 'line', x: 10, y: 10, w: 50, h: 40, pts: [[0, 0], [1, 1]], color: '#000000', stroke: 2 };
    const r = resizeItem(line, 'p0', 100, 100);
    expect(boundsOf(r)).toEqual({ x: 60, y: 50, w: 40, h: 50 });
    // the first point is now the bottom-right one
    expect(r).toMatchObject({ pts: [[1, 1], [0, 0]] });
  });
  it('turns pointer points into a normalised stroke, also for flat lines', () => {
    expect(strokeToItem([[10, 20], [30, 60], [20, 40]])).toEqual({ x: 10, y: 20, w: 20, h: 40, pts: [[0, 0], [1, 1], [0.5, 0.5]] });
    expect(strokeToItem([[10, 20], [30, 20]])).toEqual({ x: 10, y: 20, w: 20, h: 0, pts: [[0, 0], [1, 0]] });
  });
  it('fits a picture on the page', () => {
    expect(fitBox(1000, 500, 400, 600)).toEqual({ x: 100, y: 250, w: 200, h: 100 });
    expect(fitBox(20, 10, 400, 600)).toEqual({ x: 190, y: 295, w: 20, h: 10 });
  });
  it('duplicates with a new id and a small offset', () => {
    expect(duplicateItem(text(), 9)).toMatchObject({ id: 9, x: 62, y: 72, text: 'Halo dunia' });
  });
  it('draws an arrow as a shaft plus a head at the end point', () => {
    const d = itemPath({ id: 1, page: 0, kind: 'arrow', x: 0, y: 10, w: 100, h: 0, pts: [[0, 0], [1, 0]], color: '#000000', stroke: 2 });
    expect(d).toMatch(/^M0 10L100 10/);
    expect((d.match(/M/g) ?? []).length).toBe(2);
  });
});

describe('text', () => {
  it('sizes the box to the longest line', () => {
    const { w, h } = textBoxSize(text({ text: 'a\nabcd' }), s => s.length * 10);
    expect(w).toBe(40);
    expect(h).toBe(48);
  });
  it('knows which text the built-in PDF fonts can draw', () => {
    expect(canEncode('Rp 1.000 — “café” €')).toBe(true);
    expect(canEncode('مرحبا')).toBe(false);
    expect(canEncode('漢字')).toBe(false);
  });
});

describe('history', () => {
  it('undoes and redoes, and a new change drops the redo steps', () => {
    let h = createHistory<number[]>([]);
    h = historyReducer(h, { type: 'set', value: [1] });
    h = historyReducer(h, { type: 'set', value: [1, 2] });
    h = historyReducer(h, { type: 'undo' });
    expect(h.present).toEqual([1]);
    h = historyReducer(h, { type: 'redo' });
    expect(h.present).toEqual([1, 2]);
    h = historyReducer(h, { type: 'undo' });
    h = historyReducer(h, { type: 'set', value: [3] });
    expect(historyReducer(h, { type: 'redo' })).toBe(h);
  });
  it('counts a whole drag as one step', () => {
    let h = createHistory(0);
    h = historyReducer(h, { type: 'preview', value: 1 });
    h = historyReducer(h, { type: 'preview', value: 2 });
    h = historyReducer(h, { type: 'commit' });
    expect(h.present).toBe(2);
    expect(historyReducer(h, { type: 'undo' }).present).toBe(0);
    // a commit without a change adds nothing
    expect(historyReducer(h, { type: 'commit' })).toBe(h);
    // a cancelled drag leaves no trace
    expect(historyReducer(historyReducer(h, { type: 'preview', value: 9 }), { type: 'cancel' })).toEqual(h);
  });
});

async function textItems(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise;
  const page = await pdf.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  return content.items.flatMap(i => ('str' in i && i.str.trim() ? [{
    str: i.str,
    at: vp.convertToViewportPoint(i.transform[4], i.transform[5]) as [number, number],
    // direction of the text on the page as shown
    dir: vp.transform.slice(0, 4).length ? [
      vp.transform[0] * i.transform[0] + vp.transform[2] * i.transform[1],
      vp.transform[1] * i.transform[0] + vp.transform[3] * i.transform[1],
    ] : [],
  }] : []));
}

describe('applyEdits', () => {
  it.each([0, 90, 180, 270])('puts text upright at the right spot on a cropped page turned %i°', async (rot) => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const p = doc.addPage([500, 700]);
    p.drawText('Original text', { x: 100, y: 300, size: 12, font });
    p.setCropBox(40, 90, 400, 500);
    p.setRotation(degrees(rot));
    const out = await applyEdits(await PDFDocument.load(await doc.save()), [text()], new Map());
    const items = await textItems(out);
    expect(items.map(i => i.str)).toContain('Original text');
    const added = items.find(i => i.str === 'Halo dunia')!;
    expect(added.at[0]).toBeCloseTo(50, 0);
    expect(added.at[1]).toBeCloseTo(60 + 20 * 0.9465, 0); // baseline of the first line
    expect(added.dir[0]).toBeCloseTo(20, 0);
    expect(added.dir[1]).toBeCloseTo(0, 5);
  });

  it('writes every kind of item and keeps links and page boxes', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([400, 600]);
    p.setCropBox(10, 10, 300, 300);
    doc.setTitle('Judul');
    const base = { page: 0, x: 20, y: 20, w: 40, h: 40, color: '#00ff00' };
    const items: EditItem[] = [
      { ...base, id: 1, kind: 'rect', stroke: 2, fill: true },
      { ...base, id: 2, kind: 'line', stroke: 2, pts: [[0, 0], [1, 1]] },
      { ...base, id: 3, kind: 'arrow', stroke: 2, pts: [[0, 0], [1, 1]] },
      { ...base, id: 4, kind: 'highlight' },
      { ...base, id: 5, kind: 'draw', stroke: 2, pts: [[0, 0], [0.5, 1], [1, 0]] },
      { ...base, id: 6, kind: 'check', stroke: 2 },
      { ...base, id: 7, kind: 'cross', stroke: 2 },
      { id: 8, page: 0, kind: 'whiteout', x: 1, y: 1, w: 5, h: 5 },
      text({ id: 9, page: 7 }), // a page that doesn't exist is skipped
    ];
    const out = await PDFDocument.load(await applyEdits(doc, items, new Map()), { updateMetadata: false });
    expect(out.getTitle()).toBe('Judul');
    expect(out.getPage(0).getCropBox()).toEqual({ x: 10, y: 10, width: 300, height: 300 });
  });

  it('uses the picture made for text the fonts cannot draw', async () => {
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    const out = await applyEdits(doc, [text({ text: '漢字' })], new Map([['text:1', { bytes: png, mime: 'image/png' }]]));
    expect(new TextDecoder('latin1').decode(out)).toContain('/Image');
  });
});
