import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Download, FileJson, FileText, ImagePlus, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { downloadService } from '@/services/download';
import {
  emptyCv, sampleCv, normalizeCv, parseCvJson, cvToJson, moveItem, cvSections, contactLine, cvPdf, cvDocx, cvFileName,
  emptyExperience, emptyEducation, emptyCertification, ACCENTS,
  type CvData, type CvExperience, type CvEducation, type CvCertification,
} from '@/tools/documents/cv.lib';
import type { Lang } from '@/i18n/config';

export const CV_DRAFT_KEY = 'gwt-cv-maker-draft';

const TR = {
  en: {
    intro: 'Build an ATS-friendly CV: one column, real text and standard headings that job portals and HR software can read. Your draft is saved on this device only.',
    example: 'Load example', clear: 'Clear', confirmClear: 'Clear the whole CV?', importJson: 'Import JSON', exportJson: 'Save data (JSON)', pdf: 'Download PDF', docx: 'Download Word (DOCX)',
    importErr: 'That file isn’t a CV data file.', imported: 'CV loaded.',
    layout: 'Layout', template: 'Template', classic: 'Classic', modern: 'Modern', accent: 'Accent colour', headingLang: 'CV language (headings)',
    personal: 'Personal details', name: 'Full name', title: 'Job title / headline', phone: 'Phone', email: 'Email', city: 'City', links: 'LinkedIn / website',
    linksHint: 'Separate several links with commas.',
    photo: 'Photo', showPhoto: 'Add a photo', photoHint: 'Many Indonesian employers ask for a photo, but ATS software ignores it. Leave it off for international applications.',
    pickPhoto: 'Choose photo', removePhoto: 'Remove photo',
    summary: 'Summary', summaryHint: '2–4 sentences: who you are, what you’re good at, what you’re looking for.',
    experience: 'Work experience', addExperience: 'Add experience', role: 'Position', company: 'Company / organisation', start: 'Start', end: 'End', present: 'I work here now',
    bullets: 'Achievements (one per line)', bulletsHint: 'Start with a verb and add numbers where you can.',
    education: 'Education', addEducation: 'Add education', school: 'School / university', degree: 'Degree & major', gpa: 'GPA', notes: 'Notes (thesis, honours…)',
    skills: 'Skills', skillsHint: 'Separate with commas.', languages: 'Languages', certifications: 'Certifications & training', addCert: 'Add certificate', certName: 'Certificate', issuer: 'Issuer', year: 'Year',
    up: 'Move up', down: 'Move down', remove: 'Remove', preview: 'Preview', empty: 'Fill in the form or load the example to see your CV here.',
    monthHint: 'YYYY-MM or year',
  },
  id: {
    intro: 'Buat CV yang ramah ATS: satu kolom, teks asli, dan judul bagian standar yang bisa dibaca portal lowongan dan software HRD. Draf Anda hanya disimpan di perangkat ini.',
    example: 'Muat contoh', clear: 'Kosongkan', confirmClear: 'Kosongkan seluruh CV?', importJson: 'Impor JSON', exportJson: 'Simpan data (JSON)', pdf: 'Unduh PDF', docx: 'Unduh Word (DOCX)',
    importErr: 'Berkas itu bukan berkas data CV.', imported: 'CV dimuat.',
    layout: 'Tata letak', template: 'Template', classic: 'Klasik', modern: 'Modern', accent: 'Warna aksen', headingLang: 'Bahasa CV (judul bagian)',
    personal: 'Data diri', name: 'Nama lengkap', title: 'Posisi / headline', phone: 'Nomor HP', email: 'Email', city: 'Kota', links: 'LinkedIn / situs web',
    linksHint: 'Pisahkan beberapa tautan dengan koma.',
    photo: 'Foto', showPhoto: 'Tambahkan foto', photoHint: 'Banyak perusahaan di Indonesia meminta foto, tetapi software ATS mengabaikannya. Matikan untuk lamaran internasional.',
    pickPhoto: 'Pilih foto', removePhoto: 'Hapus foto',
    summary: 'Ringkasan', summaryHint: '2–4 kalimat: siapa Anda, keunggulan Anda, dan posisi yang Anda cari.',
    experience: 'Pengalaman kerja', addExperience: 'Tambah pengalaman', role: 'Posisi', company: 'Perusahaan / organisasi', start: 'Mulai', end: 'Selesai', present: 'Masih bekerja di sini',
    bullets: 'Pencapaian (satu per baris)', bulletsHint: 'Awali dengan kata kerja dan sertakan angka bila bisa.',
    education: 'Pendidikan', addEducation: 'Tambah pendidikan', school: 'Sekolah / universitas', degree: 'Jenjang & jurusan', gpa: 'IPK / nilai', notes: 'Catatan (skripsi, predikat…)',
    skills: 'Keahlian', skillsHint: 'Pisahkan dengan koma.', languages: 'Bahasa', certifications: 'Sertifikasi & pelatihan', addCert: 'Tambah sertifikat', certName: 'Sertifikat', issuer: 'Penerbit', year: 'Tahun',
    up: 'Naikkan', down: 'Turunkan', remove: 'Hapus', preview: 'Pratinjau', empty: 'Isi formulir atau muat contoh untuk melihat CV Anda di sini.',
    monthHint: 'TTTT-BB atau tahun',
  },
};
type T = typeof TR.en;

