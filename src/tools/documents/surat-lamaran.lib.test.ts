import { describe, it, expect } from 'vitest';
import {
  emptyLetter, sampleLetter, normalizeLetter, generateBody, buildLetter, letterText, formatLetterDate,
  letterPdf, letterDocx, letterFileName, prefillFromCv, attachmentLabels, dataBlock,
} from './surat-lamaran.lib';
import { sampleCv } from './cv.lib';

describe('formatLetterDate', () => {
  it('writes the date the way a letter does', () => {
    expect(formatLetterDate('2026-12-24', 'id')).toBe('24 Desember 2026');
    expect(formatLetterDate('2027-03-01', 'en')).toBe('1 March 2027');
    expect(formatLetterDate('', 'id')).toBe('');
  });
});

describe('Indonesian formal letter', () => {
  const data = sampleLetter('id-formal');
  const doc = buildLetter(data);
  it('has city & date, Lampiran, Perihal and Kepada Yth.', () => {
    expect(doc.placeDate).toBe(`${data.city}, ${formatLetterDate(data.date, 'id')}`);
    expect(doc.meta).toEqual([
      ['Lampiran', `${data.attachments.length} berkas`],
      ['Perihal', `Lamaran Pekerjaan sebagai ${data.position}`],
    ]);
    expect(doc.recipientLines[0]).toBe('Kepada Yth.');
    expect(doc.recipientLines).toContain(data.recipient.company);
    expect(doc.recipientLines.at(-1)).toBe('di Tempat');
    expect(doc.closing).toBe('Hormat saya,');
    expect(doc.name).toBe(data.applicant.name);
  });
  it('opens with Dengan hormat, names the position and source, lists the attachments', () => {
    const body = generateBody(data);
    expect(body.startsWith('Dengan hormat,')).toBe(true);
    expect(body).toContain(data.position);
    expect(body).toContain(data.source);
    expect(body).toContain('1. Daftar Riwayat Hidup (CV)');
    expect(body).toContain('Atas perhatian Bapak/Ibu');
  });
  it('shows "-" for Lampiran when nothing is attached', () => {
    expect(buildLetter({ ...data, attachments: [] }).meta[0]).toEqual(['Lampiran', '-']);
  });
});

describe('other templates', () => {
  it('the fresh-graduate letter talks about being a new graduate', () => {
    const body = generateBody(sampleLetter('id-fresh'));
    expect(body).toMatch(/lulusan/i);
    expect(body).toMatch(/belajar/i);
  });
  it('the English cover letter has a sender block, a subject and Dear…', () => {
    const d = sampleLetter('en');
    const doc = buildLetter(d);
    expect(doc.senderLines[0]).toBe(d.applicant.name);
    expect(doc.subject).toBe(`Re: Application for ${d.position}`);
    expect(doc.meta).toEqual([]);
    expect(doc.body.startsWith(`Dear ${d.recipient.title},`)).toBe(true);
    expect(doc.closing).toBe('Yours sincerely,');
    expect(doc.body).toContain('Enclosed');
  });
});

describe('edited text', () => {
  it('uses the edited body instead of the generated one', () => {
    const d = { ...sampleLetter('id-formal'), body: 'Isi surat saya sendiri.' };
    expect(buildLetter(d).body).toBe('Isi surat saya sendiri.');
    expect(letterText(buildLetter(d))).toContain('Isi surat saya sendiri.');
  });
  it('plain text holds every part in order', () => {
    const doc = buildLetter(sampleLetter('id-formal'));
    const text = letterText(doc);
    const order = [doc.placeDate, 'Lampiran', 'Perihal', 'Kepada Yth.', 'Dengan hormat,', 'Hormat saya,'].map(s => text.indexOf(s));
    order.push(text.lastIndexOf(doc.name));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});

describe('draft data', () => {
  it('normalizes partial input and drops unknown attachments', () => {
    const d = normalizeLetter({ applicant: { name: 'Rina' }, attachments: ['cv', 'ktp', 'nope'], template: 'zzz' });
    expect(d.applicant.name).toBe('Rina');
    expect(d.attachments).toEqual(['cv', 'ktp']);
    expect(d.template).toBe('id-formal');
    expect(d.body).toBeNull();
    expect(normalizeLetter(emptyLetter())).toEqual(emptyLetter());
  });
  it('pre-fills the applicant from a CV draft', () => {
    const cv = sampleCv('id');
    const p = prefillFromCv(cv);
    expect(p.name).toBe(cv.personal.name);
    expect(p.email).toBe(cv.personal.email);
    expect(p.phone).toBe(cv.personal.phone);
    expect(p.education).toContain('S1 Akuntansi');
  });
  it('labels attachments in the letter language', () => {
    expect(attachmentLabels(['cv', 'ijazah'], 'en')).toEqual(['Curriculum vitae (CV)', 'Copy of diploma']);
  });
});

describe('dataBlock', () => {
  it('recognises the personal data block but not ordinary paragraphs', () => {
    expect(dataBlock('Nama: Rina\nAlamat: Jl. Merdeka 10')).toEqual([['Nama', 'Rina'], ['Alamat', 'Jl. Merdeka 10']]);
    expect(dataBlock('Dengan hormat, saya: melamar.')).toBeNull();
    expect(dataBlock('Saya lampirkan:\n1. CV')).toBeNull();
  });
});

describe('exports', () => {
  it('builds a PDF with the letter as selectable text', async () => {
    const bytes = await letterPdf(buildLetter(sampleLetter('id-formal')));
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = await pdfjs.getDocument({ data: bytes, useWorkerFetch: false }).promise;
    const tc = await (await pdf.getPage(1)).getTextContent();
    const text = tc.items.map(i => ('str' in i ? i.str : '')).join(' ');
    expect(text).toContain('Kepada Yth.');
    expect(text).toContain('Hormat saya,');
  });
  it('builds a DOCX', async () => {
    const blob = await letterDocx(buildLetter(sampleLetter('en')));
    const buf = new Uint8Array(await blob.arrayBuffer());
    const { unzipSync, strFromU8 } = await import('fflate');
    expect(strFromU8(unzipSync(buf)['word/document.xml'])).toContain('Yours sincerely,');
  });
  it('names the file', () => {
    expect(letterFileName(sampleLetter('id-formal'), 'pdf')).toMatch(/^Surat-Lamaran-.+\.pdf$/);
    expect(letterFileName(sampleLetter('en'), 'docx')).toMatch(/^Cover-Letter-.+\.docx$/);
  });
});
