/**
 * Job application letter (surat lamaran kerja) logic: the letter data, the three
 * templates (Indonesian formal, Indonesian fresh graduate, English cover letter),
 * the editable body text, and the PDF / DOCX / plain-text exports.
 */
import { FlowPdf } from './doc-pdf.lib';
import type { CvData } from './cv.lib';

export type LetterTemplate = 'id-formal' | 'id-fresh' | 'en';
export const LETTER_TEMPLATES: LetterTemplate[] = ['id-formal', 'id-fresh', 'en'];
export const LETTER_DRAFT_KEY = 'gwt-surat-lamaran-draft';

export const ATTACHMENTS = ['cv', 'ijazah', 'transkrip', 'ktp', 'foto', 'skck', 'sehat', 'sertifikat'] as const;
export type AttachmentKey = typeof ATTACHMENTS[number];

const ATTACHMENT_LABELS: Record<AttachmentKey, { en: string; id: string }> = {
  cv: { en: 'Curriculum vitae (CV)', id: 'Daftar Riwayat Hidup (CV)' },
  ijazah: { en: 'Copy of diploma', id: 'Fotokopi ijazah terakhir' },
  transkrip: { en: 'Copy of academic transcript', id: 'Fotokopi transkrip nilai' },
  ktp: { en: 'Copy of ID card (KTP)', id: 'Fotokopi KTP' },
  foto: { en: 'Recent photograph', id: 'Pas foto terbaru' },
  skck: { en: 'Police clearance certificate (SKCK)', id: 'SKCK' },
  sehat: { en: 'Health certificate', id: 'Surat keterangan sehat' },
  sertifikat: { en: 'Copies of supporting certificates', id: 'Fotokopi sertifikat pendukung' },
};

export interface LetterData {
  template: LetterTemplate;
  applicant: { name: string; birth: string; address: string; phone: string; email: string; education: string };
  city: string;
  /** yyyy-mm-dd */
  date: string;
  recipient: { title: string; company: string; address: string };
  position: string;
  /** Where the vacancy was seen. */
  source: string;
  /** Short experience / strengths paragraph. */
  strengths: string;
  attachments: AttachmentKey[];
  /** The body text after the user edited it; null = generated from the fields. */
  body: string | null;
}

export const letterLang = (t: LetterTemplate): 'en' | 'id' => (t === 'en' ? 'en' : 'id');

export function emptyLetter(): LetterData {
  return {
    template: 'id-formal',
    applicant: { name: '', birth: '', address: '', phone: '', email: '', education: '' },
    city: '', date: '', recipient: { title: '', company: '', address: '' },
    position: '', source: '', strengths: '', attachments: ['cv', 'ijazah', 'transkrip', 'ktp', 'foto'], body: null,
  };
}

export function sampleLetter(template: LetterTemplate): LetterData {
  const en = template === 'en';
  const fresh = template !== 'id-formal';
  return {
    template,
    applicant: {
      name: 'Rina Putri Lestari', birth: 'Bandung, 12 Mei 2002', address: 'Jl. Merdeka No. 10, Bandung 40111',
      phone: '0812-3456-7890', email: 'rina.lestari@example.com',
      education: en ? 'Bachelor of Accounting, Universitas Nusantara (GPA 3.62)' : 'S1 Akuntansi, Universitas Nusantara (IPK 3,62)',
    },
    city: 'Bandung', date: '2026-12-24',
    recipient: { title: en ? 'Hiring Manager' : 'HRD Manager', company: 'PT Sinar Nusantara Abadi', address: 'Jl. Asia Afrika No. 25, Bandung' },
    position: en ? 'Junior Accountant' : 'Staf Akuntansi',
    source: en ? 'the company’s LinkedIn page' : 'situs lowongan JobStreet',
    strengths: en
      ? 'During a six-month finance internship I recorded more than 300 transactions a day and helped with the monthly bank reconciliation. I am careful with numbers, comfortable with Excel and accounting software, and I learn quickly.'
      : fresh
        ? 'Selama kuliah saya aktif sebagai bendahara himpunan mahasiswa dan menjalani magang enam bulan di bagian keuangan. Saya teliti, menguasai Microsoft Excel dan software akuntansi, serta mampu bekerja dalam tim.'
        : 'Saya memiliki pengalaman dua tahun sebagai staf keuangan dan terbiasa menyusun laporan keuangan bulanan, rekonsiliasi bank, serta perpajakan dasar. Saya teliti, jujur, dan mampu bekerja di bawah tekanan.',
    attachments: ['cv', 'ijazah', 'transkrip', 'ktp', 'foto'],
    body: null,
  };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {});

