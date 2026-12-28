/**
 * Reference list and in-text citations in APA 7, MLA 9 and Harvard (Cite Them
 * Right), with English or Indonesian connecting words, plus RIS and BibTeX. Pure.
 *
 * Checked against: apastyle.apa.org reference examples, the MLA guides of Purdue
 * OWL, and the Open University guide to Harvard (Cite Them Right), December 2026.
 */
import type { Lang } from '@/i18n/config';

export type Style = 'apa' | 'mla' | 'harvard';
export const SOURCE_KINDS = ['book', 'journal', 'website', 'thesis'] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export type Degree = 'bachelor' | 'master' | 'doctor';
/** An organisation or a person with one name has only `family`. */
export interface Author { family: string; given: string }
export interface Source {
  kind: SourceKind; authors: Author[]; title: string; year: string; month: string; day: string;
  /** Journal or website name. */
  container: string; publisher: string; edition: string; volume: string; issue: string; pages: string; doi: string; url: string; accessed: string; degree: Degree;
}
export const emptySource = (kind: SourceKind): Source => ({
  kind, authors: [{ family: '', given: '' }], title: '', year: '', month: '', day: '', container: '', publisher: '', edition: '', volume: '', issue: '', pages: '', doi: '', url: '', accessed: '', degree: 'bachelor',
});

export interface Segment { text: string; italic: boolean }

const MONTHS = {
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
};
/** MLA shortens every month but May, June and July. */
const MLA_MONTHS = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const W = {
  en: { and: 'and', etal: 'et al.', p: 'p.', pp: 'pp.', nd: 'n.d.', noDate: 'no date', noTitle: 'Untitled', from: 'Retrieved {d}, from', available: 'Available at:', accessed: 'Accessed', bachelor: 'Undergraduate thesis', master: 'Master’s thesis', doctor: 'Doctoral dissertation', un: 'Unpublished ' },
  id: { and: 'dan', etal: 'dkk.', p: 'hlm.', pp: 'hlm.', nd: 't.t.', noDate: 'tanpa tahun', noTitle: 'Tanpa judul', from: 'Diakses {d}, dari', available: 'Tersedia di:', accessed: 'Diakses', bachelor: 'Skripsi', master: 'Tesis', doctor: 'Disertasi', un: '' },
};

// Italic text travels between two control characters until it is split into segments.
const ON = '\u0001', OFF = '\u0002';
const it = (s: string) => (s ? `${ON}${s}${OFF}` : '');
const bare = (s: string) => s.replace(new RegExp(`[${ON}${OFF}]`, 'g'), '');
const T = (s: string) => bare(s ?? '').replace(/\s+/g, ' ').trim();

/** "Siti Nur" → "S. N." (gap " ") or "S.N." (gap ""). Hyphens stay: "J.-P.". */
export const initials = (given: string, gap: string) => T(given).split(/[\s.]+/).filter(Boolean)
  .map(w => w.split('-').filter(Boolean).map(p => `${[...p][0].toUpperCase()}.`).join('-')).join(gap);

const ordinal = (n: string, lang: Lang) => {
  const k = Number(n);
  if (!Number.isInteger(k) || k < 1) return '';
  if (lang === 'id') return `ke-${k}`;
  return `${k}${k % 100 >= 11 && k % 100 <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[k % 10] ?? 'th'}`;
};
const dash = (s: string, d: string) => T(s).replace(/\s*[-–—]+\s*/g, d);
const isRange = (s: string) => /[-–—,]/.test(s);
/** End a sentence without doubling its mark. */
const stop = (s: string) => (!s ? '' : /[.?!…]["”’]?$/.test(bare(s)) ? s : `${s}.`);
const join = (parts: string[]) => parts.filter(Boolean).join(' ');

export const doiUrl = (doi: string) => { const d = T(doi).replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, ''); return d ? `https://doi.org/${d}` : ''; };
const link = (s: Source) => doiUrl(s.doi) || T(s.url);
const authorsOf = (s: Source) => s.authors.map(a => (T(a.family) ? { family: T(a.family), given: T(a.given) } : { family: T(a.given), given: '' })).filter(a => a.family);
const dateParts = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? { y: m[1], m: Number(m[2]), d: Number(m[3]) } : null; };
const fullDate = (iso: string, lang: Lang, us = false) => { const p = dateParts(iso); return p ? (lang === 'en' && us ? `${MONTHS.en[p.m - 1]} ${p.d}, ${p.y}` : `${p.d} ${MONTHS[lang][p.m - 1]} ${p.y}`) : ''; };

