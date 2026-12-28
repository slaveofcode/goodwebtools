import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, FileDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { downloadService } from '@/services/download';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import {
  SOURCE_KINDS, bibTeX, emptySource, inText, listHtml, plain, reference, referenceList, referencesDocx, ris,
  type Author, type Degree, type Segment, type Source, type SourceKind, type Style,
} from '@/tools/documents/citation.lib';
import { Choice, SelectField, TextField, fieldBox, fmt, iconButton } from './DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Fill in a source, copy the reference and the in-text citation, and build the whole list. Your list is saved in this browser.',
  style: 'Style', words: 'Language of the references', wordsEn: 'English (and, et al., p.)', wordsId: 'Indonesian (dan, dkk., hlm.)', kind: 'Source', book: 'Book', journal: 'Journal article', website: 'Website', thesis: 'Thesis',
  authors: 'Authors', family: 'Last name', given: 'First names', author: 'Author {n}', authorHint: 'For an organisation or a person with one name, fill in only the last name.', addAuthor: 'Add author', removeAuthor: 'Remove author {n}',
  title: 'Title', titleHint: 'Type it with the capitals your style asks for: APA uses capitals only for the first word and names.', year: 'Year', month: 'Month', day: 'Day', edition: 'Edition number', publisher: 'Publisher', container_journal: 'Journal name', container_website: 'Website name', volume: 'Volume', issue: 'Issue', pages: 'Pages', doi: 'DOI', url: 'Link (URL)', accessed: 'Date you read it', degree: 'Degree', bachelor: 'Undergraduate (skripsi)', master: 'Master’s', doctor: 'Doctoral', university: 'University',
  result: 'Reference', inText: 'In the text', paren: 'In brackets', narrative: 'In the sentence', page: 'Page you quote (optional)', copy: 'Copy', add: 'Add to list', save: 'Save changes', cancel: 'Cancel', needTitle: 'Fill in the title or an author first.',
  list: 'Reference list', heading: 'References', headingMla: 'Works Cited', count: '{n} sources', empty: 'Sources you add appear here in alphabetical order.', edit: 'Edit source {n}', remove: 'Delete source {n}', copyAll: 'Copy list', copied: 'Copied', docx: 'Download Word', clear: 'Delete list', confirm: 'Delete all sources from the list?',
  note: 'Styles follow APA 7, MLA 9 and Harvard as in Cite Them Right. Universities often have their own version, so check the result against your guide.', none: '—',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Isi satu sumber, salin daftar pustaka dan sitasinya, lalu susun daftarnya sampai lengkap. Daftar Anda tersimpan di browser ini.',
    style: 'Gaya', words: 'Bahasa daftar pustaka', wordsEn: 'Inggris (and, et al., p.)', wordsId: 'Indonesia (dan, dkk., hlm.)', kind: 'Sumber', book: 'Buku', journal: 'Artikel jurnal', website: 'Situs web', thesis: 'Skripsi / tesis',
    authors: 'Penulis', family: 'Nama belakang', given: 'Nama depan', author: 'Penulis {n}', authorHint: 'Untuk lembaga atau orang dengan satu kata nama, isi nama belakang saja.', addAuthor: 'Tambah penulis', removeAuthor: 'Hapus penulis {n}',
    title: 'Judul', titleHint: 'Ketik dengan huruf besar sesuai gayanya: APA hanya memakai huruf besar pada kata pertama dan nama.', year: 'Tahun', month: 'Bulan', day: 'Tanggal', edition: 'Edisi ke-', publisher: 'Penerbit', container_journal: 'Nama jurnal', container_website: 'Nama situs', volume: 'Volume', issue: 'Nomor', pages: 'Halaman', doi: 'DOI', url: 'Tautan (URL)', accessed: 'Tanggal akses', degree: 'Jenjang', bachelor: 'Skripsi (S1)', master: 'Tesis (S2)', doctor: 'Disertasi (S3)', university: 'Universitas',
    result: 'Daftar pustaka', inText: 'Sitasi dalam teks', paren: 'Dalam kurung', narrative: 'Dalam kalimat', page: 'Halaman yang dikutip (opsional)', copy: 'Salin', add: 'Tambahkan ke daftar', save: 'Simpan perubahan', cancel: 'Batal', needTitle: 'Isi judul atau penulisnya dulu.',
    list: 'Daftar pustaka Anda', heading: 'Daftar Pustaka', headingMla: 'Daftar Pustaka', count: '{n} sumber', empty: 'Sumber yang Anda tambahkan muncul di sini, urut abjad.', edit: 'Ubah sumber {n}', remove: 'Hapus sumber {n}', copyAll: 'Salin daftar', copied: 'Tersalin', docx: 'Unduh Word', clear: 'Hapus daftar', confirm: 'Hapus semua sumber dari daftar?',
    note: 'Mengikuti APA 7, MLA 9, dan Harvard versi Cite Them Right. Banyak kampus punya aturan sendiri, jadi cocokkan hasilnya dengan pedoman kampus Anda.', none: '—',
  },
};
const MONTHS = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'] };

