import { describe, it, expect } from 'vitest';
import { bibTeX, emptySource, inText, initials, plain, reference, referenceList, ris, toHtml, type Source, type Style } from './citation.lib';
import type { Lang } from '@/i18n/config';

const src = (over: Partial<Source>): Source => ({ ...emptySource('book'), ...over });
const A = { family: 'Santoso', given: 'Siti Nur' }, B = { family: 'Wijaya', given: 'B.J.' }, C = { family: 'Lee', given: 'Jean-Paul' }, D = { family: 'Hadi', given: '' };
const ref = (s: Source, style: Style, lang: Lang = 'en') => plain(reference(s, style, lang));
const html = (s: Source, style: Style, lang: Lang = 'en') => toHtml(reference(s, style, lang));

const book = src({ kind: 'book', authors: [A, B], title: 'Research methods', year: '2020', edition: '2', publisher: 'Contoh Press' });
const journal = src({ kind: 'journal', authors: [A, B, C], title: 'Reading habits of students', year: '2021', container: 'Journal of Examples', volume: '12', issue: '3', pages: '45-60', doi: 'https://doi.org/10.1000/xyz123' });
const web = src({ kind: 'website', authors: [{ family: 'Ministry of Examples', given: '' }], title: 'How to read', year: '2023', month: '5', day: '7', container: 'Ministry of Examples', url: 'https://example.com/read', accessed: '2027-08-05' });
const thesis = src({ kind: 'thesis', authors: [A], title: 'A study of examples', year: '2019', degree: 'master', publisher: 'Universitas Contoh', url: 'https://repo.example.ac.id/1' });

it('makes initials', () => {
  expect(initials('Siti Nur', ' ')).toBe('S. N.');
  expect(initials('B.J.', ' ')).toBe('B. J.');
  expect(initials('Jean-Paul', '')).toBe('J.-P.');
  expect(initials('', ' ')).toBe('');
});

describe('APA 7', () => {
  it('book', () => {
    expect(ref(book, 'apa')).toBe('Santoso, S. N., & Wijaya, B. J. (2020). Research methods (2nd ed.). Contoh Press.');
    expect(html(book, 'apa')).toContain('<i>Research methods</i> (2nd ed.)');
  });
  it('journal', () => {
    expect(ref(journal, 'apa')).toBe('Santoso, S. N., Wijaya, B. J., & Lee, J.-P. (2021). Reading habits of students. Journal of Examples, 12(3), 45–60. https://doi.org/10.1000/xyz123');
    expect(html(journal, 'apa')).toContain('<i>Journal of Examples</i>, <i>12</i>(3), 45–60.');
  });
  it('website leaves out a site name equal to the author', () => {
    expect(ref(web, 'apa')).toBe('Ministry of Examples. (2023, May 7). How to read. https://example.com/read');
    expect(ref({ ...web, year: '', month: '', day: '', container: 'Example Site' }, 'apa')).toBe('Ministry of Examples. (n.d.). How to read. Example Site. Retrieved August 5, 2027, from https://example.com/read');
  });
  it('thesis', () => {
    expect(ref(thesis, 'apa')).toBe("Santoso, S. N. (2019). A study of examples [Master’s thesis, Universitas Contoh]. https://repo.example.ac.id/1");
    expect(ref({ ...thesis, url: '' }, 'apa')).toBe('Santoso, S. N. (2019). A study of examples [Unpublished master’s thesis]. Universitas Contoh.');
  });
  it('Indonesian wording', () => {
    expect(ref({ ...thesis, degree: 'bachelor' }, 'apa', 'id')).toBe('Santoso, S. N. (2019). A study of examples [Skripsi, Universitas Contoh]. https://repo.example.ac.id/1');
    expect(ref(book, 'apa', 'id')).toContain('Research methods (Edisi ke-2). Contoh Press.');
    expect(ref(web, 'apa', 'id')).toContain('(2023, 7 Mei)');
    expect(inText(journal, 'apa', 'id')).toEqual({ parenthetical: '(Santoso dkk., 2021)', narrative: 'Santoso dkk. (2021)' });
    expect(inText(book, 'apa', 'id', '23').narrative).toBe('Santoso dan Wijaya (2020, hlm. 23)');
  });
  it('in the text', () => {
    expect(inText(book, 'apa', 'en', '23')).toEqual({ parenthetical: '(Santoso & Wijaya, 2020, p. 23)', narrative: 'Santoso and Wijaya (2020, p. 23)' });
    expect(inText(journal, 'apa', 'en', '5-9').parenthetical).toBe('(Santoso et al., 2021, pp. 5–9)');
  });
  it('shortens more than 20 authors', () => {
    const many = Array.from({ length: 22 }, (_, i) => ({ family: `N${i + 1}`, given: 'A' }));
    const s = ref({ ...book, authors: many }, 'apa');
    expect(s).toContain('N19, A., . . . N22, A. (2020)');
    expect(s).not.toContain('N20,');
  });
  it('without an author the title comes first', () => {
    expect(ref({ ...web, authors: [] }, 'apa')).toBe('How to read. (2023, May 7). Ministry of Examples. https://example.com/read');
    expect(inText({ ...journal, authors: [] }, 'apa', 'en').parenthetical).toBe('(“Reading habits of students,” 2021)');
  });
});

