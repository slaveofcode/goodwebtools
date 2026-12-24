import { describe, it, expect } from 'vitest';
import {
  parseRupiah, formatThousands, formatRupiahKuitansi, amountWords, needsMeterai,
  nextReceiptNumber, slotOrigins, layoutKuitansi, kuitansiPdf, KUITANSI_W, KUITANSI_H,
  type KuitansiData, type KOp,
} from './kuitansi.lib';

const measure = (s: string, sizePt: number) => s.length * sizePt * 0.18; // rough mm width

const sample: KuitansiData = {
  number: 'KW-001', date: '2026-12-24', city: 'Jakarta', from: 'Budi Santoso',
  amount: 1_500_000, words: 'Satu Juta Lima Ratus Ribu Rupiah', purpose: 'Sewa rumah bulan Januari 2027',
  receiver: 'Siti Aminah', meterai: false,
};

const texts = (ops: KOp[]) => ops.filter((o): o is Extract<KOp, { kind: 'text' }> => o.kind === 'text').map(o => o.text);

describe('rupiah input', () => {
  it.each([
    ['1.500.000', 1500000], ['Rp 2.000.000,-', 2000000], ['750000', 750000],
    ['1,500,000', 1500000], ['12.500,50', 12500], ['', 0], ['abc', 0],
  ])('parses %s', (s, n) => expect(parseRupiah(s)).toBe(n));

  it('groups thousands with dots', () => {
    expect(formatThousands(1500000)).toBe('1.500.000');
    expect(formatThousands(0)).toBe('');
    expect(formatRupiahKuitansi(5000000)).toBe('Rp 5.000.000,-');
  });

  it('spells the amount with the terbilang lib, title-cased', () => {
    expect(amountWords(1_500_000)).toBe('Satu Juta Lima Ratus Ribu Rupiah');
    expect(amountWords(11_000)).toBe('Sebelas Ribu Rupiah');
    expect(amountWords(0)).toBe('');
  });
});

describe('meterai (UU 10/2020)', () => {
  it('is needed only above Rp5.000.000', () => {
    expect(needsMeterai(5_000_000)).toBe(false);
    expect(needsMeterai(5_000_001)).toBe(true);
  });
});

describe('nextReceiptNumber', () => {
  it.each([
    ['KW-009', 'KW-010'], ['KW-099', 'KW-100'], ['2027/KW/12', '2027/KW/13'],
    ['001', '002'], ['', '001'], ['KW', 'KW-001'], ['INV-12-A', 'INV-13-A'],
  ])('%s → %s', (a, b) => expect(nextReceiptNumber(a)).toBe(b));
});

describe('slotOrigins', () => {
  it('stacks 1, 2 or 3 receipts on an A4 page without overlap', () => {
    for (const n of [1, 2, 3] as const) {
      const slots = slotOrigins(n);
      expect(slots).toHaveLength(n);
      slots.forEach((s, i) => {
        expect(s.x + KUITANSI_W).toBeLessThanOrEqual(210);
        expect(s.y + KUITANSI_H).toBeLessThanOrEqual(297);
        if (i) expect(s.y).toBeGreaterThanOrEqual(slots[i - 1].y + KUITANSI_H);
      });
    }
  });
});

describe('layoutKuitansi', () => {
  it('has the classic labels and the filled values', () => {
    const t = texts(layoutKuitansi(sample, measure));
    expect(t).toContain('KUITANSI');
    expect(t).toContain('No. KW-001');
    expect(t).toContain('Sudah terima dari');
    expect(t).toContain('Banyaknya uang');
    expect(t).toContain('Untuk pembayaran');
    expect(t).toContain('Budi Santoso');
    expect(t).toContain('Satu Juta Lima Ratus Ribu Rupiah');
    expect(t).toContain('Rp 1.500.000,-');
    expect(t).toContain('Jakarta, 24 Desember 2026');
    expect(t).toContain('Siti Aminah');
  });

  it('keeps everything inside the receipt', () => {
    const ops = layoutKuitansi({ ...sample, purpose: 'pembayaran '.repeat(40), words: 'kata '.repeat(60), meterai: true }, measure);
    for (const o of ops) {
      if (o.kind === 'text') { expect(o.y).toBeLessThanOrEqual(KUITANSI_H); expect(o.y).toBeGreaterThan(0); }
      if (o.kind === 'rect' || o.kind === 'image') { expect(o.x + o.w).toBeLessThanOrEqual(KUITANSI_W + 0.01); expect(o.y + o.h).toBeLessThanOrEqual(KUITANSI_H + 0.01); }
    }
  });

  it('lays out an empty receipt without crashing', () => {
    const empty: KuitansiData = { number: '', date: '', city: '', from: '', amount: 0, words: '', purpose: '', receiver: '', meterai: false };
    expect(texts(layoutKuitansi(empty, measure))).toContain('KUITANSI');
  });

  it('draws a meterai placeholder box only when asked', () => {
    expect(texts(layoutKuitansi(sample, measure))).not.toContain('METERAI');
    expect(texts(layoutKuitansi({ ...sample, meterai: true }, measure))).toContain('METERAI');
  });

  it('places the signature image only when there is one', () => {
    expect(layoutKuitansi(sample, measure).some(o => o.kind === 'image')).toBe(false);
    expect(layoutKuitansi({ ...sample, signature: 'data:image/png;base64,xx' }, measure).some(o => o.kind === 'image')).toBe(true);
  });
});

describe('kuitansiPdf', () => {
  it('makes an A4 PDF with selectable text, n copies per page', async () => {
    const bytes = await kuitansiPdf(sample, 2);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes }).promise;
    expect(pdf.numPages).toBe(1);
    const page = await pdf.getPage(1);
    const vp = page.getViewport({ scale: 1 });
    expect(Math.round(vp.width)).toBe(595);
    const text = (await page.getTextContent()).items.map(i => ('str' in i ? i.str : '')).join(' ');
    expect(text.match(/KUITANSI/g)).toHaveLength(2);
    expect(text).toContain('Satu Juta Lima Ratus Ribu Rupiah');
    expect(text).toContain('Budi Santoso');
  });
});