// ---------------------------------------------------------------- APA 7

function apaRef(s: Source, lang: Lang, letter: string): string {
  const w = W[lang], names = authorsOf(s).map(a => (a.given ? `${a.family}, ${initials(a.given, ' ')}` : a.family)), n = names.length;
  // Up to 20 names are all listed; from 21 on, the first 19 and the last.
  const who = n > 20 ? `${names.slice(0, 19).join(', ')}, . . . ${names[n - 1]}` : n > 1 ? `${names.slice(0, -1).join(', ')}, & ${names[n - 1]}` : names[0] ?? '';
  const mo = Number(s.month), da = T(s.day);
  const day = s.kind === 'website' && mo >= 1 && mo <= 12 ? `, ${lang === 'id' ? `${da ? `${da} ` : ''}${MONTHS.id[mo - 1]}` : `${MONTHS.en[mo - 1]}${da ? ` ${da}` : ''}`}` : '';
  const when = T(s.year) ? `(${T(s.year)}${letter}${day}).` : `(${w.nd}${letter ? `-${letter}` : ''}).`;
  const ed = ordinal(s.edition, lang), title = T(s.title) || w.noTitle, url = link(s);
  let heading: string, rest: string[];
  if (s.kind === 'journal') {
    heading = title;
    const vol = `${it(T(s.volume))}${T(s.issue) ? `(${T(s.issue)})` : ''}`;
    rest = [stop([it(T(s.container)), vol, dash(s.pages, '–')].filter(Boolean).join(', ')), url];
  } else if (s.kind === 'website') {
    heading = it(title);
    const site = T(s.container), same = site.toLowerCase() === (names[0] ?? '').toLowerCase(), seen = fullDate(s.accessed, lang, true);
    rest = [same ? '' : stop(site), url && !T(s.year) && seen ? `${w.from.replace('{d}', seen)} ${url}` : url];
  } else if (s.kind === 'thesis') {
    const type = w[s.degree], uni = T(s.publisher);
    heading = `${it(title)} [${url ? [type, uni].filter(Boolean).join(', ') : lang === 'id' ? `${type} tidak diterbitkan` : `${w.un}${type[0].toLowerCase()}${type.slice(1)}`}]`;
    rest = [url ? '' : stop(uni), url];
  } else {
    heading = `${it(title)}${ed ? (lang === 'id' ? ` (Edisi ${ed})` : ` (${ed} ed.)`) : ''}`;
    rest = [stop(T(s.publisher)), url];
  }
  return who ? join([stop(who), when, stop(heading), ...rest]) : join([stop(heading), when, ...rest]);
}

// ---------------------------------------------------------------- MLA 9

