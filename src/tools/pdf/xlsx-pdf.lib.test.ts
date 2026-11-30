// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
import { readSheets, planPages, toWinAnsi, sheetsToPdf, PAGE_SIZES } from './xlsx-pdf.lib';

function workbook(rows: (string | number)[][], name = 'Data', extra?: (string | number)[][]) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  if (extra) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(extra), 'Other');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}

describe('readSheets', () => {
  it('reads every sheet as text, trimming empty rows and columns', () => {
    const sheets = readSheets(workbook([['Name', 'Qty'], ['Kopi', 3], ['Teh', 12.5], [], []], 'Stok', [['a']]));
    expect(sheets.map(s => s.name)).toEqual(['Stok', 'Other']);
    expect(sheets[0].rows).toEqual([['Name', 'Qty'], ['Kopi', '3'], ['Teh', '12.5']]);
    expect(sheets[0].colWidths).toHaveLength(2);
  });
  it('skips an empty sheet', () => {
    expect(readSheets(workbook([[]], 'Blank', [['x']])).map(s => s.name)).toEqual(['Other']);
  });
});

describe('planPages', () => {
  const a4 = { page: PAGE_SIZES.a4, landscape: false, margin: 36, fontSize: 10, repeatHeader: true };
  it('keeps a narrow sheet at full size and pages through the rows', () => {
    const pages = planPages({ name: 'x', rows: Array.from({ length: 120 }, (_, i) => [`r${i}`, 'b']), colWidths: [10, 10] }, a4);
    expect(pages.every(p => p.scale === 1 && p.colStart === 0 && p.colEnd === 2)).toBe(true);
    expect(pages[0].rowStart).toBe(0);
    expect(pages.at(-1)!.rowEnd).toBe(120);
    expect(pages.length).toBeGreaterThan(1);
  });
  it('shrinks a wide sheet to fit the page width (down to 60%)', () => {
    const pages = planPages({ name: 'x', rows: [Array(12).fill('abc')], colWidths: Array(12).fill(10) }, a4);
    expect(pages).toHaveLength(1);
    expect(pages[0].scale).toBeLessThan(1);
    expect(pages[0].scale).toBeGreaterThanOrEqual(0.6);
  });
  it('splits a very wide sheet into column groups instead of shrinking further', () => {
    const pages = planPages({ name: 'x', rows: [Array(40).fill('abc')], colWidths: Array(40).fill(12) }, a4);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0].colStart).toBe(0);
    expect(pages.at(-1)!.colEnd).toBe(40);
    expect(pages.every(p => p.scale >= 0.6)).toBe(true);
  });
});

describe('toWinAnsi', () => {
  it('keeps Latin text (including é, ü, €) and replaces what the PDF font can’t draw', () => {
    expect(toWinAnsi('Rp 1.000 – café € ü')).toEqual({ text: 'Rp 1.000 – café € ü', replaced: 0 });
    expect(toWinAnsi('价格 ok')).toEqual({ text: '?? ok', replaced: 2 });
  });
});

describe('sheetsToPdf', () => {
  it('makes a real PDF with a page per planned page', async () => {
    const sheets = readSheets(workbook([['Name', 'Qty'], ...Array.from({ length: 150 }, (_, i) => [`Item ${i}`, i])]));
    const { bytes, replaced } = await sheetsToPdf(sheets, { page: PAGE_SIZES.a4, landscape: false, gridlines: true, repeatHeader: true });
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 });
    expect(replaced).toBe(0);
  });
  it('turns the page for landscape', async () => {
    const { bytes } = await sheetsToPdf(readSheets(workbook([['a']])), { page: PAGE_SIZES.a4, landscape: true, gridlines: false, repeatHeader: false });
    expect((await PDFDocument.load(bytes)).getPage(0).getSize()).toEqual({ width: 841.89, height: 595.28 });
  });
});
