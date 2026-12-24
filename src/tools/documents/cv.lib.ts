/**
 * CV maker logic: the CV data model, JSON import/export, the section layout that
 * the preview, the PDF and the DOCX all share, and the two exporters. Layouts are
 * ATS-safe on purpose: one column, real text, standard section headings, no
 * tables or text boxes.
 */
import { FlowPdf, dataUrlImage, hexToRgb, type RGB } from './doc-pdf.lib';

export type CvLang = 'en' | 'id';
export type CvTemplate = 'classic' | 'modern';

export interface CvExperience { id: string; role: string; company: string; city: string; start: string; end: string; present: boolean; bullets: string }
export interface CvEducation { id: string; school: string; degree: string; city: string; start: string; end: string; gpa: string; notes: string }
export interface CvCertification { id: string; name: string; issuer: string; year: string }
export interface CvData {
  personal: { name: string; title: string; phone: string; email: string; city: string; links: string };
  summary: string;
  experience: CvExperience[];
  education: CvEducation[];
  skills: string;
  languages: string;
  certifications: CvCertification[];
  photo: string;
  showPhoto: boolean;
  template: CvTemplate;
  headingLang: CvLang;
  accent: string;
}

export const HEADINGS: Record<CvLang, { summary: string; experience: string; education: string; skills: string; languages: string; certifications: string; present: string; gpa: string }> = {
  en: { summary: 'Summary', experience: 'Work Experience', education: 'Education', skills: 'Skills', languages: 'Languages', certifications: 'Certifications', present: 'Present', gpa: 'GPA' },
  id: { summary: 'Ringkasan', experience: 'Pengalaman Kerja', education: 'Pendidikan', skills: 'Keahlian', languages: 'Bahasa', certifications: 'Sertifikasi', present: 'Sekarang', gpa: 'IPK' },
};

/** localStorage key of the CV draft; the letter tool reads it to pre-fill contact details. */
export const CV_DRAFT_KEY = 'gwt-cv-maker-draft';

export const ACCENTS = ['#1d4ed8', '#0f766e', '#7c3aed', '#b91c1c', '#334155'];

const MONTHS: Record<CvLang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
};

export const newId = (): string => Math.random().toString(36).slice(2, 10);

export const emptyExperience = (): CvExperience => ({ id: newId(), role: '', company: '', city: '', start: '', end: '', present: false, bullets: '' });
export const emptyEducation = (): CvEducation => ({ id: newId(), school: '', degree: '', city: '', start: '', end: '', gpa: '', notes: '' });
export const emptyCertification = (): CvCertification => ({ id: newId(), name: '', issuer: '', year: '' });

export function emptyCv(): CvData {
  return {
    personal: { name: '', title: '', phone: '', email: '', city: '', links: '' },
    summary: '', experience: [], education: [], skills: '', languages: '', certifications: [],
    photo: '', showPhoto: false, template: 'classic', headingLang: 'en', accent: ACCENTS[0],
  };
}