function mlaRef(s: Source, lang: Lang): string {
  const w = W[lang], a = authorsOf(s), first = a[0] ? (a[0].given ? `${a[0].family}, ${a[0].given}` : a[0].family) : '';
  const who = a.length > 2 ? `${first}, ${w.etal}` : a.length === 2 ? `${first}, ${w.and} ${[a[1].given, a[1].family].filter(Boolean).join(' ')}` : first;
  const title = T(s.title) || w.noTitle, quoted = `“${stop(title)}”`, url = link(s), ed = ordinal(s.edition, lang), year = T(s.year);
  const pages = T(s.pages) ? `${isRange(s.pages) ? w.pp : w.p} ${dash(s.pages, '-')}` : '';
  const list = (...x: string[]) => x.filter(Boolean).join(', ');
  if (s.kind === 'book') return join([stop(who), stop(it(title)), stop(list(ed ? (lang === 'id' ? `Edisi ${ed}` : `${ed} ed.`) : '', T(s.publisher), year)), stop(url)]);
  if (s.kind === 'journal') return join([stop(who), quoted, stop(list(it(T(s.container)), T(s.volume) && `vol. ${T(s.volume)}`, T(s.issue) && `no. ${T(s.issue)}`, year, pages)), stop(url)]);
  if (s.kind === 'thesis') return join([stop(who), stop(it(title)), stop(year), stop(list(T(s.publisher), w[s.degree])), stop(url)]);
  const mo = Number(s.month), names = lang === 'id' ? MONTHS.id : MLA_MONTHS;
  const when = year && mo >= 1 && mo <= 12 ? join([T(s.day), names[mo - 1], year]) : year;
  const p = dateParts(s.accessed), seen = p ? `${w.accessed} ${p.d} ${names[p.m - 1]} ${p.y}.` : '';
  return join([stop(who), quoted, stop(list(it(T(s.container)), when, url)), seen]);
}

// ---------------------------------------------------------------- Harvard (Cite Them Right)

function harvardRef(s: Source, lang: Lang, letter: string): string {
  const w = W[lang], all = authorsOf(s).map(a => (a.given ? `${a.family}, ${initials(a.given, '')}` : a.family)), n = all.length;
  const who = n > 10 ? `${all[0]} ${it(w.etal)}` : n > 1 ? `${all.slice(0, -1).join(', ')} ${w.and} ${all[n - 1]}` : all[0] ?? '';
  const when = `(${T(s.year) || w.noDate}${letter})`, title = T(s.title) || w.noTitle, url = link(s), ed = ordinal(s.edition, lang), seen = fullDate(s.accessed, lang);
  const head = (t: string) => (who ? join([who, when, t]) : join([bare(t) === t ? t.replace(/[.,]$/, '') : it(bare(t).replace(/[.]$/, '')), stop(when)]));
  const at = url ? `${w.available} ${url}${s.kind === 'website' && seen ? ` (${w.accessed}: ${seen})` : ''}.` : '';
  if (s.kind === 'journal') {
    const pages = T(s.pages) ? `${isRange(s.pages) ? w.pp : w.p} ${dash(s.pages, '–')}` : '', vol = `${T(s.volume)}${T(s.issue) ? `(${T(s.issue)})` : ''}`;
    const tail = [it(T(s.container)), vol, pages].filter(Boolean).join(', ');
    return join([head(`‘${title}’${tail && who ? ',' : tail ? '' : '.'}`), stop(tail), at]);
  }
  const body = head(stop(it(title)));
  if (s.kind === 'thesis') return join([body, `${w[s.degree]}.`, stop(T(s.publisher)), at]);
  if (s.kind === 'website') return join([body, at]);
  return join([body, ed ? (lang === 'id' ? `Edisi ${ed}.` : `${ed} edn.`) : '', stop(T(s.publisher)), at]);
}

// ---------------------------------------------------------------- public

function segments(s: string): Segment[] {
  const out: Segment[] = [];
  let italic = false;
  for (const part of s.split(new RegExp(`([${ON}${OFF}])`))) {
    if (part === ON) italic = true; else if (part === OFF) italic = false; else if (part) out.push({ text: part, italic });
  }
  return out;
}
export const reference = (s: Source, style: Style, lang: Lang, letter = ''): Segment[] => segments(
  style === 'apa' ? apaRef(s, lang, letter) : style === 'mla' ? mlaRef(s, lang) : harvardRef(s, lang, letter));