const input = 'w-full border-2 border-border bg-muted p-2 text-sm';

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1 text-xs">
      <label className="block space-y-1">
        <span className="font-semibold">{label}</span>
        {children}
      </label>
      {hint && <span className="block text-muted-foreground">{hint}</span>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 border-2 border-border p-3">
      <legend className="px-1 text-sm font-black uppercase tracking-wide">{title}</legend>
      {children}
    </fieldset>
  );
}

function EntryTools({ t, i, n, onMove, onRemove }: { t: T; i: number; n: number; onMove: (d: -1 | 1) => void; onRemove: () => void }) {
  const btn = 'border-2 border-border p-1 disabled:opacity-30';
  return (
    <div className="flex justify-end gap-1">
      <button type="button" className={btn} aria-label={t.up} title={t.up} disabled={i === 0} onClick={() => onMove(-1)}><ArrowUp className="h-4 w-4" /></button>
      <button type="button" className={btn} aria-label={t.down} title={t.down} disabled={i === n - 1} onClick={() => onMove(1)}><ArrowDown className="h-4 w-4" /></button>
      <button type="button" className={btn} aria-label={t.remove} title={t.remove} onClick={onRemove}><X className="h-4 w-4" /></button>
    </div>
  );
}

/** Downscale a picked photo to a 3:4 JPEG so the draft stays small. */
async function photoToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new window.Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const W = 300, H = 400;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;
    const scale = Math.max(W / img.width, H / img.height);
    const w = img.width * scale, h = img.height * scale;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    return c.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadDraft(): CvData | null {
  try {
    const raw = localStorage.getItem(CV_DRAFT_KEY);
    return raw ? normalizeCv(JSON.parse(raw)) : null;
  } catch { return null; }
}

