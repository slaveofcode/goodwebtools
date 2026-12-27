// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import * as mupdf from 'mupdf';
import { convertEpub, inspectEpub, type EpubPdfOptions } from './epub-pdf.lib';
import { pdfTextAt } from '../../../e2e/pdf-text';
import { makeEpub } from '../../../e2e/epub';

const O: EpubPdfOptions = { width: 419.5, height: 595.3, size: 11, margin: 40, font: 'book', spacing: null, numbers: true };

describe('inspectEpub', () => {
  it('reads title and author, and finds nothing wrong with a normal book', () => {
    expect(inspectEpub(makeEpub())).toEqual({ title: 'Buku & Uji', author: 'Penulis Satu', locked: false, fixed: false, scripts: [] });
  });
  it('sees a copy lock, but not when only the fonts are scrambled', () => {
    const enc = (alg: string) => `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><enc:EncryptedData xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptionMethod Algorithm="${alg}"/></enc:EncryptedData></encryption>`;
    expect(inspectEpub(makeEpub({ 'META-INF/encryption.xml': enc('http://www.w3.org/2001/04/xmlenc#aes128-cbc') })).locked).toBe(true);
    expect(inspectEpub(makeEpub({ 'META-INF/encryption.xml': enc('http://www.idpf.org/2008/embedding') })).locked).toBe(false);
    expect(inspectEpub(makeEpub({ 'META-INF/rights.xml': '<rights/>' })).locked).toBe(true);
  });
  it('names scripts that will be missing', () => {
    expect(inspectEpub(makeEpub({ 'O/a.xhtml': '<html><body><p>السلام عليكم ไทย Привет 日本</p></body></html>' })).scripts).toEqual(['Arabic', 'Thai']);
  });
  it('refuses other files', () => {
    for (const b of [new Uint8Array(0), strToU8('hello'), zipSync({ 'a.txt': strToU8('x') })]) expect(() => inspectEpub(b)).toThrow('not-epub');
  });
});

describe('convertEpub', () => {
  it('makes a PDF with real text, bookmarks, links and page numbers; scripts do not run', async () => {
    const seen: number[] = [];
    const { bytes, pages } = convertEpub(mupdf, makeEpub(), O, p => seen.push(p));
    expect(pages).toBeGreaterThan(3); expect(seen[seen.length - 1]).toBe(1);
    const text = (await Promise.all(Array.from({ length: pages }, (_, i) => pdfTextAt(bytes, i + 1)))).map(p => p.map(r => r.str).join(' '));
    expect(text.join(' ')).toContain('Bab Satu'); expect(text.join(' ')).toContain('Привет'); expect(text.join(' ')).not.toContain('BAD');
    expect(text[1]).toMatch(/\b2$/);

    const doc = mupdf.Document.openDocument(bytes, 'application/pdf') as mupdf.PDFDocument;
    expect(doc.countPages()).toBe(pages); expect(doc.getMetaData('info:Title')).toBe('Buku & Uji'); expect(doc.getMetaData('info:Author')).toBe('Penulis Satu');
    const outline = doc.loadOutline()!;
    expect(outline.map(o => [o.title, (o.down ?? []).map(d => d.title)])).toEqual([['Bab Satu', ['Bagian Dua']], ['Bab Dua', []]]);
    const chapter2 = text.findIndex(t => t.includes('Bab Dua') && t.includes('miring'));
    expect(outline[1].page).toBe(chapter2);
    const links = Array.from({ length: pages }, (_, i) => doc.loadPage(i).getLinks()).flat();
    expect(links.some(l => l.isExternal() && l.getURI() === 'https://example.com/')).toBe(true);
    expect(links.filter(l => !l.isExternal()).map(l => doc.resolveLink(l))).toContain(chapter2);
  });
  it('follows page size, letter size, spacing and page numbers', async () => {
    const small = convertEpub(mupdf, makeEpub(), O), large = convertEpub(mupdf, makeEpub(), { ...O, size: 18 }), airy = convertEpub(mupdf, makeEpub(), { ...O, spacing: 2 }), a4 = convertEpub(mupdf, makeEpub(), { ...O, width: 595.3, height: 841.9, numbers: false });
    expect(large.pages).toBeGreaterThan(small.pages); expect(airy.pages).toBeGreaterThan(small.pages); expect(a4.pages).toBeLessThan(small.pages);
    const doc = mupdf.Document.openDocument(a4.bytes, 'application/pdf');
    expect(doc.loadPage(0).getBounds().map(Math.round)).toEqual([0, 0, 595, 842]);
    expect((await pdfTextAt(a4.bytes, 2)).some(r => r.str.trim() === '2')).toBe(false);
    // Text keeps clear of the margin.
    const xs = (await pdfTextAt(small.bytes, 1)).map(r => r.x); expect(Math.min(...xs)).toBeGreaterThanOrEqual(39);
  });
  it('can use one kind of letter for the whole book', () => {
    const fonts = (font: EpubPdfOptions['font']) => { const s = new TextDecoder('latin1').decode(convertEpub(mupdf, makeEpub(), { ...O, font }).bytes); return new Set(s.match(/\/BaseFont\s*\/[\w+-]+/g)); };
    const a = [...fonts('serif')].join(), b = [...fonts('sans')].join();
    expect(a).toMatch(/NimbusRoman/); expect(b).toMatch(/NimbusSans/); expect(b).not.toMatch(/NimbusRoman/);
  });
});