/** A fictional fresh-graduate CV to show what a finished one looks like. */
export function sampleCv(lang: CvLang): CvData {
  const id = lang === 'id';
  return {
    ...emptyCv(),
    headingLang: lang,
    personal: {
      name: 'Rina Putri Lestari',
      title: id ? 'Lulusan S1 Akuntansi' : 'Accounting Graduate',
      phone: '0812-3456-7890', email: 'rina.lestari@example.com', city: id ? 'Bandung, Jawa Barat' : 'Bandung, Indonesia',
      links: 'linkedin.com/in/rinalestari',
    },
    summary: id
      ? 'Lulusan baru S1 Akuntansi dengan IPK 3,62 dan pengalaman magang di bagian keuangan. Teliti, terbiasa dengan Excel dan software akuntansi, serta siap belajar cepat di lingkungan kerja yang dinamis.'
      : 'Recent accounting graduate (GPA 3.62) with a finance internship behind her. Careful with numbers, fluent in Excel and accounting software, and quick to learn in a fast-moving team.',
    experience: [
      {
        id: 'exp1', role: id ? 'Magang Staf Keuangan' : 'Finance Intern', company: 'PT Sinar Nusantara Abadi', city: 'Bandung',
        start: '2024-07', end: '2024-12', present: false,
        bullets: id
          ? 'Merekap 300+ transaksi harian ke dalam jurnal dan buku besar\nMembantu rekonsiliasi bank bulanan sehingga selisih turun 40%\nMenyiapkan laporan pengeluaran mingguan untuk manajer keuangan'
          : 'Recorded 300+ daily transactions in the journal and general ledger\nHelped with the monthly bank reconciliation, cutting differences by 40%\nPrepared the weekly expense report for the finance manager',
      },
      {
        id: 'exp2', role: id ? 'Bendahara Himpunan Mahasiswa' : 'Treasurer, Accounting Student Association', company: id ? 'Himpunan Mahasiswa Akuntansi' : 'Universitas Nusantara', city: 'Bandung',
        start: '2022-03', end: '2023-03', present: false,
        bullets: id
          ? 'Mengelola anggaran kegiatan Rp45 juta per tahun\nMenyusun laporan pertanggungjawaban keuangan untuk 12 acara'
          : 'Managed a yearly activity budget of IDR 45 million\nWrote the financial reports for 12 events',
      },
    ],
    education: [{
      id: 'edu1', school: 'Universitas Nusantara', degree: id ? 'S1 Akuntansi' : 'Bachelor of Accounting', city: 'Bandung',
      start: '2020-08', end: '2024-08', gpa: id ? '3,62 / 4,00' : '3.62 / 4.00',
      notes: id ? 'Skripsi: Analisis Pengendalian Internal Kas pada UMKM' : 'Thesis: Internal cash controls in small businesses',
    }],
    skills: 'Microsoft Excel (VLOOKUP, Pivot Table), Accurate, Jurnal.id, ' + (id ? 'Pembukuan, Rekonsiliasi bank, Perpajakan dasar (PPh 21)' : 'Bookkeeping, Bank reconciliation, Basic Indonesian tax (PPh 21)'),
    languages: id ? 'Bahasa Indonesia (penutur asli), Bahasa Inggris (menengah, TOEFL ITP 527)' : 'Indonesian (native), English (intermediate, TOEFL ITP 527)',
    certifications: [{ id: 'cert1', name: id ? 'Brevet Pajak A & B' : 'Tax Brevet A & B', issuer: 'IAI', year: '2024' }],
  };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);

/** Take anything JSON-shaped and return a complete, safe CvData. */
export function normalizeCv(input: unknown): CvData {
  const o = obj(input), p = obj(o.personal), base = emptyCv();
  const photo = str(o.photo);
  return {
    personal: { name: str(p.name), title: str(p.title), phone: str(p.phone), email: str(p.email), city: str(p.city), links: str(p.links) },
    summary: str(o.summary),
    experience: arr(o.experience).map(e => ({ id: str(e.id) || newId(), role: str(e.role), company: str(e.company), city: str(e.city), start: str(e.start), end: str(e.end), present: e.present === true, bullets: str(e.bullets) })),
    education: arr(o.education).map(e => ({ id: str(e.id) || newId(), school: str(e.school), degree: str(e.degree), city: str(e.city), start: str(e.start), end: str(e.end), gpa: str(e.gpa), notes: str(e.notes) })),
    skills: str(o.skills),
    languages: str(o.languages),
    certifications: arr(o.certifications).map(c => ({ id: str(c.id) || newId(), name: str(c.name), issuer: str(c.issuer), year: str(c.year) })),
    photo: /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/i.test(photo) ? photo : '',
    showPhoto: o.showPhoto === true,
    template: o.template === 'modern' ? 'modern' : 'classic',
    headingLang: o.headingLang === 'id' ? 'id' : 'en',
    accent: /^#[0-9a-f]{6}$/i.test(str(o.accent)) ? str(o.accent) : base.accent,
  };
}

export function cvToJson(cv: CvData): string {
  return JSON.stringify({ format: 'goodwebtools-cv', version: 1, ...cv }, null, 2);
}

export function parseCvJson(text: string): CvData {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Not a CV file');
  return normalizeCv(data);
}

export function moveItem<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

