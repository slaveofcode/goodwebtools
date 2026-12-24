import { describe, it, expect } from 'vitest';
import { wrapText, pdfSafe, FlowPdf, A4 } from './doc-pdf.lib';

const mono = (s: string) => s.length; // 1 unit per character

describe('wrapText', () => {
  it('keeps short lines whole and wraps on word boundaries', () => {
    expect(wrapText('hello world', 20, mono)).toEqual(['hello world']);
    expect(wrapText('aaa bbb ccc ddd', 7, mono)).toEqual(['aaa bbb', 'ccc ddd']);
  });
  it('honours explicit newlines and keeps blank lines', () => {
    expect(wrapText('one\n\ntwo', 20, mono)).toEqual(['one', '', 'two']);
  });
  it('breaks a single word longer than the line', () => {
    expect(wrapText('abcdefghij', 4, mono)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('collapses repeated spaces', () => {
    expect(wrapText('a    b', 10, mono)).toEqual(['a b']);
  });
});

describe('pdfSafe', () => {
  const set = new Set([...'abcdefghijklmnopqrstuvwxyz ,.-é–'].map(c => c.codePointAt(0)!));
  it('keeps supported characters, maps known look-alikes and drops the rest', () => {
    expect(pdfSafe('café – ok', set)).toBe('café – ok');
    expect(pdfSafe('a\u2010b', set)).toBe('a-b');
    expect(pdfSafe('hi 😀 there', set)).toBe('hi  there');
    expect(pdfSafe('a\tb', set)).toBe('a b');
    expect(pdfSafe('a\nb', set)).toBe('a\nb');
  });
});

async function extract(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdf = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    pages.push(tc.items.map(i => ('str' in i ? i.str : '')).join(' '));
  }
  return pages;
}

describe('FlowPdf', () => {
  it('writes selectable A4 text and adds pages when the content is long', async () => {
    const f = await FlowPdf.create();
    f.text('Pengalaman Kerja', { size: 14, font: 'bold' });
    f.row('Staf Administrasi, PT Maju', 'Jan 2024 – Sekarang', { font: 'bold' });
    for (let i = 0; i < 120; i++) f.bullet(`Baris nomor ${i} — mengelola data dan arsip kantor 😀`);
    const bytes = await f.save();
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    const [w, h] = [doc.getPage(0).getWidth(), doc.getPage(0).getHeight()];
    expect([Math.round(w), Math.round(h)]).toEqual([Math.round(A4[0]), Math.round(A4[1])]);
    const pages = await extract(bytes);
    expect(pages[0]).toContain('Pengalaman Kerja');
    expect(pages[0]).toContain('Jan 2024 – Sekarang');
    expect(pages.at(-1)).toContain('Baris nomor 119');
  });
});