export function normalizeLetter(input: unknown): LetterData {
  const o = obj(input), a = obj(o.applicant), r = obj(o.recipient);
  return {
    template: LETTER_TEMPLATES.includes(o.template as LetterTemplate) ? o.template as LetterTemplate : 'id-formal',
    applicant: { name: str(a.name), birth: str(a.birth), address: str(a.address), phone: str(a.phone), email: str(a.email), education: str(a.education) },
    city: str(o.city), date: /^\d{4}-\d{2}-\d{2}$/.test(str(o.date)) ? str(o.date) : '',
    recipient: { title: str(r.title), company: str(r.company), address: str(r.address) },
    position: str(o.position), source: str(o.source), strengths: str(o.strengths),
    attachments: Array.isArray(o.attachments) ? o.attachments.filter((k): k is AttachmentKey => ATTACHMENTS.includes(k as AttachmentKey)) : emptyLetter().attachments,
    body: typeof o.body === 'string' ? o.body : null,
  };
}

/** The applicant fields that a CV maker draft can fill in. */
export function prefillFromCv(cv: CvData): Partial<LetterData['applicant']> {
  const edu = cv.education.find(e => e.degree || e.school);
  return {
    name: cv.personal.name, phone: cv.personal.phone, email: cv.personal.email,
    ...(cv.personal.city ? { address: cv.personal.city } : {}),
    ...(edu ? { education: [edu.degree, edu.school].filter(Boolean).join(', ') } : {}),
  };
}

export function attachmentLabels(keys: AttachmentKey[], lang: 'en' | 'id'): string[] {
  return keys.map(k => ATTACHMENT_LABELS[k][lang]);
}

const MONTHS = {
  id: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

export function formatLetterDate(iso: string, lang: 'en' | 'id'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[3])} ${MONTHS[lang][Number(m[2]) - 1]} ${m[1]}` : '';
}

const or = (v: string, fallback: string) => v.trim() || fallback;
const numbered = (items: string[]) => items.map((s, i) => `${i + 1}. ${s}`).join('\n');

/** The generated body text, from the salutation to the closing sentence. */
export function generateBody(d: LetterData): string {
  const a = d.applicant;
  const company = or(d.recipient.company, d.template === 'en' ? 'your company' : 'perusahaan Bapak/Ibu');
  const position = or(d.position, d.template === 'en' ? 'the advertised position' : '…');
  if (d.template === 'en') {
    const att = attachmentLabels(d.attachments, 'en');
    return [
      `Dear ${or(d.recipient.title, 'Hiring Manager')},`,
      `I am writing to apply for the ${position} position at ${company}${d.source.trim() ? `, which I saw advertised on ${d.source.trim()}` : ''}.${a.education.trim() ? ` I hold a ${a.education.trim()}.` : ''}`,
      or(d.strengths, 'I am a hard-working, reliable person who learns quickly and works well in a team.'),
      `I would welcome the opportunity to bring these skills to ${company} and to contribute to your team.`,
      ...(att.length ? [`Enclosed are my ${att.map(s => s.charAt(0).toLowerCase() + s.slice(1)).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`] : []),
      'Thank you for considering my application. I look forward to the chance to discuss it with you in an interview.',
    ].join('\n\n');
  }

  const data = [
    ['Nama', a.name], ['Tempat, tanggal lahir', a.birth], ['Pendidikan terakhir', a.education], ['Alamat', a.address], ['No. HP', a.phone], ['Email', a.email],
  ].filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${v.trim()}`).join('\n');
  const att = attachmentLabels(d.attachments, 'id');
  const where = d.source.trim() ? ` yang saya peroleh dari ${d.source.trim()}` : '';

  const intro = d.template === 'id-fresh'
    ? `Berdasarkan informasi lowongan pekerjaan${where}, saya bermaksud mengajukan lamaran untuk posisi ${position} di ${company}. Saya adalah lulusan baru yang bersemangat untuk memulai karier dan siap belajar serta berkembang bersama perusahaan. Berikut data diri saya:`
    : `Berdasarkan informasi lowongan pekerjaan${where}, saya bermaksud melamar pekerjaan di ${company} sebagai ${position}. Adapun data diri saya sebagai berikut:`;
  const strengths = d.template === 'id-fresh'
    ? or(d.strengths, 'Meskipun belum memiliki banyak pengalaman kerja, saya cepat belajar, disiplin, dan mampu bekerja sama dalam tim.')
    : or(d.strengths, 'Saya adalah pribadi yang jujur, disiplin, bertanggung jawab, dan mampu bekerja sama dalam tim maupun secara mandiri.');

  return [
    'Dengan hormat,',
    intro,
    data,
    strengths,
    ...(att.length ? [`Sebagai bahan pertimbangan, bersama surat ini saya lampirkan:\n${numbered(att)}`] : []),
    d.template === 'id-fresh'
      ? 'Besar harapan saya untuk diberi kesempatan mengikuti tahap seleksi berikutnya. Atas perhatian dan kesempatan yang Bapak/Ibu berikan, saya ucapkan terima kasih.'
      : 'Besar harapan saya untuk dapat diberi kesempatan wawancara agar dapat menjelaskan lebih jauh mengenai diri saya. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
  ].filter(Boolean).join('\n\n');
}

