import { describe, it, expect, beforeAll } from 'vitest';
import {
  SIZES, SHEETS, sheetLayout, paginate, layoutLabel, encodeCode, helveticaMeasure, formatPrice, parseTable, guessMapping,
  tableToLabels, emptyLabel, buildPages, labelsPdf, pageSvg, countUnprintable, type LabelJob, type LabelData, type LabelLayout,
} from './label.lib';
import type { Measure } from './doc-draw.lib';

let measure: Measure;
beforeAll(async () => { measure = await helveticaMeasure(); });

const sender = { name: 'Toko Contoh', phone: '0812-0000-0001', address: 'Jl. Pengirim No. 2, Bandung' };
const label = (o: Partial<LabelData> = {}): LabelData => ({
  ...emptyLabel(), name: 'Nama Penerima', phone: '0812-0000-0000', address: 'Jl. Contoh No. 1, RT 01/RW 02, Kel. Contoh, Kec. Contoh, Kota Contoh 12345', ...o,
});
const job = (o: Partial<LabelJob> = {}): LabelJob => ({
  type: 'shipping', labels: [label()], sender, codeType: 'none', lang: 'id', page: { kind: 'single', w: 100, h: 150 }, start: 1, cutLines: false, ...o,
});
const LONG = 'Jalan Raya Perumahan Contoh Indah Permai Blok AB Nomor 123 '.repeat(8);

/** Every op must stay inside the label. */
function expectInside(l: LabelLayout, w: number, h: number) {
  for (const o of l.ops) {
    if (o.kind === 'text') {
      const tw = measure(o.text, o.size, o.style);
      const x = o.align === 'left' ? o.x : o.align === 'center' ? o.x - tw / 2 : o.x - tw;
      expect(x, o.text).toBeGreaterThanOrEqual(-0.01);
      expect(x + tw, o.text).toBeLessThanOrEqual(w + 0.01);
      expect(o.y, o.text).toBeLessThanOrEqual(h);
      expect(o.y - o.size * 0.3, o.text).toBeGreaterThanOrEqual(-0.01);
    } else if (o.kind === 'rect') {
      expect(o.x).toBeGreaterThanOrEqual(-0.01); expect(o.x + o.w).toBeLessThanOrEqual(w + 0.01); expect(o.y + o.h).toBeLessThanOrEqual(h + 0.01);
    }
  }
}
const texts = (l: LabelLayout) => l.ops.flatMap(o => (o.kind === 'text' ? [o.text] : [])).join(' ');

describe('sheetLayout', () => {
  it('gives the usual label sizes and exactly fills A4', () => {
    const got = Object.fromEntries(SHEETS.map(s => { const l = sheetLayout(s)!; return [s.id, [l.w.toFixed(1), l.h.toFixed(1), l.slots.length]]; }));
    expect(got).toEqual({
      '2x2': ['105.0', '148.5', 4], '2x4': ['99.1', '67.7', 8], '2x5': ['99.1', '57.0', 10], '3x7': ['63.5', '38.1', 21], '3x8': ['63.5', '33.9', 24], '4x10': ['48.5', '25.4', 40],
    });
    for (const s of SHEETS) {
      const l = sheetLayout(s)!, last = l.slots.at(-1)!;
      expect(last.x + l.w + s.marginX).toBeCloseTo(210);
      expect(last.y + l.h + s.marginY).toBeCloseTo(297);
    }
  });
  it('goes left to right, then down, with the gaps', () => {
    const l = sheetLayout({ cols: 2, rows: 2, marginX: 10, marginY: 10, gapX: 10, gapY: 7 })!;
    expect(l.w).toBe(90); expect(l.h).toBe(135);
    expect(l.slots).toEqual([{ x: 10, y: 10 }, { x: 110, y: 10 }, { x: 10, y: 152 }, { x: 110, y: 152 }]);
  });
  it('refuses grids that leave no room', () => {
    expect(sheetLayout({ cols: 10, rows: 5, marginX: 100, marginY: 0, gapX: 0, gapY: 0 })).toBeNull();
    expect(sheetLayout({ cols: 0, rows: 5, marginX: 0, marginY: 0, gapX: 0, gapY: 0 })).toBeNull();
  });
});

