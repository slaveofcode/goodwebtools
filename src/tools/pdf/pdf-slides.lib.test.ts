// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { degrees, PDFDocument, rgb, StandardFonts, TextRenderingMode, setTextRenderingMode } from 'pdf-lib';
import { fontOf, readPageText, toBoxes, type SlideRun } from './pdf-slides.lib';

// pdf.js needs this ES2024 method to read fonts, and Node 20 (used in CI) has no such method.
const buffers = ArrayBuffer.prototype as { transferToFixedLength?: (size?: number) => ArrayBuffer };
buffers.transferToFixedLength ??= function (this: ArrayBuffer, size = this.byteLength) {
  const out = new Uint8Array(size);
  out.set(new Uint8Array(this, 0, Math.min(size, this.byteLength)));
  return out.buffer;
};

async function read(draw: (page: import('pdf-lib').PDFPage, doc: PDFDocument) => Promise<void> | void, rotate = 0) {
  const doc = await PDFDocument.create(), page = doc.addPage([600, 400]);
  await draw(page, doc);
  if (rotate) page.setRotation(degrees(rotate));
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: await doc.save(), verbosity: 0 }).promise, p = await pdf.getPage(1);
  const ops = await p.getOperatorList();
  return readPageText(ops, pdfjs.OPS, id => p.commonObjs.get(id), p.getViewport({ scale: 1 }).transform, () => true);
}
const round = (r: SlideRun) => ({ text: r.text, x: Math.round(r.x), y: Math.round(r.y), size: Math.round(r.size), angle: Math.round(r.angle), color: r.color });

describe('readPageText', () => {
  it('finds text with its place, size, colour and font, and which drawing steps to leave out', async () => {
    const { runs, skip } = await read(async (p, d) => { p.drawText('Hello world', { x: 50, y: 300, size: 20, color: rgb(1, 0, 0), font: await d.embedFont(StandardFonts.HelveticaBold) }); });
    expect(runs.map(round)).toEqual([{ text: 'Hello world', x: 50, y: 100, size: 20, angle: 0, color: 'FF0000' }]);
    expect(runs[0]).toMatchObject({ font: 'Arial', bold: true, italic: false, alpha: 1 });
    // Helvetica-Bold widths: H722 e556 l278 l278 o611 space278 w778 o611 r389 l278 d611 = 5390
    expect(runs[0].width).toBeCloseTo(107.8, 1); expect(skip.size).toBe(1);
  });
  it('understands turned pages and turned text', async () => {
    const turned = await read(p => p.drawText('Side', { x: 50, y: 300, size: 20 }), 90);
    expect(turned.runs.map(round)).toEqual([{ text: 'Side', x: 300, y: 50, size: 20, angle: 90, color: '000000' }]);
    const up = await read(p => p.drawText('Up', { x: 100, y: 100, size: 10, rotate: degrees(90) }));
    expect(round(up.runs[0])).toMatchObject({ x: 100, y: 300, angle: -90 });
  });
  it('leaves hidden text (as under a scan) out of both, and outline-only text in the picture', async () => {
    const hidden = await read(p => { p.pushOperators(setTextRenderingMode(TextRenderingMode.Invisible)); p.drawText('secret', { x: 10, y: 10 }); });
    expect(hidden.runs).toEqual([]); expect(hidden.hidden).toBe(1);
    const outline = await read(p => { p.pushOperators(setTextRenderingMode(TextRenderingMode.Outline)); p.drawText('outline', { x: 10, y: 10 }); });
    expect(outline.runs).toEqual([]); expect(outline.skip.size).toBe(0);
  });
  it('letters that are filled and also outlined, or drawn twice, give one text and leave nothing behind', async () => {
    const { runs, skip } = await read(p => {
      p.drawText('Title', { x: 10, y: 10 }); p.drawText('Title', { x: 10.3, y: 10 });
      p.pushOperators(setTextRenderingMode(TextRenderingMode.Outline)); p.drawText('Title', { x: 10, y: 10 });
    });
    expect(runs).toHaveLength(1); expect(skip.size).toBe(3);
  });
  it('text under a picture stays hidden', async () => {
    const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
    const { runs } = await read(async (p, d) => { p.drawText('covered', { x: 50, y: 300 }); p.drawText('free', { x: 50, y: 50 }); p.drawImage(await d.embedPng(png), { x: 0, y: 200, width: 600, height: 200 }); });
    expect(runs.map(r => r.text)).toEqual(['free']);
  });
});

