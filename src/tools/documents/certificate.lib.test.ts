import { describe, it, expect } from 'vitest';
import { loadMeasure } from './art.lib';
import { TEMPLATES, certificatePage, certificateNumber, defaultCertificate, fileNames, fillText, readPeople } from './certificate.lib';

const when = '2027-08-17';

describe('certificate numbers', () => {
  it('fills the usual tokens', () => {
    expect(certificateNumber('{n:3}/SERT/{roman}/{year}', 7, when)).toBe('007/SERT/VIII/2027');
    expect(certificateNumber('No. {n}-{month}', 12, when)).toBe('No. 12-08');
  });
  it('keeps unknown tokens and survives a missing date', () => {
    expect(certificateNumber('{x}/{n:2}', 1, '')).toBe('{x}/01');
    expect(certificateNumber('{n:2}/{year}', 1, '')).toBe('01/');
  });
});

describe('people', () => {
  it('reads one name per line, without a header', () => {
    expect(readPeople('Peserta Satu\n\n  Peserta Dua ').people).toEqual([{ name: 'Peserta Satu', fields: {} }, { name: 'Peserta Dua', fields: {} }]);
  });
  it('keeps a comma in a plain name (academic titles)', () => {
    expect(readPeople('Contoh Satu, S.Kom.\nContoh Dua, M.Pd.').people.map(p => p.name)).toEqual(['Contoh Satu, S.Kom.', 'Contoh Dua, M.Pd.']);
  });
  it('uses the header row for extra columns', () => {
    const r = readPeople('No\tNama\tKelas\tNilai\n1\tPeserta Satu\t9A\t95\n2\tPeserta Dua\t9B\t88');
    expect(r.columns).toEqual(['no', 'nama', 'kelas', 'nilai']);
    expect(r.people[1]).toEqual({ name: 'Peserta Dua', fields: { no: '2', nama: 'Peserta Dua', kelas: '9B', nilai: '88' } });
  });
  it('reads CSV with quotes', () => {
    expect(readPeople('name,role\n"Contoh, S.T.",Speaker').people).toEqual([{ name: 'Contoh, S.T.', fields: { name: 'Contoh, S.T.', role: 'Speaker' } }]);
  });
  it('fills {columns} in the text, any letter case', () => {
    expect(fillText('Siswa {Kelas} nilai {nilai} {lain}', { name: 'A', fields: { kelas: '9A', nilai: '95' } })).toBe('Siswa 9A nilai 95 {lain}');
  });
});

describe('certificate page', () => {
  it('draws every template with every text inside the page', async () => {
    const m = await loadMeasure();
    for (const lang of ['en', 'id'] as const) for (const template of TEMPLATES) for (const portrait of [false, true]) {
      const c = { ...defaultCertificate(lang, when), template, portrait };
      const { page, cut } = certificatePage(c, { name: 'Seorang Peserta Dengan Nama Yang Sangat Panjang Sekali, S.Kom., M.Kom.', fields: {} }, 1, m, lang);
      expect(cut).toBe(false);
      expect([page.w, page.h]).toEqual(portrait ? [210, 297] : [297, 210]);
      const texts = page.ops.filter(o => o.kind === 'text');
      expect(texts.some(t => t.text.includes('Seorang Peserta'))).toBe(true);
      for (const t of texts) {
        const w = m(t.text, t.size, t.font), x = t.align === 'left' ? t.x : t.align === 'center' ? t.x - w / 2 : t.x - w;
        expect(x, `${template} ${t.text}`).toBeGreaterThan(8);
        expect(x + w, `${template} ${t.text}`).toBeLessThan(page.w - 8);
        expect(t.y, `${template} ${t.text}`).toBeLessThan(page.h - 8);
        expect(t.y).toBeGreaterThan(8);
      }
    }
  });
  it('reports text that had to be cut', async () => {
    const m = await loadMeasure();
    const c = { ...defaultCertificate('en', when), body: 'word '.repeat(3000) };
    expect(certificatePage(c, { name: 'A', fields: {} }, 1, m, 'en').cut).toBe(true);
  });
});

it('makes safe, unique file names', () => {
  expect(fileNames(['Ani / Budi', 'Sama', 'Sama', '...'])).toEqual(['001-Ani-Budi.pdf', '002-Sama.pdf', '003-Sama.pdf', '004-certificate.pdf']);
});