export function splitList(text: string): string[] {
  return text.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
}

const lines = (text: string): string[] => text.split('\n').map(s => s.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);

/** "2024-08" → "Aug 2024" / "Agu 2024"; a bare year stays as it is. */
export function formatMonth(v: string, lang: CvLang): string {
  const m = /^(\d{4})-(\d{2})$/.exec(v.trim());
  if (!m) return v.trim();
  return `${MONTHS[lang][Number(m[2]) - 1] ?? ''} ${m[1]}`.trim();
}

export function formatRange(start: string, end: string, present: boolean, lang: CvLang): string {
  const a = formatMonth(start, lang);
  const b = present ? HEADINGS[lang].present : formatMonth(end, lang);
  return a && b ? `${a} – ${b}` : a || b;
}

export interface CvEntry { title: string; subtitle: string; right: string; bullets: string[] }
export interface CvSection { key: 'summary' | 'experience' | 'education' | 'skills' | 'languages' | 'certifications'; heading: string; text?: string; entries?: CvEntry[] }

const join = (...parts: string[]) => parts.map(s => s.trim()).filter(Boolean).join(' · ');

export function contactLine(cv: CvData): string {
  const p = cv.personal;
  return join(p.phone, p.email, p.city, ...splitList(p.links));
}

/** The CV as ordered sections: the one layout the preview, PDF and DOCX all draw. */
export function cvSections(cv: CvData): CvSection[] {
  const h = HEADINGS[cv.headingLang], L = cv.headingLang;
  const out: CvSection[] = [];
  if (cv.summary.trim()) out.push({ key: 'summary', heading: h.summary, text: cv.summary.trim() });
  const exp = cv.experience.filter(e => e.role || e.company).map(e => ({
    title: e.role.trim(), subtitle: join(e.company, e.city), right: formatRange(e.start, e.end, e.present, L), bullets: lines(e.bullets),
  }));
  if (exp.length) out.push({ key: 'experience', heading: h.experience, entries: exp });
  const edu = cv.education.filter(e => e.school || e.degree).map(e => ({
    title: e.degree.trim() || e.school.trim(), subtitle: e.degree.trim() ? join(e.school, e.city) : e.city.trim(),
    right: formatRange(e.start, e.end, false, L),
    bullets: [...(e.gpa.trim() ? [`${h.gpa}: ${e.gpa.trim()}`] : []), ...lines(e.notes)],
  }));
  if (edu.length) out.push({ key: 'education', heading: h.education, entries: edu });
  if (splitList(cv.skills).length) out.push({ key: 'skills', heading: h.skills, text: splitList(cv.skills).join(', ') });
  if (splitList(cv.languages).length) out.push({ key: 'languages', heading: h.languages, text: splitList(cv.languages).join(', ') });
  const certs = cv.certifications.filter(c => c.name).map(c => ({ title: c.name.trim(), subtitle: c.issuer.trim(), right: c.year.trim(), bullets: [] }));
  if (certs.length) out.push({ key: 'certifications', heading: h.certifications, entries: certs });
  return out;
}

export function cvFileName(cv: CvData, ext: 'pdf' | 'docx' | 'json'): string {
  const slug = cv.personal.name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `CV${slug ? `-${slug}` : ''}.${ext}`;
}

const GREY: RGB = [0.33, 0.33, 0.33];