export interface LetterDoc {
  lang: 'en' | 'id';
  /** Sender block at the top (English letters). */
  senderLines: string[];
  placeDate: string;
  /** Label/value pairs under the date (Lampiran, Perihal). */
  meta: [string, string][];
  recipientLines: string[];
  subject: string;
  body: string;
  closing: string;
  name: string;
}

export function buildLetter(d: LetterData): LetterDoc {
  const lang = letterLang(d.template);
  const date = formatLetterDate(d.date, lang);
  const placeDate = [d.city.trim(), date].filter(Boolean).join(', ');
  const body = d.body ?? generateBody(d);
  const a = d.applicant;
  if (lang === 'en') {
    return {
      lang, placeDate, body, meta: [], closing: 'Yours sincerely,', name: a.name.trim(),
      senderLines: [a.name, a.address, [a.phone, a.email].filter(s => s.trim()).join(' · ')].map(s => s.trim()).filter(Boolean),
      recipientLines: [d.recipient.title, d.recipient.company, ...d.recipient.address.split('\n')].map(s => s.trim()).filter(Boolean),
      subject: d.position.trim() ? `Re: Application for ${d.position.trim()}` : '',
    };
  }
  return {
    lang, placeDate, body, senderLines: [], subject: '', closing: 'Hormat saya,', name: a.name.trim(),
    meta: [
      ['Lampiran', d.attachments.length ? `${d.attachments.length} berkas` : '-'],
      ['Perihal', `Lamaran Pekerjaan${d.position.trim() ? ` sebagai ${d.position.trim()}` : ''}`],
    ],
    recipientLines: ['Kepada Yth.', ...[d.recipient.title, d.recipient.company, ...d.recipient.address.split('\n')].map(s => s.trim()).filter(Boolean), 'di Tempat'],
  };
}

export function letterText(doc: LetterDoc): string {
  const pad = Math.max(0, ...doc.meta.map(([k]) => k.length));
  const blocks = [
    doc.senderLines.join('\n'),
    doc.placeDate,
    doc.meta.map(([k, v]) => `${k.padEnd(pad)} : ${v}`).join('\n'),
    doc.recipientLines.join('\n'),
    doc.subject,
    doc.body,
    `${doc.closing}\n\n\n${doc.name}`,
  ];
  return blocks.filter(b => b.trim()).join('\n\n') + '\n';
}

export function letterFileName(d: LetterData, ext: 'pdf' | 'docx' | 'txt'): string {
  const base = d.template === 'en' ? 'Cover-Letter' : 'Surat-Lamaran';
  const slug = [d.position, d.recipient.company].join(' ').trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  return `${base}${slug ? `-${slug}` : ''}.${ext}`;
}

const SIZE = 11;

/** "Nama: Rina\nAlamat: …" → label/value pairs when every line has that shape (the personal data block). */
export function dataBlock(para: string): [string, string][] | null {
  const lines = para.trim().split('\n');
  if (lines.length < 2) return null;
  const pairs = lines.map(l => /^([^:\n]{1,28}):\s*(.*)$/.exec(l.trim()));
  return pairs.every(Boolean) ? pairs.map(m => [m![1].trim(), m![2].trim()]) : null;
}