describe('paginate', () => {
  it('starts at the chosen label and carries on to new pages', () => {
    expect(paginate(3, 4, 3)).toEqual([[{ item: 0, slot: 2 }, { item: 1, slot: 3 }], [{ item: 2, slot: 0 }]]);
    expect(paginate(2, 1, 1)).toEqual([[{ item: 0, slot: 0 }], [{ item: 1, slot: 0 }]]);
    expect(paginate(0, 4, 1)).toEqual([]);
    expect(paginate(1, 4, 99)).toEqual([[{ item: 0, slot: 3 }]]);
  });
});

describe('layoutLabel', () => {
  it('keeps everything inside every size, for every type and code', () => {
    const sizes = [...SIZES.map(s => ({ w: s.w, h: s.h })), ...SHEETS.map(s => sheetLayout(s)!)];
    for (const { w, h } of sizes)
      for (const type of ['shipping', 'price', 'name'] as const)
        for (const codeType of ['none', 'code128', 'qr'] as const)
          for (const extra of [{}, { address: LONG, name: 'Nama Panjang Sekali '.repeat(6), note: LONG, courier: 'Kurir Reguler '.repeat(5), cod: '1500000', price: '1500000', oldPrice: '2000000' }, { address: 'X'.repeat(400) }])
            expectInside(layoutLabel(job({ type, codeType }), label({ code: 'CONTOH1234567890', ...extra }), w, h, measure), w, h);
  });
  it('shrinks a long address before cutting it, and says when it had to cut', () => {
    const l = layoutLabel(job(), label({ address: LONG }), 100, 150, measure);
    expect(l.truncated).toBe(false);
    expect(texts(l).match(/Nomor 123/g)).toHaveLength(8);
    const small = layoutLabel(job(), label({ address: LONG }), 33, 15, measure);
    expect(small.truncated).toBe(true);
  });
  it('writes the shipping parts, COD and note', () => {
    const t = texts(layoutLabel(job(), label({ courier: 'Reguler', cod: '150000', note: 'Kaos 2 pcs' }), 100, 150, measure));
    for (const s of ['Penerima', 'Nama Penerima', 'Pengirim', 'Toko Contoh', 'Reguler', 'COD Rp150.000', 'Kaos 2 pcs']) expect(t).toContain(s);
    expect(texts(layoutLabel(job({ lang: 'en' }), label(), 100, 150, measure))).toContain('To');
  });
  it('strikes the old price through', () => {
    const l = layoutLabel(job({ type: 'price' }), label({ name: 'Kaos', price: '75000', oldPrice: '100000' }), 58, 40, measure);
    expect(texts(l)).toContain('Rp75.000');
    expect(l.ops.filter(o => o.kind === 'line')).toHaveLength(1);
  });
  it('reports a code it cannot draw instead of failing', () => {
    expect(layoutLabel(job({ codeType: 'ean13' }), label({ code: 'abc' }), 100, 150, measure).codeError).toBe(true);
    expect(layoutLabel(job({ codeType: 'code128' }), label({ code: '价格' }), 100, 150, measure).codeError).toBe(true);
    expect(layoutLabel(job({ codeType: 'code128' }), label({ code: 'A'.repeat(60) }), 40, 30, measure).smallCode).toBe(true);
  });
});

describe('encodeCode', () => {
  it('makes real EAN-13 bars and adds the check digit', () => {
    const c = encodeCode('ean13', '899123456789')!;
    expect(c.kind).toBe('bars');
    if (c.kind !== 'bars') return;
    expect(c.bars).toHaveLength(95);
    expect(c.bars.startsWith('101') && c.bars.endsWith('101')).toBe(true);
    expect(c.text).toMatch(/^899123456789\d$/);
    expect(encodeCode('ean13', '8991234567890')).toBeNull(); // wrong check digit
  });
  it('makes a square QR', () => {
    const c = encodeCode('qr', 'https://example.com')!;
    if (c.kind !== 'qr') throw new Error('kind');
    expect(c.size).toBe(25);
    expect(c.runs.length).toBeGreaterThan(50);
  });
});