describe('fontOf', () => {
  it('gives names PowerPoint knows', () => {
    const f = (name: string, more = {}) => fontOf({ name, ...more });
    expect(f('ABCDEF+Calibri-BoldItalic')).toMatchObject({ font: 'Calibri', bold: true, italic: true });
    expect(f('TimesNewRomanPS-BoldMT')).toMatchObject({ font: 'Times New Roman', bold: true }); expect(f('ArialMT')).toMatchObject({ font: 'Arial', bold: false });
    expect(f('XYZABC+OpenSans-Regular')).toMatchObject({ font: 'Open Sans', bold: false }); expect(f('Helvetica-Oblique')).toMatchObject({ font: 'Arial', italic: true });
    expect(f('CMR10', { fallbackName: 'serif' })).toMatchObject({ font: 'Times New Roman' }); expect(f('g_d0_f1', { fallbackName: 'monospace' }).font).toBe('Courier New'); expect(f('').font).toBe('Arial');
  });
});

describe('toBoxes', () => {
  const run = (text: string, x: number, y: number, more: Partial<SlideRun> = {}): SlideRun => ({ text, x, y, width: text.length * 5, size: 10, angle: 0, color: '000000', alpha: 1, font: 'Arial', bold: false, italic: false, ...more });
  const texts = (runs: SlideRun[]) => toBoxes(runs).map(b => b.lines.map(l => l.runs.map(r => r.text).join('|')));
  it('joins pieces of a line, keeps a change of style apart, and leaves table columns alone', () => {
    expect(texts([run('Hel', 0, 20), run('lo', 15, 20), run('bold', 30, 20, { bold: true }), run('far', 200, 20)])).toEqual([['Hello |bold'], ['far']]);
  });
  it('puts the lines of a paragraph in one box with their spacing', () => {
    const [b] = toBoxes([run('first line', 10, 20), run('second line', 10, 34), run('third', 10, 48)]);
    expect(b).toMatchObject({ align: 'l', x: 10, step: 14, angle: 0 }); expect(b.lines).toHaveLength(3);
  });
  it('sees centred and right-aligned text', () => {
    expect(toBoxes([run('a long title', 70, 20), run('short', 87.5, 34)])[0]).toMatchObject({ align: 'ctr' });
    expect(toBoxes([run('a long title', 70, 20), run('short', 105, 34)])[0]).toMatchObject({ align: 'r' });
  });
  it('a paragraph whose first line is moved in stays one box', () => {
    const [b, ...rest] = toBoxes([run('indented first line', 30, 20, { width: 80 }), run('the second line here', 10, 34, { width: 100 }), run('end', 10, 48)]);
    expect(rest).toEqual([]); expect(b).toMatchObject({ align: 'l', x: 10, indent: 20 }); expect(b.lines).toHaveLength(3);
  });
  it('starts a new box after a gap, at another size, and in another column', () => {
    expect(texts([run('Title', 0, 20, { size: 20, width: 50 }), run('body', 0, 40), run('more', 0, 54), run('later', 0, 90), run('col', 100, 40), run('two', 100, 54)])).toEqual([['Title'], ['body', 'more'], ['col', 'two'], ['later']]);
  });
  it('marks raised and lowered small text', () => {
    const [b] = toBoxes([run('x', 0, 20), run('2', 5, 16, { size: 6, width: 3 }), run('H', 9, 20), run('2', 14, 22, { size: 6, width: 3 })]);
    expect(b.lines).toHaveLength(1); expect(b.lines[0].runs.map(r => [r.text, r.shift])).toEqual([['x', 0], ['2', 1], ['H', 0], ['2', -1]]);
  });
  it('turned text keeps its angle and lines follow the turned direction', () => {
    const [b] = toBoxes([run('up', 20, 200, { angle: -90 }), run('next', 34, 200, { angle: -90 })]);
    expect(b.angle).toBe(-90); expect(b.lines).toHaveLength(2);
  });
});