describe('MLA 9', () => {
  it('formats each source', () => {
    expect(ref(book, 'mla')).toBe('Santoso, Siti Nur, and B.J. Wijaya. Research methods. 2nd ed., Contoh Press, 2020.');
    expect(ref(journal, 'mla')).toBe('Santoso, Siti Nur, et al. “Reading habits of students.” Journal of Examples, vol. 12, no. 3, 2021, pp. 45-60. https://doi.org/10.1000/xyz123.');
    expect(ref({ ...web, container: 'Example Site' }, 'mla')).toBe('Ministry of Examples. “How to read.” Example Site, 7 May 2023, https://example.com/read. Accessed 5 Aug. 2027.');
    expect(ref(thesis, 'mla')).toBe('Santoso, Siti Nur. A study of examples. 2019. Universitas Contoh, Master’s thesis. https://repo.example.ac.id/1.');
  });
  it('cites pages without a comma', () => {
    expect(inText(book, 'mla', 'en', '23')).toEqual({ parenthetical: '(Santoso and Wijaya 23)', narrative: 'Santoso and Wijaya (23)' });
    expect(inText(journal, 'mla', 'en')).toEqual({ parenthetical: '(Santoso et al.)', narrative: 'Santoso et al.' });
    expect(ref(journal, 'mla', 'id')).toContain('hlm. 45-60');
  });
});

describe('Harvard (Cite Them Right)', () => {
  it('formats each source', () => {
    expect(ref(book, 'harvard')).toBe('Santoso, S.N. and Wijaya, B.J. (2020) Research methods. 2nd edn. Contoh Press.');
    expect(ref(journal, 'harvard')).toBe('Santoso, S.N., Wijaya, B.J. and Lee, J.-P. (2021) ‘Reading habits of students’, Journal of Examples, 12(3), pp. 45–60. Available at: https://doi.org/10.1000/xyz123.');
    expect(ref(web, 'harvard')).toBe('Ministry of Examples (2023) How to read. Available at: https://example.com/read (Accessed: 5 August 2027).');
    expect(ref(web, 'harvard', 'id')).toBe('Ministry of Examples (2023) How to read. Tersedia di: https://example.com/read (Diakses: 5 Agustus 2027).');
    expect(ref(thesis, 'harvard')).toBe('Santoso, S.N. (2019) A study of examples. Master’s thesis. Universitas Contoh. Available at: https://repo.example.ac.id/1.');
  });
  it('uses et al. in the text from four authors', () => {
    expect(inText(journal, 'harvard', 'en').parenthetical).toBe('(Santoso, Wijaya and Lee, 2021)');
    expect(inText({ ...journal, authors: [A, B, C, D] }, 'harvard', 'en', '5').parenthetical).toBe('(Santoso et al., 2021, p. 5)');
    expect(inText({ ...book, year: '' }, 'harvard', 'en').parenthetical).toBe('(Santoso and Wijaya, no date)');
  });
});

describe('list', () => {
  it('sorts by author and adds letters to works of the same author and year', () => {
    const l = referenceList([src({ ...thesis, title: 'Zebra' }), src({ ...thesis, title: 'The apple' }), src({ authors: [D], title: 'Buku', year: '2018' })], 'apa', 'en');
    expect(l.map(x => plain(x.ref).slice(0, 30))).toEqual(['Hadi. (2018). Buku.', 'Santoso, S. N. (2019a). The ap', 'Santoso, S. N. (2019b). Zebra ']);
    expect(l[1].cite.parenthetical).toBe('(Santoso, 2019a)');
  });
  it('never leaves double full stops or empty brackets', () => {
    for (const style of ['apa', 'mla', 'harvard'] as const) for (const lang of ['en', 'id'] as const) for (const kind of ['book', 'journal', 'website', 'thesis'] as const) {
      for (const s of [src({ kind }), src({ kind, title: 'What is this?' }), src({ kind, authors: [A], title: 'Done.' })]) {
        const t = ref(s, style, lang);
        expect(t).not.toMatch(/undefined|\(\)|\[\]|\?\.|, ,|,\.|\s{2}|“”|‘’/);
        expect(t.replaceAll('. . .', '')).not.toMatch(/\.\./);
      }
    }
  });
  it('escapes HTML', () => { expect(html({ ...book, title: '<b>&' }, 'apa')).toContain('<i>&lt;b&gt;&amp;</i>'); });
});

describe('export', () => {
  it('RIS', () => {
    const r = ris([journal]);
    for (const l of ['TY  - JOUR', 'AU  - Santoso, Siti Nur', 'T2  - Journal of Examples', 'SP  - 45', 'EP  - 60', 'DO  - 10.1000/xyz123', 'ER  - ']) expect(r.split('\r\n')).toContain(l);
  });
  it('BibTeX', () => {
    const b = bibTeX([journal, { ...journal, title: '50% & more' }, thesis]);
    expect(b).toContain('@article{santoso2021reading,');
    expect(b).toContain('author = {Santoso, Siti Nur and Wijaya, B.J. and Lee, Jean-Paul}');
    expect(b).toContain('pages = {45--60}');
    expect(b).toContain('title = {50\\% \\& more}');
    expect(b).toContain('@mastersthesis{santoso2019a,');
    expect(bibTeX([{ ...web, title: 'Same' }, { ...web, title: 'Same' }])).toMatch(/same,[\s\S]*samea?b?,|sameb,/);
  });
});