export async function cvPdf(cv: CvData): Promise<Uint8Array> {
  const f = await FlowPdf.create({ margin: 48, title: cv.personal.name ? `CV ${cv.personal.name}` : 'CV' });
  const modern = cv.template === 'modern';
  const accent = modern ? hexToRgb(cv.accent) : [0, 0, 0] as RGB;
  const img = cv.showPhoto && cv.photo ? dataUrlImage(cv.photo) : null;
  const photoW = 78, photoH = 104;
  if (img) {
    await f.image(img.bytes, img.kind, photoW, photoH, f.margin + f.width - photoW, f.y);
  }
  // Keep the header text clear of the photo, then continue below it.
  const top = f.y;
  if (img) f.rightInset = photoW + 14;
  const align = modern || img ? 'left' : 'center';
  f.text(cv.personal.name || ' ', { size: 22, font: 'bold', color: accent, align, after: 2 });
  if (cv.personal.title) f.text(cv.personal.title, { size: 12, color: modern ? accent : GREY, align, after: 2 });
  const contact = contactLine(cv);
  if (contact) f.text(contact, { size: 9.5, color: GREY, align });
  f.rightInset = 0;
  if (img && f.y > top - photoH) f.y = top - photoH;
  f.space(6);
  if (!modern) f.rule([0, 0, 0], 1, 2);

  for (const s of cvSections(cv)) {
    f.ensure(48);
    f.space(8);
    f.text(s.heading.toUpperCase(), { size: 11, font: 'bold', color: accent, after: 1 });
    f.rule(modern ? accent : [0.55, 0.55, 0.55], modern ? 1.25 : 0.6, 5);
    if (s.text) f.text(s.text, { size: 10 });
    for (const e of s.entries ?? []) {
      f.ensure(30);
      f.row(e.title, e.right, { size: 10.5, font: 'bold', rightColor: GREY });
      if (e.subtitle) f.text(e.subtitle, { size: 10, font: 'italic', color: GREY });
      for (const b of e.bullets) f.bullet(b, { size: 10 });
      f.space(5);
    }
  }
  return f.save();
}

export async function cvDocx(cv: CvData): Promise<Blob> {
  const d = await import('docx');
  const modern = cv.template === 'modern';
  const accent = modern ? cv.accent.replace('#', '') : '000000';
  const grey = '555555';
  const FONT = 'Arial';
  const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) =>
    new d.TextRun({ text, font: FONT, bold: o.bold, italics: o.italics, size: (o.size ?? 10) * 2, color: o.color });
  const RIGHT = 9638; // content width of A4 with 1.5 cm margins, in twips
  const children: InstanceType<typeof d.Paragraph>[] = [];
  const img = cv.showPhoto && cv.photo ? dataUrlImage(cv.photo) : null;
  const align = modern || img ? d.AlignmentType.LEFT : d.AlignmentType.CENTER;
  if (img) {
    children.push(new d.Paragraph({ alignment: d.AlignmentType.RIGHT, children: [new d.ImageRun({ type: img.kind, data: img.bytes, transformation: { width: 96, height: 128 } })] }));
  }
  children.push(new d.Paragraph({ alignment: align, children: [run(cv.personal.name, { bold: true, size: 22, color: accent })] }));
  if (cv.personal.title) children.push(new d.Paragraph({ alignment: align, children: [run(cv.personal.title, { size: 12, color: modern ? accent : grey })] }));
  const contact = contactLine(cv);
  if (contact) children.push(new d.Paragraph({ alignment: align, spacing: { after: 120 }, children: [run(contact, { size: 9.5, color: grey })] }));

  for (const s of cvSections(cv)) {
    children.push(new d.Paragraph({
      heading: d.HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 },
      border: { bottom: { style: d.BorderStyle.SINGLE, size: modern ? 10 : 6, color: modern ? accent : '888888', space: 1 } },
      children: [run(s.heading.toUpperCase(), { bold: true, size: 11, color: accent })],
    }));
    if (s.text) children.push(new d.Paragraph({ spacing: { after: 60 }, children: [run(s.text)] }));
    for (const e of s.entries ?? []) {
      children.push(new d.Paragraph({
        tabStops: [{ type: d.TabStopType.RIGHT, position: RIGHT }], spacing: { before: 80 },
        children: [run(e.title, { bold: true, size: 10.5 }), ...(e.right ? [run(`\t${e.right}`, { color: grey })] : [])],
      }));
      if (e.subtitle) children.push(new d.Paragraph({ children: [run(e.subtitle, { italics: true, color: grey })] }));
      for (const b of e.bullets) children.push(new d.Paragraph({ bullet: { level: 0 }, children: [run(b)] }));
    }
  }

  const doc = new d.Document({
    creator: 'GoodWebTools', title: cv.personal.name ? `CV ${cv.personal.name}` : 'CV',
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 850, bottom: 850, left: 1134, right: 1134 } } }, children }],
  });
  return d.Packer.toBlob(doc);
}