export async function letterPdf(doc: LetterDoc): Promise<Uint8Array> {
  const f = await FlowPdf.create({ margin: 64, title: doc.subject || doc.meta[1]?.[1] || 'Letter' });
  const gap = SIZE * 0.9;
  if (doc.senderLines.length) {
    doc.senderLines.forEach((l, i) => f.text(l, { size: i === 0 ? 13 : SIZE, font: i === 0 ? 'bold' : 'regular' }));
    f.space(gap);
  }
  if (doc.placeDate) { f.row(doc.lang === 'id' ? '' : doc.placeDate, doc.lang === 'id' ? doc.placeDate : '', { size: SIZE }); f.space(gap); }
  if (doc.meta.length) {
    const labelW = Math.max(...doc.meta.map(([k]) => f.measure(k, SIZE))) + 6;
    for (const [k, v] of doc.meta) {
      f.ensure(SIZE * 1.4);
      const y = f.y;
      f.text(k, { size: SIZE });
      const afterLabel = f.y;
      f.y = y;
      f.text(`: ${v}`, { size: SIZE, indent: labelW });
      f.y = Math.min(f.y, afterLabel);
    }
    f.space(gap);
  }
  if (doc.recipientLines.length) { for (const l of doc.recipientLines) f.text(l, { size: SIZE }); f.space(gap); }
  if (doc.subject) { f.text(doc.subject, { size: SIZE, font: 'bold' }); f.space(gap); }
  for (const para of doc.body.split(/\n\s*\n/)) {
    f.ensure(SIZE * 3);
    const kv = dataBlock(para);
    if (kv) {
      const labelW = Math.max(...kv.map(([k]) => f.measure(k, SIZE))) + 6;
      for (const [k, v] of kv) {
        const y = f.y;
        f.text(k, { size: SIZE, indent: 24 });
        const afterLabel = f.y;
        f.y = y;
        f.text(`: ${v}`, { size: SIZE, indent: 24 + labelW });
        f.y = Math.min(f.y, afterLabel);
      }
    } else {
      const [first, ...rest] = para.trim().split('\n');
      f.text(first, { size: SIZE, lineHeight: 1.45 });
      // Numbered or listed lines under an intro sentence are indented.
      for (const line of rest) f.text(line, { size: SIZE, lineHeight: 1.45, indent: /^\s*(\d+[.)]|[-•])\s/.test(line) ? 24 : 0 });
    }
    f.space(gap);
  }
  f.ensure(SIZE * 6);
  f.text(doc.closing, { size: SIZE });
  f.space(SIZE * 4);
  f.text(doc.name || ' ', { size: SIZE, font: doc.lang === 'id' ? 'bold' : 'regular' });
  return f.save();
}

export async function letterDocx(doc: LetterDoc): Promise<Blob> {
  const d = await import('docx');
  const run = (text: string, bold = false, size = SIZE) => new d.TextRun({ text, bold, size: size * 2, font: 'Times New Roman' });
  const p = (text: string, o: { bold?: boolean; size?: number; after?: number; align?: (typeof d.AlignmentType)[keyof typeof d.AlignmentType] } = {}) => {
    const lines = text.split('\n');
    return new d.Paragraph({
      alignment: o.align, spacing: { after: o.after ?? 0 },
      children: lines.flatMap((l, i) => [run(l, o.bold, o.size), ...(i < lines.length - 1 ? [new d.TextRun({ break: 1 })] : [])]),
    });
  };
  const AFTER = 220;
  const children: InstanceType<typeof d.Paragraph>[] = [];
  doc.senderLines.forEach((l, i) => children.push(p(l, { bold: i === 0, size: i === 0 ? 13 : SIZE, after: i === doc.senderLines.length - 1 ? AFTER : 0 })));
  if (doc.placeDate) children.push(p(doc.placeDate, { after: AFTER, align: doc.lang === 'id' ? d.AlignmentType.RIGHT : undefined }));
  doc.meta.forEach(([k, v], i) => children.push(new d.Paragraph({
    tabStops: [{ type: d.TabStopType.LEFT, position: 1300 }], spacing: { after: i === doc.meta.length - 1 ? AFTER : 0 },
    children: [run(k), run(`\t: ${v}`)],
  })));
  doc.recipientLines.forEach((l, i) => children.push(p(l, { after: i === doc.recipientLines.length - 1 ? AFTER : 0 })));
  if (doc.subject) children.push(p(doc.subject, { bold: true, after: AFTER }));
  for (const para of doc.body.split(/\n\s*\n/)) {
    const kv = dataBlock(para);
    if (kv) {
      kv.forEach(([k, v], i) => children.push(new d.Paragraph({
        indent: { left: 400 }, tabStops: [{ type: d.TabStopType.LEFT, position: 2600 }], spacing: { after: i === kv.length - 1 ? AFTER : 0 },
        children: [run(k), run(`\t: ${v}`)],
      })));
      continue;
    }
    const [first, ...rest] = para.trim().split('\n');
    children.push(new d.Paragraph({ alignment: d.AlignmentType.JUSTIFIED, spacing: { after: rest.length ? 0 : AFTER, line: 300 }, children: [run(first)] }));
    rest.forEach((l, i) => children.push(new d.Paragraph({
      indent: /^\s*(\d+[.)]|[-•])\s/.test(l) ? { left: 400 } : undefined, spacing: { after: i === rest.length - 1 ? AFTER : 0, line: 300 }, children: [run(l.trim())],
    })));
  }
  children.push(p(doc.closing, { after: 1000 }));
  children.push(p(doc.name, { bold: doc.lang === 'id' }));
  const file = new d.Document({
    creator: 'GoodWebTools',
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } }, children }],
  });
  return d.Packer.toBlob(file);
}