const STORE = 'gwt:citation-generator:v1';
interface Saved { style: Style; words: Lang; draft: Source; list: Source[] }
function cleanSource(raw: unknown): Source {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Source>, d = emptySource(SOURCE_KINDS.includes(s.kind as SourceKind) ? s.kind! : 'book');
  const out = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'string' && typeof s[k as keyof Source] === 'string' ? s[k as keyof Source] : v])) as unknown as Source;
  const authors = Array.isArray(s.authors) ? s.authors.map(a => ({ family: String(a?.family ?? ''), given: String(a?.given ?? '') })) : [];
  return { ...out, kind: d.kind, authors: authors.length ? authors : d.authors, degree: ['bachelor', 'master', 'doctor'].includes(out.degree) ? out.degree : 'bachelor' };
}

const Ref = ({ segments }: { segments: Segment[] }) => <>{segments.map((s, i) => (s.italic ? <i key={i}>{s.text}</i> : <span key={i}>{s.text}</span>))}</>;

/** Copy with italics and hanging indent for word processors, and plain text for everything else. */
function CopyRich({ refs, label, done, testId }: { refs: Segment[][]; label: string; done: string; testId?: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    const text = refs.map(plain).join('\n');
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([listHtml(refs)], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
      } else await navigator.clipboard.writeText(text);
      setOk(true); setTimeout(() => setOk(false), 1500);
    } catch { /* clipboard blocked */ }
  };
  return <Button variant="secondary" onClick={() => void copy()} disabled={!refs.length} data-testid={testId}>{ok ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{ok ? done : label}</Button>;
}

