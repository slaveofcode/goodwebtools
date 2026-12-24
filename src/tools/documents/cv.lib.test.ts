import { describe, it, expect } from 'vitest';
import {
  emptyCv, sampleCv, normalizeCv, parseCvJson, cvToJson, moveItem, splitList, formatRange, formatMonth,
  cvSections, cvPdf, cvDocx, cvFileName, HEADINGS,
} from './cv.lib';

describe('formatMonth / formatRange', () => {
  it('formats YYYY-MM in English and Indonesian', () => {
    expect(formatMonth('2024-01', 'en')).toBe('Jan 2024');
    expect(formatMonth('2024-08', 'id')).toBe('Agu 2024');
    expect(formatMonth('2021', 'en')).toBe('2021');
    expect(formatMonth('', 'en')).toBe('');
  });
  it('joins start and end, or start and present', () => {
    expect(formatRange('2022-07', '2024-01', false, 'en')).toBe('Jul 2022 – Jan 2024');
    expect(formatRange('2024-02', '', true, 'id')).toBe('Feb 2024 – Sekarang');
    expect(formatRange('2024-02', '', true, 'en')).toBe('Feb 2024 – Present');
    expect(formatRange('', '2020', false, 'en')).toBe('2020');
    expect(formatRange('', '', false, 'en')).toBe('');
  });
});

describe('list helpers', () => {
  it('moves an entry up or down and ignores moves past the ends', () => {
    expect(moveItem(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
  it('splits skills on commas and new lines, trimming and dropping blanks', () => {
    expect(splitList('Excel, Word\n  Canva ,, \n')).toEqual(['Excel', 'Word', 'Canva']);
  });
});

describe('JSON import / export', () => {
  it('round-trips a CV', () => {
    const cv = sampleCv('id');
    expect(parseCvJson(cvToJson(cv))).toEqual(cv);
  });
  it('fills missing fields so an old or partial file still loads', () => {
    const cv = normalizeCv({ personal: { name: 'Rina' }, experience: [{ role: 'Kasir' }] });
    expect(cv.personal.name).toBe('Rina');
    expect(cv.personal.email).toBe('');
    expect(cv.experience[0].role).toBe('Kasir');
    expect(cv.experience[0].id).toBeTruthy();
    expect(cv.template).toBe('classic');
    expect(cv.showPhoto).toBe(false);
  });
  it('rejects something that is not a CV file', () => {
    expect(() => parseCvJson('not json')).toThrow();
    expect(() => parseCvJson('[1,2]')).toThrow();
  });
  it('keeps photos only as image data URLs', () => {
    expect(normalizeCv({ photo: 'javascript:alert(1)' }).photo).toBe('');
    expect(normalizeCv({ photo: 'data:image/jpeg;base64,AAAA' }).photo).toBe('data:image/jpeg;base64,AAAA');
  });
});

describe('cvSections', () => {
  it('uses the chosen heading language and skips empty sections', () => {
    const cv = { ...emptyCv(), summary: 'Hi', skills: 'Excel', headingLang: 'id' as const };
    const s = cvSections(cv);
    expect(s.map(x => x.heading)).toEqual([HEADINGS.id.summary, HEADINGS.id.skills]);
  });
  it('lists experience with dates and bullet points', () => {
    const s = cvSections(sampleCv('en'));
    const exp = s.find(x => x.key === 'experience')!;
    expect(exp.heading).toBe('Work Experience');
    expect(exp.entries![0].bullets.length).toBeGreaterThan(0);
    expect(exp.entries![0].right).toMatch(/\d{4}/);
  });
});

describe('exports', () => {
  it('builds a PDF with the name and standard headings as text', async () => {
    const bytes = await cvPdf(sampleCv('id'));
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
    const tc = await (await pdf.getPage(1)).getTextContent();
    const text = tc.items.map(i => ('str' in i ? i.str : '')).join(' ');
    expect(text).toContain(sampleCv('id').personal.name);
    expect(text).toContain('PENGALAMAN');
    expect(text).toContain('PENDIDIKAN');
  });
  it('spreads a long CV over several A4 pages', async () => {
    const cv = sampleCv('en');
    cv.experience = Array.from({ length: 12 }, (_, i) => ({ ...cv.experience[0], id: `x${i}`, bullets: 'One thing\nAnother thing\nA third longer thing that wraps over the line when it gets long enough' }));
    const { PDFDocument } = await import('pdf-lib');
    const doc = await PDFDocument.load(await cvPdf(cv));
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });
  it('builds a DOCX (a zip with word/document.xml holding the text)', async () => {
    const blob = await cvDocx(sampleCv('en'));
    const buf = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(buf[0], buf[1])).toBe('PK');
    const { unzipSync, strFromU8 } = await import('fflate');
    const xml = strFromU8(unzipSync(buf)['word/document.xml']);
    expect(xml).toContain(sampleCv('en').personal.name);
    expect(xml).toContain('EDUCATION');
  });
  it('embeds the photo only when it is switched on', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const count = async (showPhoto: boolean) => {
      const bytes = await cvPdf({ ...sampleCv('en'), photo: png, showPhoto });
      return (new TextDecoder('latin1').decode(bytes).match(/\/Subtype \/Image/g) ?? []).length;
    };
    expect(await count(true)).toBeGreaterThan(0);
    expect(await count(false)).toBe(0);
    const docx = new Uint8Array(await (await cvDocx({ ...sampleCv('en'), photo: png, showPhoto: true })).arrayBuffer());
    const { unzipSync } = await import('fflate');
    expect(Object.keys(unzipSync(docx)).some(k => k.startsWith('word/media/'))).toBe(true);
  });
  it('names the file after the person', () => {
    expect(cvFileName({ ...emptyCv(), personal: { ...emptyCv().personal, name: 'Rina Putri Lestari' } }, 'pdf')).toBe('CV-Rina-Putri-Lestari.pdf');
    expect(cvFileName(emptyCv(), 'docx')).toBe('CV.docx');
  });
});
