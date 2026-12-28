import { describe, it, expect } from 'vitest';
import { artPdf, artSvg, fitSize, fitBlock, loadMeasure, rectPath, starPath, circlePath, countImageText, type ArtPage } from './art.lib';

const text = (t: string, over = {}) => ({ kind: 'text' as const, x: 50, y: 20, text: t, size: 12, font: 'serif' as const, color: '#102030', align: 'center' as const, ...over });

describe('art drawing', () => {
  it('measures with the real font widths', async () => {
    const m = await loadMeasure();
    // Helvetica digits are 556/1000 em wide, Times digits 500/1000 (Adobe font metrics).
    expect(m('00', 10, 'sans')).toBeCloseTo((2 * 0.556 * 10 * 25.4) / 72, 4);
    expect(m('00', 10, 'serif')).toBeCloseTo((2 * 0.5 * 10 * 25.4) / 72, 4);
  });
  it('shrinks one line to fit, but not below the minimum', async () => {
    const m = await loadMeasure();
    const s = fitSize('A very long name indeed for a certificate', 60, 40, 8, 'serifBold', m);
    expect(s).toBeLessThan(40);
    expect(m('A very long name indeed for a certificate', s, 'serifBold')).toBeLessThanOrEqual(60.001);
    expect(fitSize('x'.repeat(500), 10, 40, 8, 'serif', m)).toBe(8);
  });
  it('wraps and shrinks a block to its box', async () => {
    const m = await loadMeasure();
    const r = fitBlock('kata '.repeat(120), 100, 30, 16, 6, 'sans', m);
    expect(r.height).toBeLessThanOrEqual(30);
    for (const l of r.lines) expect(m(l, r.size, 'sans')).toBeLessThanOrEqual(100.001);
  });
  it('escapes text in the SVG', () => {
    const svg = artSvg({ w: 100, h: 50, ops: [text('<b>&"')] }, () => 10);
    expect(svg).toContain('&lt;b&gt;&amp;&quot;');
    expect(svg).toContain('viewBox="0 0 100 50"');
  });
  it('makes a PDF page of the right size with real text', async () => {
    const page: ArtPage = { w: 297, h: 210, ops: [{ kind: 'path', d: rectPath(0, 0, 297, 210), fill: '#ffeecc' }, { kind: 'path', d: starPath(50, 50, 10, 5, 8), stroke: '#aa0000', lineWidth: 0.5 }, { kind: 'path', d: circlePath(20, 20, 5), fill: '#000000', opacity: 0.3 }, text('Sertifikat Peserta')] };
    const bytes = await artPdf([page, page]);
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: bytes, verbosity: 0 }).promise;
    expect(doc.numPages).toBe(2);
    const p = await doc.getPage(1);
    expect((p.view[2] / 72) * 25.4).toBeCloseTo(297, 1);
    expect((await p.getTextContent()).items.map(i => ('str' in i ? i.str : '')).join('')).toBe('Sertifikat Peserta');
  });
  it('counts texts the PDF font cannot draw', () => {
    expect(countImageText([{ w: 1, h: 1, ops: [text('Aman é “ok”'), text('بسم الله'), text('🎂')] }])).toBe(2);
  });
});