export const plain = (r: Segment[]) => r.map(x => x.text).join('');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const toHtml = (r: Segment[]) => r.map(x => (x.italic ? `<i>${esc(x.text)}</i>` : esc(x.text))).join('');
/** The list for a word processor: hanging indent of 1.27 cm (half an inch), double spaced. */
export const listHtml = (refs: Segment[][]) => refs.map(r => `<p style="margin:0 0 0 1.27cm;text-indent:-1.27cm;line-height:2;font-family:'Times New Roman',serif;font-size:12pt">${toHtml(r)}</p>`).join('');

export interface InText { parenthetical: string; narrative: string }
/** The citation in the text; `page` is optional. */
export function inText(s: Source, style: Style, lang: Lang, page = '', letter = ''): InText {
  const w = W[lang], f = authorsOf(s).map(a => a.family), n = f.length, limit = style === 'harvard' ? 4 : 3;
  const group = (and: string) => (n >= limit ? `${f[0]} ${w.etal}` : n > 1 ? `${f.slice(0, -1).join(', ')} ${and} ${f[n - 1]}` : f[0]);
  const year = `${T(s.year) || (style === 'harvard' ? w.noDate : w.nd)}${letter && style !== 'mla' ? (T(s.year) || style === 'harvard' ? letter : `-${letter}`) : ''}`;
  const at = T(page) && `${isRange(page) ? w.pp : w.p} ${dash(page, '–')}`, title = T(s.title) || w.noTitle, article = s.kind === 'journal' || (style === 'mla' && s.kind === 'website');
  if (style === 'mla') {
    const who = n ? group(w.and) : article ? `“${title}”` : title, p = dash(page, '-');
    return { parenthetical: `(${[who, p].filter(Boolean).join(' ')})`, narrative: p ? `${who} (${p})` : who };
  }
  const tail = [year, at].filter(Boolean).join(', ');
  if (!n) return article ? { parenthetical: `(“${title},” ${tail})`, narrative: `“${title}” (${tail})` } : { parenthetical: `(${title}, ${tail})`, narrative: `${title} (${tail})` };
  return { parenthetical: `(${group(style === 'apa' ? '&' : w.and)}, ${tail})`, narrative: `${group(w.and)} (${tail})` };
}

const sortTitle = (s: Source) => T(s.title).toLowerCase().replace(/^(the|an?)\s+/, '').replace(/^\P{L}+(?=\p{L})/u, '');
export interface ListItem { index: number; ref: Segment[]; cite: InText }
/** The whole list in alphabetical order, with 2020a, 2020b where author and year are the same. */
export function referenceList(sources: Source[], style: Style, lang: Lang): ListItem[] {
  const who = (s: Source) => authorsOf(s).map(a => `${a.family} ${a.given}`.trim().toLowerCase()).join('|');
  const rows = sources.map((s, index) => ({ s, index, who: who(s), key: who(s) || sortTitle(s) }));
  rows.sort((a, b) => a.key.localeCompare(b.key) || (style === 'mla' ? 0 : (T(a.s.year) || '0').localeCompare(T(b.s.year) || '0')) || sortTitle(a.s).localeCompare(sortTitle(b.s)) || a.index - b.index);
  const group = (r: (typeof rows)[number]) => (r.who ? `${r.who}#${T(r.s.year)}` : `#${r.index}`), count = new Map<string, number>(), seen = new Map<string, number>();
  rows.forEach(r => count.set(group(r), (count.get(group(r)) ?? 0) + 1));
  return rows.map(r => {
    const g = group(r), i = seen.get(g) ?? 0;
    seen.set(g, i + 1);
    const letter = style !== 'mla' && count.get(g)! > 1 ? (i < 26 ? String.fromCharCode(97 + i) : `z${i}`) : '';
    return { index: r.index, ref: reference(r.s, style, lang, letter), cite: inText(r.s, style, lang, '', letter) };
  });
}

// ---------------------------------------------------------------- reference managers

