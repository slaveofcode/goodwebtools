import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, FolderArchive, ImagePlus, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { downloadService } from '@/services/download';
import { loadJson, saveJson, todayIso } from '@/tools/documents/doc-common.lib';
import { artPdf, artSvg, countImageText, isHex, loadMeasure, pictureDataUrl, type ArtMeasure } from '@/tools/documents/art.lib';
import { MAX_PEOPLE, TEMPLATES, certificatePage, defaultCertificate, fileNames, readPeople, type Certificate, type Person, type Signer, type Template } from '@/tools/documents/certificate.lib';
import { SignatureInput } from './SignatureInput';
import { AreaField, ColorField, SelectField, Section, TextField, fmt, iconButton } from './DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Design a certificate once, paste the list of names, and get a print-ready PDF for everyone. Everything stays in your browser.',
  design: 'Design', shape: 'Page', landscape: 'A4 landscape', portrait: 'A4 portrait', color: 'Main colour', accent: 'Accent colour',
  classic: 'Classic frame', guilloche: 'Woven line border', ribbon: 'Waves & medal', side: 'Side panel', kawung: 'Kawung batik', minimal: 'Minimal',
  text: 'Text', org: 'Organisation', title: 'Title', subtitle: 'Subtitle', given: 'Line above the name', body: 'What it is for', bodyHint: 'With a pasted table you can use its column titles, for example {class} or {score}.',
  number: 'Certificate number', numberHint: '{n:3} = 001, 002…; {roman} = month in Roman numerals; {month} and {year} follow the date. Leave empty for no number.', start: 'First number', place: 'Place', date: 'Date',
  logo: 'Add logo', removeLogo: 'Remove logo', signers: 'Signatures', signer: 'Signature {n}', name: 'Name', role: 'Position', addSigner: 'Add signature', removeSigner: 'Remove signature {n}',
  names: 'Names', namesLabel: 'Names, one per line', namesHint: 'Or paste cells from a spreadsheet with a title row that has a “Name” column. Up to {n} people.', load: 'Load CSV file', count: '{n} people', columns: 'Columns you can use: {c}',
  sampleName: 'Participant Name', preview: 'Preview', prev: 'Previous certificate', next: 'Next certificate', at: '{i} of {n}',
  pdf: 'Download PDF', zip: 'ZIP, one PDF each', working: 'Making certificates…', failed: 'The certificates could not be made.', badPicture: 'That picture could not be opened.',
  cut: 'Some text is too long for the page and was cut. Shorten it.', image: 'Letters outside the Latin alphabet (or emoji) are placed in the PDF as pictures, so they can’t be selected.', needName: 'Add at least one name.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Desain sertifikat sekali, tempel daftar nama, lalu dapatkan PDF siap cetak untuk semua orang. Semuanya tetap di browser Anda.',
    design: 'Desain', shape: 'Halaman', landscape: 'A4 mendatar', portrait: 'A4 tegak', color: 'Warna utama', accent: 'Warna aksen',
    classic: 'Bingkai klasik', guilloche: 'Bingkai anyaman garis', ribbon: 'Gelombang & medali', side: 'Panel samping', kawung: 'Batik kawung', minimal: 'Minimalis',
    text: 'Teks', org: 'Lembaga', title: 'Judul', subtitle: 'Subjudul', given: 'Baris di atas nama', body: 'Keterangan', bodyHint: 'Dengan tabel yang ditempel, judul kolomnya bisa dipakai, misalnya {kelas} atau {nilai}.',
    number: 'Nomor sertifikat', numberHint: '{n:3} = 001, 002…; {roman} = bulan dalam angka Romawi; {month} dan {year} mengikuti tanggal. Kosongkan jika tanpa nomor.', start: 'Nomor pertama', place: 'Tempat', date: 'Tanggal',
    logo: 'Tambah logo', removeLogo: 'Hapus logo', signers: 'Tanda tangan', signer: 'Tanda tangan {n}', name: 'Nama', role: 'Jabatan', addSigner: 'Tambah tanda tangan', removeSigner: 'Hapus tanda tangan {n}',
    names: 'Nama penerima', namesLabel: 'Nama, satu per baris', namesHint: 'Atau tempel sel dari spreadsheet dengan baris judul yang punya kolom “Nama”. Maksimal {n} orang.', load: 'Muat file CSV', count: '{n} orang', columns: 'Kolom yang bisa dipakai: {c}',
    sampleName: 'Nama Peserta', preview: 'Pratinjau', prev: 'Sertifikat sebelumnya', next: 'Sertifikat berikutnya', at: '{i} dari {n}',
    pdf: 'Unduh PDF', zip: 'ZIP, satu PDF per orang', working: 'Membuat sertifikat…', failed: 'Sertifikat gagal dibuat.', badPicture: 'Gambar itu tidak bisa dibuka.',
    cut: 'Ada teks yang terlalu panjang untuk halaman ini dan terpotong. Persingkat teksnya.', image: 'Huruf non-Latin (atau emoji) dimasukkan ke PDF sebagai gambar, jadi tidak bisa diseleksi.', needName: 'Isi minimal satu nama.',
  },
};

