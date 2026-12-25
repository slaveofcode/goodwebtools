import { describe, it, expect } from 'vitest';
import { PDFDocument, degrees } from 'pdf-lib';
import { applyMatrix, loadEditablePdf, pageView, viewMatrix, PdfPasswordError } from './page-view.lib';

const box = { x: 10, y: 20, width: 200, height: 300 };

describe('viewMatrix', () => {
  // The bottom-left corner of the page as shown, in the page's own coordinates.
  it.each([
    [0, [10, 20], [210, 320]],
    [90, [210, 20], [10, 320]],
    [180, [210, 320], [10, 20]],
    [270, [10, 320], [210, 20]],
    [-90, [10, 320], [210, 20]],
    [450, [210, 20], [10, 320]],
  ])('maps the shown corners at %i°', (rot, bl, tr) => {
    const m = viewMatrix(box, rot);
    const turned = Math.abs(rot / 90) % 2 === 1;
    expect(applyMatrix(m, 0, 0)).toEqual(bl);
    expect(applyMatrix(m, turned ? 300 : 200, turned ? 200 : 300)).toEqual(tr);
  });
  it('scales when the page has a UserUnit', () => {
    expect(applyMatrix(viewMatrix(box, 0, 2), 400, 600)).toEqual([210, 320]);
  });
});

describe('pageView', () => {
  it('uses the CropBox clipped to the MediaBox and swaps the sides of turned pages', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([400, 600]);
    p.setCropBox(50, 60, 1000, 200);
    p.setRotation(degrees(90));
    const v = pageView(p);
    expect(v.box).toEqual({ x: 50, y: 60, width: 350, height: 200 });
    expect([v.width, v.height]).toEqual([200, 350]);
  });
  it('falls back to the MediaBox when the CropBox lies outside it', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([400, 600]);
    p.setCropBox(900, 900, 10, 10);
    expect(pageView(p).box).toEqual({ x: 0, y: 0, width: 400, height: 600 });
  });
});

describe('loadEditablePdf', () => {
  it('opens a normal file without the fallback', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const bytes = await doc.save();
    const re = await loadEditablePdf(bytes, () => { throw new Error('not needed'); });
    expect(re.getPageCount()).toBe(1);
  });
  it('uses the fallback for a file pdf-lib cannot parse', async () => {
    const doc = await PDFDocument.create();
    doc.addPage(); doc.addPage();
    const good = await doc.save();
    const re = await loadEditablePdf(new Uint8Array([1, 2, 3]), async () => good);
    expect(re.getPageCount()).toBe(2);
  });
  it('refuses an encrypted file with PdfPasswordError', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    const ctx = doc.context;
    ctx.trailerInfo.Encrypt = ctx.register(ctx.obj({ Filter: 'Standard' }));
    const bytes = await doc.save({ useObjectStreams: false });
    await expect(loadEditablePdf(bytes, async () => bytes)).rejects.toBeInstanceOf(PdfPasswordError);
  });
});