export function ris(sources: Source[]): string {
  const type = { book: 'BOOK', journal: 'JOUR', website: 'ELEC', thesis: 'THES' };
  return sources.map(s => {
    const [sp = '', ep = ''] = dash(s.pages, '-').split('-'), pad = (v: string) => T(v).padStart(2, '0');
    const lines: [string, string][] = [
      ['TY', type[s.kind]], ...authorsOf(s).map((a): [string, string] => ['AU', [a.family, a.given].filter(Boolean).join(', ')]), ['TI', T(s.title)], ['PY', T(s.year)],
      ['DA', T(s.year) && T(s.month) ? `${T(s.year)}/${pad(s.month)}/${T(s.day) ? pad(s.day) : ''}` : ''], ['T2', T(s.container)], ['VL', T(s.volume)], ['IS', T(s.issue)], ['SP', sp], ['EP', ep],
      ['ET', T(s.edition)], ['PB', T(s.publisher)], ['M3', s.kind === 'thesis' ? W.en[s.degree].replace('’', "'") : ''], ['DO', doiUrl(s.doi).replace('https://doi.org/', '')], ['UR', T(s.url)], ['Y2', T(s.accessed).replace(/-/g, '/')],
    ];
    return [...lines.filter(([, v]) => v).map(([k, v]) => `${k}  - ${v}`), 'ER  - '].join('\r\n');
  }).join('\r\n\r\n') + '\r\n';
}

const TEX: Record<string, string> = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
const tex = (s: string) => T(s).replace(/[\\~^&%$#_{}]/g, c => TEX[c] ?? `\\${c}`);
export function bibTeX(sources: Source[]): string {
  const used = new Set<string>(), slug = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
  return sources.map(s => {
    const kind = s.kind === 'journal' ? 'article' : s.kind === 'website' ? 'misc' : s.kind === 'book' ? 'book' : s.degree === 'doctor' ? 'phdthesis' : 'mastersthesis';
    const base = `${slug(authorsOf(s)[0]?.family ?? '')}${slug(s.year)}${slug(T(s.title).split(' ')[0] ?? '')}` || 'source';
    let key = base;
    for (let i = 98; used.has(key); i++) key = `${base}${i < 123 ? String.fromCharCode(i) : i}`;
    used.add(key);
    const month = Number(s.month), fields: [string, string][] = [
      // A name without a given name is protected, so an organisation isn't split up.
      ['author', authorsOf(s).map(a => (a.given ? `${tex(a.family)}, ${tex(a.given)}` : a.family.includes(' ') ? `{${tex(a.family)}}` : tex(a.family))).join(' and ')], ['title', tex(s.title)], [s.kind === 'journal' ? 'journal' : 'howpublished', tex(s.container)],
      ['year', tex(s.year)], ['month', month >= 1 && month <= 12 ? String(month) : ''], ['volume', tex(s.volume)], ['number', tex(s.issue)], ['pages', dash(s.pages, '--')], ['edition', ordinal(s.edition, 'en')],
      [s.kind === 'thesis' ? 'school' : 'publisher', tex(s.publisher)], ['type', s.kind === 'thesis' && s.degree === 'bachelor' ? W.en.bachelor : ''], ['doi', doiUrl(s.doi).replace('https://doi.org/', '')], ['url', T(s.url)], ['note', dateParts(s.accessed) ? `Accessed: ${s.accessed}` : ''],
    ];
    return `@${kind}{${key},\n${fields.filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`;
  }).join('\n\n') + '\n';
}

/** A Word file with a hanging indent. */
export async function referencesDocx(refs: Segment[][], heading: string): Promise<Blob> {
  const { AlignmentType, Document, Packer, Paragraph, TextRun } = await import('docx');
  const font = 'Times New Roman', size = 24, spacing = { line: 480 };
  return Packer.toBlob(new Document({ sections: [{ children: [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing, children: [new TextRun({ text: heading, bold: true, font, size })] }),
    ...refs.map(r => new Paragraph({ spacing, indent: { left: 720, hanging: 720 }, children: r.map(x => new TextRun({ text: x.text, italics: x.italic, font, size })) })),
  ] }] }));
}