export default function CitationGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [style, setStyle] = useState<Style>('apa');
  const [words, setWords] = useState<Lang>(lang);
  const [s, setS] = useState<Source>(() => emptySource('book'));
  const [list, setList] = useState<Source[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [page, setPage] = useState('');
  const [hint, setHint] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const d = loadJson<Partial<Saved>>(STORE);
    if (d && typeof d === 'object') {
      if (['apa', 'mla', 'harvard'].includes(d.style ?? '')) setStyle(d.style!);
      if (d.words === 'en' || d.words === 'id') setWords(d.words);
      setS(cleanSource(d.draft));
      if (Array.isArray(d.list)) setList(d.list.slice(0, 1000).map(cleanSource));
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, { style, words, draft: editing === null ? s : emptySource(s.kind), list } satisfies Saved), 300);
    return () => clearTimeout(id);
  }, [style, words, s, list, editing, loaded]);

  const set = (p: Partial<Source>) => { setHint(''); setS(x => ({ ...x, ...p })); };
  const setAuthor = (i: number, p: Partial<Author>) => set({ authors: s.authors.map((a, j) => (j === i ? { ...a, ...p } : a)) });
  const filled = s.title.trim() !== '' || s.authors.some(a => a.family.trim() || a.given.trim());
  const ref = useMemo(() => reference(s, style, words), [s, style, words]), cite = useMemo(() => inText(s, style, words, page), [s, style, words, page]);
  const items = useMemo(() => referenceList(list, style, words), [list, style, words]), refs = items.map(i => i.ref), ordered = items.map(i => list[i.index]);
  const heading = (words === 'id' ? TR.id : TR.en)[style === 'mla' ? 'headingMla' : 'heading'];

  const commit = () => {
    if (!filled) { setHint(t.needTitle); return; }
    setList(l => (editing === null ? [...l, s] : l.map((x, i) => (i === editing ? s : x))));
    setS(emptySource(s.kind)); setEditing(null); setPage('');
  };
  const text = (k: Exclude<keyof Source, 'authors' | 'kind' | 'degree'>, label: string, extra: { hint?: string; placeholder?: string; type?: 'date' | 'url' } = {}) => <TextField label={label} value={s[k]} onChange={v => set({ [k]: v })} {...extra} />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Choice label={t.style} value={style} onChange={setStyle} options={[['apa', 'APA 7'], ['mla', 'MLA 9'], ['harvard', 'Harvard']]} />
        <SelectField label={t.words} value={words} onChange={setWords} options={[['en', t.wordsEn], ['id', t.wordsId]]} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3 border-2 border-border p-3">
          <Choice label={t.kind} value={s.kind} onChange={kind => set({ kind })} options={SOURCE_KINDS.map(k => [k, t[k]] as const)} />
          <fieldset className="space-y-2" data-testid="authors">
            <legend className="text-sm font-semibold">{t.authors}</legend>
            {s.authors.map((a, i) => (
              <div key={i} className="flex items-end gap-2" role="group" aria-label={fmt(t.author, { n: i + 1 })}>
                <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                  <TextField label={t.family} value={a.family} onChange={family => setAuthor(i, { family })} />
                  <TextField label={t.given} value={a.given} onChange={given => setAuthor(i, { given })} />
                </div>
                {s.authors.length > 1 && <button type="button" className={iconButton} aria-label={fmt(t.removeAuthor, { n: i + 1 })} onClick={() => set({ authors: s.authors.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button>}
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{t.authorHint}</p>
            <Button variant="secondary" onClick={() => set({ authors: [...s.authors, { family: '', given: '' }] })}><Plus className="h-4 w-4" />{t.addAuthor}</Button>
          </fieldset>
          {text('title', t.title, { hint: t.titleHint })}
          {(s.kind === 'journal' || s.kind === 'website') && text('container', t[`container_${s.kind}`])}
          <div className="grid grid-cols-3 gap-3">
            {text('year', t.year)}
            {s.kind === 'website' && <>
              <div className="min-w-0 space-y-1 text-sm">
                <label htmlFor="cite-month" className="block font-semibold">{t.month}</label>
                <select id="cite-month" className={fieldBox} value={s.month} onChange={e => set({ month: e.target.value })}>
                  <option value="">{t.none}</option>
                  {MONTHS[lang].map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
              {text('day', t.day)}
            </>}
            {s.kind === 'journal' && <>{text('volume', t.volume)}{text('issue', t.issue)}{text('pages', t.pages, { placeholder: '45-60' })}</>}
            {s.kind === 'book' && text('edition', t.edition)}
          </div>
          {s.kind === 'thesis' && <SelectField label={t.degree} value={s.degree} onChange={(degree: Degree) => set({ degree })} options={[['bachelor', t.bachelor], ['master', t.master], ['doctor', t.doctor]]} />}
          {(s.kind === 'book' || s.kind === 'thesis') && text('publisher', s.kind === 'book' ? t.publisher : t.university)}
          {(s.kind === 'book' || s.kind === 'journal') && text('doi', t.doi, { placeholder: '10.1000/xyz123' })}
          {text('url', t.url, { type: 'url', placeholder: 'https://' })}
          {s.kind === 'website' && text('accessed', t.accessed, { type: 'date' })}
        </div>
        <div className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:self-start">
          <section className="space-y-3 border-2 border-border p-3 shadow-brutal-sm" aria-label={t.result}>
            <h2 className="text-sm font-bold uppercase tracking-wide">{t.result}</h2>
            <p className={`break-words pl-8 -indent-8 font-serif text-base leading-relaxed ${filled ? '' : 'text-muted-foreground'}`} data-testid="reference"><Ref segments={ref} /></p>
            <CopyRich refs={filled ? [ref] : []} label={t.copy} done={t.copied} testId="copy-reference" />
            <h3 className="text-sm font-bold">{t.inText}</h3>
            <TextField label={t.page} value={page} onChange={setPage} />
            {(['parenthetical', 'narrative'] as const).map(k => (
              <div key={k} className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 break-words text-sm"><span className="block text-xs text-muted-foreground">{k === 'narrative' ? t.narrative : t.paren}</span><span className="font-serif text-base" data-testid={k}>{cite[k]}</span></p>
                <CopyButton value={filled ? cite[k] : ''} label={t.copy} />
              </div>
            ))}
            <div className="flex flex-wrap gap-3">
              <Button onClick={commit}><Plus className="h-4 w-4" />{editing === null ? t.add : t.save}</Button>
              {editing !== null && <Button variant="ghost" onClick={() => { setEditing(null); setS(emptySource(s.kind)); }}>{t.cancel}</Button>}
            </div>
            {hint && <p role="alert" className="text-sm font-semibold">{hint}</p>}
          </section>
          <p className="text-xs text-muted-foreground">{t.note}</p>
        </div>
      </div>
      <section className="space-y-3 border-2 border-border p-3" aria-label={t.list}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide">{t.list}</h2>
          <span className="text-sm" data-testid="source-count">{fmt(t.count, { n: list.length })}</span>
        </div>
        {!items.length && <p className="text-sm text-muted-foreground">{t.empty}</p>}
        <ol className="space-y-3" data-testid="reference-list">
          {items.map((x, n) => (
            <li key={x.index} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="break-words pl-8 -indent-8 font-serif text-base leading-relaxed"><Ref segments={x.ref} /></p>
                <p className="pl-8 text-xs text-muted-foreground">{x.cite.parenthetical}</p>
              </div>
              <button type="button" className={iconButton} aria-label={fmt(t.edit, { n: n + 1 })} onClick={() => { setS(list[x.index]); setEditing(x.index); setHint(''); }}><Pencil className="h-4 w-4" /></button>
              <button type="button" className={iconButton} aria-label={fmt(t.remove, { n: n + 1 })} onClick={() => { setList(l => l.filter((_, i) => i !== x.index)); if (editing !== null) { setEditing(null); setS(emptySource(s.kind)); } }}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ol>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-3">
            <CopyRich refs={refs} label={t.copyAll} done={t.copied} testId="copy-list" />
            <Button variant="secondary" onClick={() => void referencesDocx(refs, heading).then(b => downloadService.download(b, words === 'id' ? 'daftar-pustaka.docx' : 'references.docx'))}><FileDown className="h-4 w-4" />{t.docx}</Button>
            <DownloadTextButton text={ris(ordered)} filename="references.ris" mime="application/x-research-info-systems" label="RIS" />
            <DownloadTextButton text={bibTeX(ordered)} filename="references.bib" mime="application/x-bibtex" label="BibTeX" />
            <Button variant="ghost" onClick={() => { if (window.confirm(t.confirm)) { setList([]); setEditing(null); } }}>{t.clear}</Button>
          </div>
        )}
      </section>
    </div>
  );
}
