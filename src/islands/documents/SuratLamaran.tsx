import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Download, FileText, RotateCcw, Sparkles, Trash2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { downloadService } from '@/services/download';
import {
  emptyLetter, sampleLetter, normalizeLetter, buildLetter, letterText, letterPdf, letterDocx, letterFileName,
  prefillFromCv, dataBlock, ATTACHMENTS, attachmentLabels, letterLang, LETTER_DRAFT_KEY,
  type LetterData, type LetterTemplate, type AttachmentKey,
} from '@/tools/documents/surat-lamaran.lib';
import { CV_DRAFT_KEY, normalizeCv, type CvData } from '@/tools/documents/cv.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Write a job application letter in minutes: fill in the form, tweak the text, then download it as PDF or Word or copy it. Your draft is saved on this device only.',
    template: 'Letter type', templates: { 'id-formal': 'Indonesian, formal', 'id-fresh': 'Indonesian, fresh graduate', en: 'English cover letter' } as Record<LetterTemplate, string>,
    example: 'Load example', fromCv: 'Fill in from my CV', fromCvDone: 'Name and contact details copied from your CV draft.', clear: 'Clear', confirmClear: 'Clear the whole letter?',
    applicant: 'Your details', name: 'Full name', birth: 'Place, date of birth', address: 'Address', phone: 'Phone', email: 'Email', education: 'Highest education',
    letter: 'Letter', city: 'City (where you write from)', date: 'Date',
    recipient: 'Recipient', rTitle: 'Addressed to', rTitlePh: 'HRD Manager', company: 'Company', rAddress: 'Company address',
    job: 'The job', position: 'Position', source: 'Where you saw the vacancy', sourcePh: 'JobStreet, LinkedIn, the company website…',
    strengths: 'Your experience and strengths', strengthsHint: 'Two or three sentences. Leave empty for a standard sentence.',
    attachments: 'Attachments', body: 'Letter text (editable)', bodyHint: 'Change anything you like. While you’ve edited the text, the form no longer rewrites it.',
    edited: 'You edited the text, so the form no longer rewrites it.', reset: 'Rewrite from the form',
    pdf: 'Download PDF', docx: 'Download Word (DOCX)', copy: 'Copy text', preview: 'Preview',
  },
  id: {
    intro: 'Tulis surat lamaran kerja dalam hitungan menit: isi formulir, sesuaikan isinya, lalu unduh sebagai PDF atau Word, atau salin teksnya. Draf Anda hanya disimpan di perangkat ini.',
    template: 'Jenis surat', templates: { 'id-formal': 'Bahasa Indonesia, formal', 'id-fresh': 'Bahasa Indonesia, fresh graduate', en: 'Cover letter bahasa Inggris' } as Record<LetterTemplate, string>,
    example: 'Muat contoh', fromCv: 'Isi dari CV saya', fromCvDone: 'Nama dan kontak disalin dari draf CV Anda.', clear: 'Kosongkan', confirmClear: 'Kosongkan seluruh surat?',
    applicant: 'Data diri', name: 'Nama lengkap', birth: 'Tempat, tanggal lahir', address: 'Alamat', phone: 'Nomor HP', email: 'Email', education: 'Pendidikan terakhir',
    letter: 'Surat', city: 'Kota (tempat surat ditulis)', date: 'Tanggal',
    recipient: 'Penerima', rTitle: 'Ditujukan kepada', rTitlePh: 'HRD Manager', company: 'Perusahaan', rAddress: 'Alamat perusahaan',
    job: 'Lowongan', position: 'Posisi yang dilamar', source: 'Sumber info lowongan', sourcePh: 'JobStreet, LinkedIn, situs perusahaan…',
    strengths: 'Pengalaman dan keunggulan Anda', strengthsHint: 'Dua atau tiga kalimat. Kosongkan untuk kalimat standar.',
    attachments: 'Lampiran', body: 'Isi surat (bisa diedit)', bodyHint: 'Ubah sesuka Anda. Selama isi surat sudah diedit, formulir tidak lagi menulis ulang isinya.',
    edited: 'Anda sudah mengedit isi surat, jadi formulir tidak lagi menulis ulang isinya.', reset: 'Tulis ulang dari formulir',
    pdf: 'Unduh PDF', docx: 'Unduh Word (DOCX)', copy: 'Salin teks', preview: 'Pratinjau',
  },
};
type T = typeof TR.en;