export default function CvMaker({ lang = 'en' }: { lang?: Lang }) {
  const t: T = lang === 'id' ? TR.id : TR.en;
  const [cv, setCv] = useState<CvData>(() => ({ ...emptyCv(), headingLang: lang === 'id' ? 'id' : 'en' }));
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  useEffect(() => { const d = loadDraft(); if (d) setCv(d); setLoaded(true); }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(CV_DRAFT_KEY, JSON.stringify(cv)); } catch { /* storage full or unavailable */ }
  }, [cv, loaded]);

  const set = (patch: Partial<CvData>) => setCv(c => ({ ...c, ...patch }));
  const setPersonal = (k: keyof CvData['personal'], v: string) => setCv(c => ({ ...c, personal: { ...c.personal, [k]: v } }));
  type ListKey = 'experience' | 'education' | 'certifications';
  const updateList = <K extends ListKey>(key: K, fn: (list: CvData[K]) => CvData[K]) => setCv(c => ({ ...c, [key]: fn(c[key]) }));
  const setEntry = <K extends ListKey>(key: K, i: number, patch: Partial<CvData[K][number]>) =>
    updateList(key, list => list.map((e, j) => (j === i ? { ...e, ...patch } : e)) as CvData[K]);

  const sections = useMemo(() => cvSections(cv), [cv]);
  const modern = cv.template === 'modern';
  const accent = modern ? cv.accent : '#000000';
  const hasContent = !!(cv.personal.name || sections.length);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ kind: 'error', text: (e as Error).message }); } finally { setBusy(false); }
  };
  const downloadPdf = () => run(async () => {
    const bytes = await cvPdf(cv);
    await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), cvFileName(cv, 'pdf'));
  });
  const downloadDocx = () => run(async () => {
    await downloadService.download(await cvDocx(cv), cvFileName(cv, 'docx'));
  });
  const downloadJson = () => run(async () => {
    await downloadService.download(new Blob([cvToJson(cv)], { type: 'application/json' }), cvFileName(cv, 'json'));
  });
  const importJson = (text: string) => {
    try { setCv(parseCvJson(text)); setMsg({ kind: 'success', text: t.imported }); } catch { setMsg({ kind: 'error', text: t.importErr }); }
  };
  const pickPhoto = async (file?: File) => {
    if (!file) return;
    try { set({ photo: await photoToDataUrl(file), showPhoto: true }); } catch { /* not an image */ }
  };

  const expCard = (e: CvExperience, i: number) => (
    <div key={e.id} data-testid="experience-entry" className="space-y-2 border-2 border-dashed border-border p-2">
      <EntryTools t={t} i={i} n={cv.experience.length} onMove={d => updateList('experience', l => moveItem(l, i, d))} onRemove={() => updateList('experience', l => l.filter((_, j) => j !== i))} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label={t.role}><input className={input} value={e.role} onChange={ev => setEntry('experience', i, { role: ev.target.value })} /></Field>
        <Field label={t.company}><input className={input} value={e.company} onChange={ev => setEntry('experience', i, { company: ev.target.value })} /></Field>
        <Field label={t.city}><input className={input} value={e.city} onChange={ev => setEntry('experience', i, { city: ev.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={t.start}><input className={input} type="month" value={e.start} onChange={ev => setEntry('experience', i, { start: ev.target.value })} /></Field>
          <Field label={t.end}><input className={input} type="month" value={e.end} disabled={e.present} onChange={ev => setEntry('experience', i, { end: ev.target.value })} /></Field>
        </div>
      </div>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={e.present} onChange={ev => setEntry('experience', i, { present: ev.target.checked })} />{t.present}</label>
      <Field label={t.bullets} hint={t.bulletsHint}><textarea className={input} rows={3} value={e.bullets} onChange={ev => setEntry('experience', i, { bullets: ev.target.value })} /></Field>
    </div>
  );

  const eduCard = (e: CvEducation, i: number) => (
    <div key={e.id} data-testid="education-entry" className="space-y-2 border-2 border-dashed border-border p-2">
      <EntryTools t={t} i={i} n={cv.education.length} onMove={d => updateList('education', l => moveItem(l, i, d))} onRemove={() => updateList('education', l => l.filter((_, j) => j !== i))} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label={t.school}><input className={input} value={e.school} onChange={ev => setEntry('education', i, { school: ev.target.value })} /></Field>
        <Field label={t.degree}><input className={input} value={e.degree} onChange={ev => setEntry('education', i, { degree: ev.target.value })} /></Field>
        <Field label={t.city}><input className={input} value={e.city} onChange={ev => setEntry('education', i, { city: ev.target.value })} /></Field>
        <Field label={t.gpa}><input className={input} value={e.gpa} onChange={ev => setEntry('education', i, { gpa: ev.target.value })} /></Field>
        <Field label={t.start}><input className={input} type="month" value={e.start} onChange={ev => setEntry('education', i, { start: ev.target.value })} /></Field>
        <Field label={t.end}><input className={input} type="month" value={e.end} onChange={ev => setEntry('education', i, { end: ev.target.value })} /></Field>
      </div>
      <Field label={t.notes}><textarea className={input} rows={2} value={e.notes} onChange={ev => setEntry('education', i, { notes: ev.target.value })} /></Field>
    </div>
  );

  const certCard = (c: CvCertification, i: number) => (
    <div key={c.id} data-testid="cert-entry" className="space-y-2 border-2 border-dashed border-border p-2">
      <EntryTools t={t} i={i} n={cv.certifications.length} onMove={d => updateList('certifications', l => moveItem(l, i, d))} onRemove={() => updateList('certifications', l => l.filter((_, j) => j !== i))} />
      <div className="grid gap-2 sm:grid-cols-3">
        <Field label={t.certName}><input className={input} value={c.name} onChange={ev => setEntry('certifications', i, { name: ev.target.value })} /></Field>
        <Field label={t.issuer}><input className={input} value={c.issuer} onChange={ev => setEntry('certifications', i, { issuer: ev.target.value })} /></Field>
        <Field label={t.year}><input className={input} inputMode="numeric" value={c.year} onChange={ev => setEntry('certifications', i, { year: ev.target.value })} /></Field>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="flex flex-wrap gap-2">
        <Button data-testid="cv-example" variant="secondary" onClick={() => { setCv(sampleCv(lang === 'id' ? 'id' : 'en')); setMsg(null); }}><Sparkles className="h-4 w-4" />{t.example}</Button>
        <LoadFileButton accept=".json,application/json" label={t.importJson} onLoad={importJson} />
        <Button variant="secondary" onClick={downloadJson} disabled={busy}><FileJson className="h-4 w-4" />{t.exportJson}</Button>
        <Button variant="ghost" onClick={() => { if (window.confirm(t.confirmClear)) setCv({ ...emptyCv(), headingLang: cv.headingLang }); }}><Trash2 className="h-4 w-4" />{t.clear}</Button>
      </div>
      {msg && <Alert variant={msg.kind === 'error' ? 'error' : 'success'}>{msg.text}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card title={t.layout}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.template}>
                <select className={input} value={cv.template} onChange={e => set({ template: e.target.value === 'modern' ? 'modern' : 'classic' })}>
                  <option value="classic">{t.classic}</option><option value="modern">{t.modern}</option>
                </select>
              </Field>
              <Field label={t.headingLang}>
                <select className={input} value={cv.headingLang} onChange={e => set({ headingLang: e.target.value === 'id' ? 'id' : 'en' })}>
                  <option value="en">English</option><option value="id">Bahasa Indonesia</option>
                </select>
              </Field>
            </div>
            {modern && (
              <div className="space-y-1 text-xs">
                <span className="font-semibold">{t.accent}</span>
                <div className="flex gap-2">
                  {ACCENTS.map(c => (
                    <button key={c} type="button" aria-label={c} aria-pressed={cv.accent === c} onClick={() => set({ accent: c })}
                      className={`h-8 w-8 border-2 ${cv.accent === c ? 'border-border outline outline-2 outline-offset-2 outline-accent' : 'border-border'}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card title={t.personal}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.name}><input className={input} value={cv.personal.name} onChange={e => setPersonal('name', e.target.value)} autoComplete="name" /></Field>
              <Field label={t.title}><input className={input} value={cv.personal.title} onChange={e => setPersonal('title', e.target.value)} /></Field>
              <Field label={t.phone}><input className={input} type="tel" value={cv.personal.phone} onChange={e => setPersonal('phone', e.target.value)} autoComplete="tel" /></Field>
              <Field label={t.email}><input className={input} type="email" value={cv.personal.email} onChange={e => setPersonal('email', e.target.value)} autoComplete="email" /></Field>
              <Field label={t.city}><input className={input} value={cv.personal.city} onChange={e => setPersonal('city', e.target.value)} /></Field>
              <Field label={t.links} hint={t.linksHint}><input className={input} value={cv.personal.links} onChange={e => setPersonal('links', e.target.value)} /></Field>
            </div>
            <div className="space-y-2 border-t-2 border-border pt-2">
              <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={cv.showPhoto} onChange={e => set({ showPhoto: e.target.checked })} />{t.showPhoto}</label>
              <p className="text-xs text-muted-foreground">{t.photoHint}</p>
              {cv.showPhoto && (
                <div className="flex flex-wrap items-center gap-2">
                  {cv.photo && <img src={cv.photo} alt={t.photo} className="h-20 w-[60px] border-2 border-border object-cover" />}
                  <Button variant="secondary" onClick={() => photoRef.current?.click()}><ImagePlus className="h-4 w-4" />{t.pickPhoto}</Button>
                  {cv.photo && <Button variant="ghost" onClick={() => set({ photo: '' })}>{t.removePhoto}</Button>}
                  <input ref={photoRef} type="file" accept="image/*" className="hidden" data-testid="photo-input" onChange={e => { void pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
                </div>
              )}
            </div>
          </Card>

          <Card title={t.summary}>
            <Field label={t.summary} hint={t.summaryHint}><textarea className={input} rows={4} value={cv.summary} onChange={e => set({ summary: e.target.value })} /></Field>
          </Card>

          <Card title={t.experience}>
            {cv.experience.map(expCard)}
            <Button variant="secondary" onClick={() => updateList('experience', l => [...l, emptyExperience()])}><Plus className="h-4 w-4" />{t.addExperience}</Button>
          </Card>

          <Card title={t.education}>
            {cv.education.map(eduCard)}
            <Button variant="secondary" onClick={() => updateList('education', l => [...l, emptyEducation()])}><Plus className="h-4 w-4" />{t.addEducation}</Button>
          </Card>

          <Card title={`${t.skills} & ${t.languages}`}>
            <Field label={t.skills} hint={t.skillsHint}><textarea className={input} rows={2} value={cv.skills} onChange={e => set({ skills: e.target.value })} /></Field>
            <Field label={t.languages} hint={t.skillsHint}><input className={input} value={cv.languages} onChange={e => set({ languages: e.target.value })} /></Field>
          </Card>

          <Card title={t.certifications}>
            {cv.certifications.map(certCard)}
            <Button variant="secondary" onClick={() => updateList('certifications', l => [...l, emptyCertification()])}><Plus className="h-4 w-4" />{t.addCert}</Button>
          </Card>
        </div>

        <div className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="flex flex-wrap gap-2">
            <Button onClick={downloadPdf} disabled={busy || !hasContent}><Download className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={downloadDocx} disabled={busy || !hasContent}><FileText className="h-4 w-4" />{t.docx}</Button>
          </div>
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.preview}</h2>
          <article data-testid="cv-preview" className="border-2 border-border bg-white p-5 text-[13px] leading-snug text-black shadow-brutal [overflow-wrap:anywhere]" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
            {!hasContent ? <p className="text-gray-500">{t.empty}</p> : (
              <>
                <header className={`flex gap-3 ${!modern && !(cv.showPhoto && cv.photo) ? 'text-center' : ''} ${modern ? '' : 'border-b-2 border-black pb-2'}`}>
                  <div className="min-w-0 flex-1">
                    <div className="text-2xl font-bold" style={{ color: accent }}>{cv.personal.name}</div>
                    {cv.personal.title && <div className="text-base" style={{ color: modern ? accent : '#555' }}>{cv.personal.title}</div>}
                    {contactLine(cv) && <div className="text-xs text-gray-600">{contactLine(cv)}</div>}
                  </div>
                  {cv.showPhoto && cv.photo && <img src={cv.photo} alt="" className="h-[104px] w-[78px] shrink-0 object-cover" />}
                </header>
                {sections.map(s => (
                  <section key={s.key} className="mt-3">
                    <h3 className="mb-1 border-b text-sm font-bold uppercase" style={{ color: accent, borderColor: modern ? accent : '#999', borderBottomWidth: modern ? 2 : 1 }}>{s.heading}</h3>
                    {s.text && <p className="whitespace-pre-line">{s.text}</p>}
                    {s.entries?.map((e, i) => (
                      <div key={i} className="mb-2">
                        <div className="flex justify-between gap-2"><strong>{e.title}</strong><span className="shrink-0 text-gray-600">{e.right}</span></div>
                        {e.subtitle && <div className="italic text-gray-600">{e.subtitle}</div>}
                        {e.bullets.length > 0 && <ul className="ml-5 list-disc">{e.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>}
                      </div>
                    ))}
                  </section>
                ))}
              </>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}