describe('formatPrice', () => {
  it('formats plain numbers and leaves words alone', () => {
    expect(formatPrice('15000')).toBe('Rp15.000');
    expect(formatPrice('Rp 15.000')).toBe('Rp15.000');
    expect(formatPrice('15000.00')).toBe('Rp15.000');
    expect(formatPrice('15,000')).toBe('Rp15.000');
    expect(formatPrice('3 for 10k')).toBe('3 for 10k');
    expect(formatPrice('')).toBe('');
  });
});

describe('pasted tables', () => {
  it('finds the separator, and copes with quotes and inch marks', () => {
    expect(parseTable('a\tb\n1\t5" pipe\n2\tx')).toEqual([['a', 'b'], ['1', '5" pipe'], ['2', 'x']]);
    expect(parseTable('nama;alamat\nA;"Jl. X; No 1\nBlok B"')).toEqual([['nama', 'alamat'], ['A', 'Jl. X; No 1\nBlok B']]);
    expect(parseTable('a,b\r\n1,2\r\n\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('guesses columns in both languages', () => {
    expect(guessMapping(['Nama Penerima', 'No. HP', 'Alamat Lengkap', 'Kurir', 'COD', 'Catatan', 'No Resi'], 'shipping')).toEqual({ name: 0, phone: 1, address: 2, courier: 3, cod: 4, note: 5, code: 6 });
    expect(guessMapping(['Product', 'Price', 'Old price', 'Barcode', 'Qty'], 'price')).toEqual({ name: 0, price: 1, oldPrice: 2, code: 3, copies: 4 });
    expect(guessMapping(['x', 'y'], 'name')).toEqual({});
  });
  it('builds labels, skipping blank rows', () => {
    const rows = [['Nama', 'Jumlah'], ['A', '3'], ['', ''], ['B', 'x']];
    const out = tableToLabels(rows, { name: 0, copies: 1 }, true);
    expect(out.map(l => [l.name, l.copies])).toEqual([['A', 3], ['B', 1]]);
  });
});

describe('PDF', () => {
  const read = async (bytes: Uint8Array) => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    return Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
      const p = await doc.getPage(i + 1);
      const c = await p.getTextContent();
      return { view: p.view, text: c.items.map(x => ('str' in x ? x.str : '')).join(' ') };
    }));
  };
  it('is exactly the label size, one label per page, with copies', async () => {
    const pages = buildPages(job({ labels: [label({ copies: 2 }), label({ name: 'Kedua' })] }), measure);
    const pdf = await read(await labelsPdf(pages));
    expect(pdf).toHaveLength(3);
    expect(pdf[0].view[2]).toBeCloseTo((100 / 25.4) * 72, 1);
    expect(pdf[0].view[3]).toBeCloseTo((150 / 25.4) * 72, 1);
    expect(pdf[2].text).toContain('Kedua');
  });
  it('fills an A4 sheet from the start position', async () => {
    const pages = buildPages(job({ type: 'name', labels: [label({ copies: 25 })], page: { kind: 'sheet', grid: SHEETS.find(s => s.id === '3x8')! }, start: 23 }), measure);
    expect(pages.map(p => p.items.length)).toEqual([2, 23]);
    const pdf = await read(await labelsPdf(pages));
    expect(pdf[0].view[2]).toBeCloseTo(595.28, 1);
    expect(pdf[1].text.match(/Nama Penerima/g)).toHaveLength(23);
  });
  it('does not crash on text the PDF font cannot draw, and counts it', async () => {
    const j = job({ labels: [label({ name: '王小明 😀', note: 'Привет' })] });
    expect(countUnprintable(j)).toBe(10);
    const pages = buildPages(j, measure);
    expect((await read(await labelsPdf(pages)))[0].text).toContain('?');
    const svg = pageSvg(pages[0]);
    expect(svg).toContain('王小明');
    expect(svg).toContain('width="100mm"');
  });
  it('escapes typed text in the SVG', () => {
    const svg = pageSvg(buildPages(job({ labels: [label({ name: '<img src=x onerror=1> & "co"' })] }), measure)[0]);
    expect(svg).not.toContain('<img');
    expect(svg).toContain('&lt;img');
  });
});