const input = 'w-full border-2 border-border bg-muted p-2 text-sm';

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1 text-xs">
      <label className="block space-y-1"><span className="font-semibold">{label}</span>{children}</label>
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

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function readCvDraft(): CvData | null {
  try {
    const raw = localStorage.getItem(CV_DRAFT_KEY);
    if (!raw) return null;
    const cv = normalizeCv(JSON.parse(raw));
    return cv.personal.name || cv.personal.email || cv.personal.phone ? cv : null;
  } catch { return null; }
}

export default function SuratLamaran({ lang = 'en' }: { lang?: Lang }) {
  const t: T = lang === 'id' ? TR.id : TR.en;
  const [data, setData] = useState<LetterData>(() => ({ ...emptyLetter(), template: lang === 'id' ? 'id-formal' : 'en' }));
  const [loaded, setLoaded] = useState(false);
  const [cvDraft, setCvDraft] = useState<CvData | null>(null);
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let d: LetterData | null = null;
    try { const raw = localStorage.getItem(LETTER_DRAFT_KEY); if (raw) d = normalizeLetter(JSON.parse(raw)); } catch { /* no draft */ }
    setData(cur => { const next = d ?? cur; return next.date ? next : { ...next, date: today() }; });
    setCvDraft(readCvDraft());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(LETTER_DRAFT_KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
  }, [data, loaded]);

  const set = (patch: Partial<LetterData>) => setData(d => ({ ...d, ...patch }));
  const setA = (k: keyof LetterData['applicant'], v: string) => setData(d => ({ ...d, applicant: { ...d.applicant, [k]: v } }));
  const setR = (k: keyof LetterData['recipient'], v: string) => setData(d => ({ ...d, recipient: { ...d.recipient, [k]: v } }));
  const toggleAttachment = (k: AttachmentKey, on: boolean) =>
    setData(d => ({ ...d, attachments: ATTACHMENTS.filter(a => (a === k ? on : d.attachments.includes(a))) }));

  const doc = useMemo(() => buildLetter(data), [data]);
  const text = useMemo(() => letterText(doc), [doc]);
  const L = letterLang(data.template);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) { setMsg({ kind: 'error', text: (e as Error).message }); } finally { setBusy(false); }
  };
  const downloadPdf = () => run(async () => {
    await downloadService.download(new Blob([await letterPdf(doc) as BlobPart], { type: 'application/pdf' }), letterFileName(data, 'pdf'));
  });
  const downloadDocx = () => run(async () => { await downloadService.download(await letterDocx(doc), letterFileName(data, 'docx')); });
  const fillFromCv = () => {
    const cv = readCvDraft() ?? cvDraft;
    if (!cv) return;
    const p = prefillFromCv(cv);
    setData(d => ({ ...d, applicant: { ...d.applicant, ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)) } }));
    setMsg({ kind: 'success', text: t.fromCvDone });
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-xs">
          <span className="block font-semibold">{t.template}</span>
          <select data-testid="letter-template" className={`${input} w-auto`} value={data.template}
            onChange={e => { const tpl = e.target.value as LetterTemplate; set({ template: tpl, body: null }); }}>
            {(['id-formal', 'id-fresh', 'en'] as LetterTemplate[]).map(k => <option key={k} value={k}>{t.templates[k]}</option>)}
          </select>
        </label>
        <Button data-testid="letter-example" variant="secondary" onClick={() => { setData({ ...sampleLetter(data.template), date: data.date || today() }); setMsg(null); }}><Sparkles className="h-4 w-4" />{t.example}</Button>
        {cvDraft && <Button variant="secondary" onClick={fillFromCv}><UserRound className="h-4 w-4" />{t.fromCv}</Button>}
        <Button variant="ghost" onClick={() => { if (window.confirm(t.confirmClear)) setData({ ...emptyLetter(), template: data.template, date: today() }); }}><Trash2 className="h-4 w-4" />{t.clear}</Button>
      </div>
      {msg && <Alert variant={msg.kind}>{msg.text}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card title={t.applicant}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.name}><input className={input} value={data.applicant.name} onChange={e => setA('name', e.target.value)} autoComplete="name" /></Field>
              {L === 'id' && <Field label={t.birth}><input className={input} value={data.applicant.birth} onChange={e => setA('birth', e.target.value)} placeholder="Bandung, 12 Mei 2002" /></Field>}
              <Field label={t.phone}><input className={input} type="tel" value={data.applicant.phone} onChange={e => setA('phone', e.target.value)} autoComplete="tel" /></Field>
              <Field label={t.email}><input className={input} type="email" value={data.applicant.email} onChange={e => setA('email', e.target.value)} autoComplete="email" /></Field>
              <Field label={t.education}><input className={input} value={data.applicant.education} onChange={e => setA('education', e.target.value)} /></Field>
              <Field label={t.address}><input className={input} value={data.applicant.address} onChange={e => setA('address', e.target.value)} autoComplete="street-address" /></Field>
            </div>
          </Card>

          <Card title={t.letter}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.city}><input className={input} value={data.city} onChange={e => set({ city: e.target.value })} /></Field>
              <Field label={t.date}><input className={input} type="date" value={data.date} onChange={e => set({ date: e.target.value })} /></Field>
            </div>
          </Card>

          <Card title={t.recipient}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.rTitle}><input className={input} value={data.recipient.title} placeholder={L === 'en' ? 'Hiring Manager' : t.rTitlePh} onChange={e => setR('title', e.target.value)} /></Field>
              <Field label={t.company}><input className={input} value={data.recipient.company} onChange={e => setR('company', e.target.value)} /></Field>
            </div>
            <Field label={t.rAddress}><textarea className={input} rows={2} value={data.recipient.address} onChange={e => setR('address', e.target.value)} /></Field>
          </Card>

          <Card title={t.job}>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label={t.position}><input className={input} value={data.position} onChange={e => set({ position: e.target.value })} /></Field>
              <Field label={t.source}><input className={input} value={data.source} placeholder={t.sourcePh} onChange={e => set({ source: e.target.value })} /></Field>
            </div>
            <Field label={t.strengths} hint={t.strengthsHint}><textarea className={input} rows={3} value={data.strengths} onChange={e => set({ strengths: e.target.value })} /></Field>
          </Card>

          <Card title={t.attachments}>
            <div className="grid gap-1 sm:grid-cols-2">
              {ATTACHMENTS.map(k => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={data.attachments.includes(k)} onChange={e => toggleAttachment(k, e.target.checked)} />
                  {attachmentLabels([k], lang === 'id' ? 'id' : 'en')[0]}
                </label>
              ))}
            </div>
          </Card>

          <Card title={t.body}>
            <p className="text-xs text-muted-foreground">{t.bodyHint}</p>
            <textarea aria-label={t.body} data-testid="letter-body" className={`${input} font-serif`} rows={14} value={doc.body}
              onChange={e => set({ body: e.target.value })} />
            {data.body !== null && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">{t.edited}</span>
                <Button variant="secondary" onClick={() => set({ body: null })}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start">
          <div className="flex flex-wrap gap-2">
            <Button onClick={downloadPdf} disabled={busy}><Download className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={downloadDocx} disabled={busy}><FileText className="h-4 w-4" />{t.docx}</Button>
            <CopyButton value={text} label={t.copy} />
          </div>
          <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.preview}</h2>
          <article data-testid="letter-preview" className="space-y-4 border-2 border-border bg-white p-6 font-serif text-[13px] leading-relaxed text-black shadow-brutal [overflow-wrap:anywhere]">
            {doc.senderLines.length > 0 && <div>{doc.senderLines.map((l, i) => <div key={i} className={i === 0 ? 'font-bold' : ''}>{l}</div>)}</div>}
            {doc.placeDate && <div className={doc.lang === 'id' ? 'text-right' : ''}>{doc.placeDate}</div>}
            {doc.meta.length > 0 && (
              <table><tbody>{doc.meta.map(([k, v]) => <tr key={k}><td className="whitespace-nowrap pr-2 align-top">{k}</td><td className="align-top">: {v}</td></tr>)}</tbody></table>
            )}
            <div>{doc.recipientLines.map((l, i) => <div key={i}>{l}</div>)}</div>
            {doc.subject && <div className="font-bold">{doc.subject}</div>}
            {doc.body.split(/\n\s*\n/).map((p, i) => {
              const kv = dataBlock(p);
              return kv
                ? <table key={i} className="ml-4"><tbody>{kv.map(([k, v], j) => <tr key={j}><td className="whitespace-nowrap pr-2 align-top">{k}</td><td className="align-top">: {v}</td></tr>)}</tbody></table>
                : <p key={i} className="whitespace-pre-line">{p.trim()}</p>;
            })}
            <div>
              <div>{doc.closing}</div>
              <div className={`mt-12 ${doc.lang === 'id' ? 'font-bold' : ''}`}>{doc.name || '…'}</div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