const STORE = 'gwt:certificate-maker:v1';
interface Draft { c: Certificate; names: string }
function restore(raw: unknown, d: Certificate): Draft {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Draft>, c = (s.c && typeof s.c === 'object' ? s.c : {}) as Partial<Certificate>;
  const str = (v: unknown, x: string) => (typeof v === 'string' ? v : x), pic = (v: unknown) => (typeof v === 'string' && v.startsWith('data:image/') ? v : undefined);
  return {
    names: str(s.names, ''),
    c: {
      ...d, ...Object.fromEntries((['title', 'subtitle', 'given', 'body', 'number', 'place', 'date', 'org'] as const).map(k => [k, str(c[k], d[k])])),
      template: TEMPLATES.includes(c.template as Template) ? c.template! : d.template, portrait: c.portrait === true,
      color: isHex(c.color) ? c.color : d.color, accent: isHex(c.accent) ? c.accent : d.accent,
      start: Number.isInteger(c.start) && c.start! >= 0 ? c.start! : 1, logo: pic(c.logo),
      signers: Array.isArray(c.signers) ? c.signers.slice(0, 3).map(x => ({ name: str(x?.name, ''), role: str(x?.role, ''), signature: pic(x?.signature) })) : d.signers,
    },
  };
}

export default function CertificateMaker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [c, setC] = useState<Certificate>(() => defaultCertificate(lang, ''));
  const [names, setNames] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [measure, setMeasure] = useState<ArtMeasure | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const d = restore(loadJson(STORE), defaultCertificate(lang, todayIso()));
    setC(d.c); setNames(d.names); setLoaded(true);
    let live = true;
    void loadMeasure().then(m => { if (live) setMeasure(() => m); });
    return () => { live = false; };
  }, [lang]);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, { c, names }), 300);
    return () => clearTimeout(id);
  }, [c, names, loaded]);

  const set = (p: Partial<Certificate>) => { setError(''); setC(x => ({ ...x, ...p })); };
  const setSigner = (i: number, p: Partial<Signer>) => set({ signers: c.signers.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const { people, columns } = useMemo(() => readPeople(names), [names]);
  const list = useMemo<Person[]>(() => (people.length ? people : [{ name: t.sampleName, fields: {} }]), [people, t]);
  const shown = Math.min(at, list.length - 1);
  const current = useMemo(() => (measure ? certificatePage(c, list[shown], c.start + shown, measure, lang) : null), [c, list, shown, measure, lang]);
  const svg = useMemo(() => (current && measure ? artSvg(current.page, measure) : ''), [current, measure]);

  const download = async (zip: boolean) => {
    if (!people.length) { setError(t.needName); return; }
    if (!measure) return;
    setBusy(true); setError('');
    try {
      const pages = people.map((p, i) => certificatePage(c, p, c.start + i, measure, lang).page);
      const pdf = async (x: typeof pages) => new Blob([await artPdf(x, c.title) as BlobPart], { type: 'application/pdf' });
      const base = lang === 'id' ? 'sertifikat' : 'certificates';
      if (zip) {
        const files = fileNames(people.map(p => p.name)), out: { blob: Blob; filename: string }[] = [];
        for (let i = 0; i < pages.length; i++) out.push({ blob: await pdf([pages[i]]), filename: files[i] });
        await downloadService.downloadZip(out, `${base}.zip`);
      } else await downloadService.download(await pdf(pages), `${base}.pdf`);
    } catch { setError(t.failed); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Section title={t.names}>
            <AreaField label={t.namesLabel} value={names} onChange={v => { setNames(v); setAt(0); setError(''); }} rows={5} placeholder={t.sampleName} hint={fmt(t.namesHint, { n: MAX_PEOPLE })} />
            <div className="flex flex-wrap items-center gap-3">
              <LoadFileButton label={t.load} accept=".csv,.tsv,.txt,text/csv" onLoad={v => { setNames(v); setAt(0); }} />
              <span className="text-sm font-semibold" data-testid="people-count">{fmt(t.count, { n: people.length })}</span>
            </div>
            {columns.length > 0 && <p className="break-words text-xs text-muted-foreground">{fmt(t.columns, { c: columns.map(x => `{${x}}`).join(' ') })}</p>}
          </Section>
          <Section title={t.design}>
            <div className="grid grid-cols-2 gap-3">
              <SelectField label={t.design} value={c.template} onChange={template => set({ template })} options={TEMPLATES.map(x => [x, t[x]] as const)} />
              <SelectField label={t.shape} value={c.portrait ? 'p' : 'l'} onChange={v => set({ portrait: v === 'p' })} options={[['l', t.landscape], ['p', t.portrait]]} />
              <ColorField label={t.color} value={c.color} onChange={color => set({ color })} />
              <ColorField label={t.accent} value={c.accent} onChange={accent => set({ accent })} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 border-2 border-border bg-muted px-3 py-2 text-xs font-bold uppercase tracking-wide shadow-brutal">
                <ImagePlus className="h-4 w-4" />{t.logo}
                <input type="file" accept="image/*" className="sr-only" data-testid="logo-upload" onChange={async e => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (f) try { set({ logo: await pictureDataUrl(f) }); } catch { setError(t.badPicture); }
                }} />
              </label>
              {c.logo && <><img src={c.logo} alt="Logo" className="h-10 border-2 border-border bg-white object-contain" /><Button variant="ghost" onClick={() => set({ logo: undefined })}>{t.removeLogo}</Button></>}
            </div>
          </Section>
          <Section title={t.text}>
            <TextField label={t.org} value={c.org} onChange={org => set({ org })} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label={t.title} value={c.title} onChange={title => set({ title })} />
              <TextField label={t.subtitle} value={c.subtitle} onChange={subtitle => set({ subtitle })} />
            </div>
            <TextField label={t.given} value={c.given} onChange={given => set({ given })} />
            <AreaField label={t.body} value={c.body} onChange={body => set({ body })} hint={t.bodyHint} />
            <TextField label={t.number} value={c.number} onChange={number => set({ number })} hint={t.numberHint} />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className="block min-w-0 space-y-1 text-sm">
                <span className="block font-semibold">{t.start}</span>
                <input type="text" inputMode="numeric" value={c.start} onChange={e => set({ start: Math.min(9_999_999, Number(e.target.value.replace(/\D/g, '')) || 0) })} className="w-full min-w-0 border-2 border-border bg-muted p-2 text-sm" />
              </label>
              <TextField label={t.place} value={c.place} onChange={place => set({ place })} />
              <TextField label={t.date} type="date" value={c.date} onChange={date => set({ date })} />
            </div>
          </Section>
          <Section title={t.signers} testId="signers">
            {c.signers.map((s, i) => (
              <fieldset key={i} className="space-y-2 border-2 border-border p-3">
                <legend className="px-1 text-xs font-bold">{fmt(t.signer, { n: i + 1 })}</legend>
                <div className="flex items-end gap-2">
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                    <TextField label={t.name} value={s.name} onChange={name => setSigner(i, { name })} />
                    <TextField label={t.role} value={s.role} onChange={role => setSigner(i, { role })} />
                  </div>
                  <button type="button" className={iconButton} aria-label={fmt(t.removeSigner, { n: i + 1 })} onClick={() => set({ signers: c.signers.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></button>
                </div>
                <SignatureInput lang={lang} value={s.signature} onChange={signature => setSigner(i, { signature })} />
              </fieldset>
            ))}
            {c.signers.length < 3 && <Button variant="secondary" onClick={() => set({ signers: [...c.signers, { name: '', role: '' }] })}><Plus className="h-4 w-4" />{t.addSigner}</Button>}
          </Section>
        </div>
        <div className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide">{t.preview}</h2>
            <div className="flex items-center gap-2 text-sm">
              <button type="button" className={iconButton} aria-label={t.prev} disabled={shown === 0} onClick={() => setAt(shown - 1)}><ChevronLeft className="h-4 w-4" /></button>
              <span data-testid="position" className="tabular-nums">{fmt(t.at, { i: shown + 1, n: list.length })}</span>
              <button type="button" className={iconButton} aria-label={t.next} disabled={shown >= list.length - 1} onClick={() => setAt(shown + 1)}><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className={`border-2 border-border bg-white shadow-brutal-sm [&>svg]:block ${c.portrait ? 'mx-auto max-w-md' : ''}`} data-testid="certificate-preview" dangerouslySetInnerHTML={{ __html: svg }} />
          {current?.cut && <Alert variant="error">{t.cut}</Alert>}
          {current && countImageText([current.page]) > 0 && <p className="text-xs text-muted-foreground" data-testid="image-note">{t.image}</p>}
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void download(false)} disabled={busy || !measure}><FileDown className="h-4 w-4" />{busy ? t.working : t.pdf}</Button>
            <Button variant="secondary" onClick={() => void download(true)} disabled={busy || !measure}><FolderArchive className="h-4 w-4" />{t.zip}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
