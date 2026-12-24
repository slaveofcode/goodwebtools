/**
 * Surat (Indonesian formal letter) templates: each template has its own fields
 * and builds a letter (title, editable body, signers). The body is plain text:
 * a "Key : value" line is laid out as an aligned data row, a blank line is a
 * paragraph gap. Layout is shared by the PDF export and the canvas preview;
 * DOCX is written with the docx package.
 */
import { PDFDocument } from 'pdf-lib';
import { terbilang } from '@/tools/dev/terbilang.lib';
import { formatTanggal, wrapText, mmToPt, todayIso } from './doc-common.lib';
import { A4, embedTimes, pdfMeasure, embedOpImages, drawOpsOnPdf, type KOp, type Measure, type FontStyle } from './doc-draw.lib';

type L10n = { en: string; id: string };
export interface SuratField {
  key: string;
  label: L10n;
  type: 'text' | 'textarea' | 'date' | 'number' | 'select';
  options?: { value: string; label: L10n }[];
  placeholder?: L10n;
  /** Hidden unless this returns true for the current values. */
  when?: (v: Values) => boolean;
}
export type Values = Record<string, string>;

export interface Signer {
  /** Closing / role line(s) above the signature, e.g. "Hormat saya,". */
  role: string;
  name: string;
  /** A line under the name, e.g. "NIP. 1987…". */
  sub?: string;
  /** The person filling in the letter: gets the signature image (and the meterai, if any). */
  main?: boolean;
  meterai?: boolean;
}

export interface Letter {
  title?: string;
  /** "Kota, tanggal". */
  placeDate: string;
  /** Top right (letters) or above the signatures (statements). */
  datePosition: 'top' | 'bottom';
  body: string;
  signers: Signer[];
}

export interface SuratTemplate {
  id: string;
  name: L10n;
  /** Whether a meterai placeholder box can be added. */
  meterai: boolean;
  fields: SuratField[];
  defaults: Values;
  build: (v: Values) => Letter;
}

// ---- Dates --------------------------------------------------------------

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const parseIso = (iso: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
};
const toIso = (d: Date) => d.toISOString().slice(0, 10);

/** "2027-01-04" → "Senin, 4 Januari 2027". */
export function hariTanggal(iso: string): string {
  const d = parseIso(iso);
  return d ? `${HARI[d.getUTCDay()]}, ${formatTanggal(iso)}` : '';
}

/** The last day of an `n`-day period starting at `iso` (n = 1 → the same day); weekends skipped for working days. */
export function addDays(iso: string, n: number, workdays = false): string {
  const d = parseIso(iso);
  if (!d) return '';
  if (!workdays) { d.setUTCDate(d.getUTCDate() + n); return toIso(d); }
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return toIso(d);
}

// ---- Templates ----------------------------------------------------------

const BLANK = '..........';
const val = (v: Values, k: string) => (v[k] ?? '').trim() || BLANK;
const opt = (v: Values, k: string) => (v[k] ?? '').trim();
const placeDate = (v: Values) => [opt(v, 'kota') || BLANK, formatTanggal(opt(v, 'tanggal')) || BLANK].join(', ');
const lines = (...ls: (string | false | null | undefined)[]) => ls.filter(l => l !== false && l !== null && l !== undefined).join('\n');

/** "pada hari Senin, 4 Januari 2027" or "selama 3 (tiga) hari kerja, mulai … sampai dengan …". */
function periode(v: Values, workdays: boolean): string {
  const n = Math.max(1, Math.floor(Number(v.hari) || 1));
  const start = opt(v, 'mulai');
  if (n === 1) return `pada hari ${hariTanggal(start) || BLANK}`;
  const end = addDays(start, n - 1, workdays);
  return `selama ${n} (${terbilang(n)}) hari${workdays ? ' kerja' : ''}, mulai ${hariTanggal(start) || BLANK} sampai dengan ${hariTanggal(end) || BLANK}`;
}

const T = (en: string, id: string): L10n => ({ en, id });
const F = {
  kota: { key: 'kota', label: T('City (where the letter is written)', 'Kota (tempat surat dibuat)'), type: 'text', placeholder: T('e.g. Jakarta', 'mis. Jakarta') },
  tanggal: { key: 'tanggal', label: T('Letter date', 'Tanggal surat'), type: 'date' },
  nama: { key: 'nama', label: T('Your full name', 'Nama lengkap Anda'), type: 'text' },
  jabatan: { key: 'jabatan', label: T('Position', 'Jabatan'), type: 'text' },
  perusahaan: { key: 'perusahaan', label: T('Company / office', 'Perusahaan / instansi'), type: 'text' },
  penerima: { key: 'penerima', label: T('Addressed to', 'Ditujukan kepada'), type: 'text' },
  mulai: { key: 'mulai', label: T('First day', 'Mulai tanggal'), type: 'date' },
  hari: { key: 'hari', label: T('Number of days', 'Jumlah hari'), type: 'number' },
  alasan: { key: 'alasan', label: T('Reason', 'Alasan'), type: 'text' },
  nik: { key: 'nik', label: T('NIK (KTP number)', 'NIK'), type: 'text' },
  ttl: { key: 'ttl', label: T('Place, date of birth', 'Tempat, tanggal lahir'), type: 'text', placeholder: T('e.g. Bandung, 1 Mei 1990', 'mis. Bandung, 1 Mei 1990') },
  pekerjaan: { key: 'pekerjaan', label: T('Occupation', 'Pekerjaan'), type: 'text' },
  alamat: { key: 'alamat', label: T('Address', 'Alamat'), type: 'textarea' },
} satisfies Record<string, SuratField>;

const today = () => todayIso();

export const TEMPLATES: SuratTemplate[] = [
  {
    id: 'izin-kerja',
    name: T('Leave of absence from work (izin tidak masuk kerja)', 'Surat Izin Tidak Masuk Kerja'),
    meterai: false,
    fields: [F.nama, F.jabatan, F.perusahaan, F.penerima, F.mulai, F.hari,
      { ...F.alasan, placeholder: T('e.g. sedang sakit', 'mis. sedang sakit') },
      { key: 'lampiran', label: T('Attachment (optional)', 'Lampiran (opsional)'), type: 'text', placeholder: T('e.g. surat keterangan dokter', 'mis. surat keterangan dokter') },
      F.kota, F.tanggal],
    defaults: { penerima: 'Bapak/Ibu HRD', hari: '1', alasan: 'sedang sakit' },
    build: v => ({
      placeDate: placeDate(v), datePosition: 'top',
      body: lines(
        'Perihal : Izin Tidak Masuk Kerja', '',
        'Kepada Yth.', val(v, 'penerima'), val(v, 'perusahaan'), 'di Tempat', '',
        'Dengan hormat,', 'Saya yang bertanda tangan di bawah ini:',
        `Nama : ${val(v, 'nama')}`, `Jabatan : ${val(v, 'jabatan')}`, '',
        `dengan ini memberitahukan bahwa saya tidak dapat masuk kerja ${periode(v, true)} karena ${val(v, 'alasan')}.`,
        ...(opt(v, 'lampiran') ? ['', `Sebagai bahan pertimbangan, bersama surat ini saya lampirkan ${opt(v, 'lampiran')}.`] : []), '',
        'Demikian surat izin ini saya sampaikan. Atas perhatian dan pengertian Bapak/Ibu, saya ucapkan terima kasih.',
      ),
      signers: [{ role: 'Hormat saya,', name: opt(v, 'nama'), main: true }],
    }),
  },
  {
    id: 'izin-sekolah',
    name: T('School absence note from a parent (izin sekolah)', 'Surat Izin Sekolah (dari orang tua)'),
    meterai: false,
    fields: [
      { key: 'ortu', label: T('Parent / guardian name', 'Nama orang tua/wali'), type: 'text' },
      { key: 'siswa', label: T('Student name', 'Nama siswa'), type: 'text' },
      { key: 'kelas', label: T('Class', 'Kelas'), type: 'text', placeholder: T('e.g. 5B', 'mis. 5B') },
      { key: 'sekolah', label: T('School', 'Sekolah'), type: 'text' },
      { key: 'wali', label: T('Addressed to', 'Ditujukan kepada'), type: 'text' },
      F.mulai, F.hari, { ...F.alasan, placeholder: T('e.g. sedang sakit demam', 'mis. sedang sakit demam') }, F.kota, F.tanggal],
    defaults: { wali: 'Bapak/Ibu Wali Kelas', hari: '1', alasan: 'sedang sakit' },
    build: v => ({
      placeDate: placeDate(v), datePosition: 'top',
      body: lines(
        'Perihal : Izin Tidak Masuk Sekolah', '',
        'Kepada Yth.', `${val(v, 'wali')}${opt(v, 'kelas') ? ` ${opt(v, 'kelas')}` : ''}`, val(v, 'sekolah'), 'di Tempat', '',
        'Dengan hormat,', 'Saya yang bertanda tangan di bawah ini, orang tua/wali dari:',
        `Nama : ${val(v, 'siswa')}`, `Kelas : ${val(v, 'kelas')}`, '',
        `memberitahukan bahwa anak saya tidak dapat mengikuti kegiatan belajar di sekolah ${periode(v, false)} karena ${val(v, 'alasan')}.`, '',
        'Demikian surat izin ini saya sampaikan. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
      ),
      signers: [{ role: 'Hormat saya,\nOrang tua/wali siswa', name: opt(v, 'ortu'), main: true }],
    }),
  },
  {
    id: 'kuasa',
    name: T('Power of attorney (surat kuasa)', 'Surat Kuasa'),
    meterai: true,
    fields: [
      { key: 'pemberiNama', label: T('Giver: name', 'Pemberi kuasa: nama'), type: 'text' },
      { key: 'pemberiNik', label: T('Giver: NIK', 'Pemberi kuasa: NIK'), type: 'text' },
      { key: 'pemberiAlamat', label: T('Giver: address', 'Pemberi kuasa: alamat'), type: 'textarea' },
      { key: 'penerimaNama', label: T('Receiver: name', 'Penerima kuasa: nama'), type: 'text' },
      { key: 'penerimaNik', label: T('Receiver: NIK', 'Penerima kuasa: NIK'), type: 'text' },
      { key: 'penerimaAlamat', label: T('Receiver: address', 'Penerima kuasa: alamat'), type: 'textarea' },
      { key: 'keperluan', label: T('What the receiver may do', 'Keperluan yang dikuasakan'), type: 'textarea', placeholder: T('e.g. mengambil BPKB kendaraan B 1234 XYZ di kantor leasing', 'mis. mengambil BPKB kendaraan B 1234 XYZ di kantor leasing') },
      F.kota, F.tanggal],
    defaults: {},
    build: v => ({
      title: 'SURAT KUASA', placeDate: placeDate(v), datePosition: 'bottom',
      body: lines(
        'Yang bertanda tangan di bawah ini:',
        `Nama : ${val(v, 'pemberiNama')}`, `NIK : ${val(v, 'pemberiNik')}`, `Alamat : ${val(v, 'pemberiAlamat').replace(/\s*\n\s*/g, ', ')}`,
        'selanjutnya disebut sebagai Pemberi Kuasa.', '',
        'Dengan ini memberikan kuasa kepada:',
        `Nama : ${val(v, 'penerimaNama')}`, `NIK : ${val(v, 'penerimaNik')}`, `Alamat : ${val(v, 'penerimaAlamat').replace(/\s*\n\s*/g, ', ')}`,
        'selanjutnya disebut sebagai Penerima Kuasa.', '',
        `Untuk dan atas nama Pemberi Kuasa, Penerima Kuasa diberi wewenang untuk ${val(v, 'keperluan').replace(/\.$/, '')}.`, '',
        'Demikian surat kuasa ini dibuat dengan sebenar-benarnya untuk dapat dipergunakan sebagaimana mestinya.',
      ),
      signers: [
        { role: 'Penerima Kuasa,', name: opt(v, 'penerimaNama') },
        { role: 'Pemberi Kuasa,', name: opt(v, 'pemberiNama'), main: true, meterai: true },
      ],
    }),
  },
  {
    id: 'pernyataan',
    name: T('Statement letter (surat pernyataan)', 'Surat Pernyataan'),
    meterai: true,
    fields: [F.nama, F.nik, F.ttl, F.pekerjaan, F.alamat,
      { key: 'isi', label: T('What you declare', 'Isi pernyataan'), type: 'textarea', placeholder: T('e.g. saya belum pernah menikah.', 'mis. saya belum pernah menikah.') },
      F.kota, F.tanggal],
    defaults: {},
    build: v => ({
      title: 'SURAT PERNYATAAN', placeDate: placeDate(v), datePosition: 'bottom',
      body: lines(
        'Yang bertanda tangan di bawah ini:',
        `Nama : ${val(v, 'nama')}`, `NIK : ${val(v, 'nik')}`, `Tempat/Tgl. Lahir : ${val(v, 'ttl')}`,
        `Pekerjaan : ${val(v, 'pekerjaan')}`, `Alamat : ${val(v, 'alamat').replace(/\s*\n\s*/g, ', ')}`, '',
        `Dengan ini menyatakan dengan sesungguhnya bahwa ${val(v, 'isi')}`, '',
        'Demikian surat pernyataan ini saya buat dengan sebenar-benarnya, dalam keadaan sadar dan tanpa paksaan dari pihak mana pun, untuk dapat dipergunakan sebagaimana mestinya.',
      ),
      signers: [{ role: 'Yang membuat pernyataan,', name: opt(v, 'nama'), main: true, meterai: true }],
    }),
  },
  {
    id: 'domisili',
    name: T('Request for a domicile letter (surat keterangan domisili)', 'Permohonan Surat Keterangan Domisili'),
    meterai: false,
    fields: [F.nama, F.nik, F.ttl,
      { key: 'kelamin', label: T('Sex', 'Jenis kelamin'), type: 'select', options: [{ value: 'Laki-laki', label: T('Male', 'Laki-laki') }, { value: 'Perempuan', label: T('Female', 'Perempuan') }] },
      F.pekerjaan, F.alamat,
      { key: 'rt', label: T('RT', 'RT'), type: 'text', placeholder: T('e.g. 001', 'mis. 001') },
      { key: 'rw', label: T('RW', 'RW'), type: 'text', placeholder: T('e.g. 005', 'mis. 005') },
      { key: 'kelurahan', label: T('Kelurahan / desa', 'Kelurahan / desa'), type: 'text' },
      { key: 'kecamatan', label: T('Kecamatan', 'Kecamatan'), type: 'text' },
      { key: 'keperluan', label: T('What it is for', 'Keperluan'), type: 'text', placeholder: T('e.g. melamar pekerjaan', 'mis. melamar pekerjaan') },
      F.kota, F.tanggal],
    defaults: { kelamin: 'Laki-laki' },
    build: v => ({
      placeDate: placeDate(v), datePosition: 'top',
      body: lines(
        'Perihal : Permohonan Surat Keterangan Domisili', '',
        'Kepada Yth.', `Bapak/Ibu Ketua RT ${val(v, 'rt')}/RW ${val(v, 'rw')}`,
        `Kelurahan ${val(v, 'kelurahan')}, Kecamatan ${val(v, 'kecamatan')}`, 'di Tempat', '',
        'Dengan hormat,', 'Saya yang bertanda tangan di bawah ini:',
        `Nama : ${val(v, 'nama')}`, `NIK : ${val(v, 'nik')}`, `Tempat/Tgl. Lahir : ${val(v, 'ttl')}`,
        `Jenis Kelamin : ${val(v, 'kelamin')}`, `Pekerjaan : ${val(v, 'pekerjaan')}`, `Alamat : ${val(v, 'alamat').replace(/\s*\n\s*/g, ', ')}`, '',
        `dengan ini mengajukan permohonan surat pengantar/keterangan domisili sebagai bukti bahwa saya benar bertempat tinggal di alamat tersebut di atas. Surat keterangan tersebut akan saya pergunakan untuk ${val(v, 'keperluan').replace(/\.$/, '')}.`, '',
        'Sebagai kelengkapan, bersama ini saya lampirkan fotokopi KTP dan Kartu Keluarga.', '',
        'Demikian permohonan ini saya sampaikan. Atas perhatian dan bantuan Bapak/Ibu, saya ucapkan terima kasih.',
      ),
      signers: [{ role: 'Hormat saya,\nPemohon', name: opt(v, 'nama'), main: true }],
    }),
  },
  {
    id: 'resign',
    name: T('Resignation letter (surat pengunduran diri)', 'Surat Pengunduran Diri (Resign)'),
    meterai: false,
    fields: [F.nama, F.jabatan, F.perusahaan, F.penerima,
      { key: 'efektif', label: T('Last working day', 'Berlaku mulai tanggal'), type: 'date' },
      { key: 'alasan', label: T('Reason (optional)', 'Alasan (opsional)'), type: 'text', placeholder: T('e.g. ingin melanjutkan pendidikan', 'mis. ingin melanjutkan pendidikan') },
      F.kota, F.tanggal],
    defaults: { penerima: 'Bapak/Ibu Pimpinan HRD' },
    build: v => ({
      placeDate: placeDate(v), datePosition: 'top',
      body: lines(
        'Perihal : Pengunduran Diri', '',
        'Kepada Yth.', val(v, 'penerima'), val(v, 'perusahaan'), 'di Tempat', '',
        'Dengan hormat,', 'Saya yang bertanda tangan di bawah ini:',
        `Nama : ${val(v, 'nama')}`, `Jabatan : ${val(v, 'jabatan')}`, '',
        `dengan ini mengajukan pengunduran diri dari jabatan saya sebagai ${val(v, 'jabatan')} di ${val(v, 'perusahaan')}, terhitung mulai ${hariTanggal(opt(v, 'efektif')) || BLANK}.${opt(v, 'alasan') ? ` Keputusan ini saya ambil karena ${opt(v, 'alasan').replace(/\.$/, '')}.` : ''}`, '',
        `Saya mengucapkan terima kasih atas kesempatan, bimbingan, dan pengalaman yang telah saya peroleh selama bekerja di ${val(v, 'perusahaan')}. Saya juga memohon maaf apabila selama bekerja terdapat kesalahan yang saya lakukan. Saya akan menyelesaikan tanggung jawab dan serah terima pekerjaan sebelum tanggal tersebut.`, '',
        'Demikian surat pengunduran diri ini saya sampaikan. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.',
      ),
      signers: [{ role: 'Hormat saya,', name: opt(v, 'nama'), main: true }],
    }),
  },
  {
    id: 'cuti',
    name: T('Leave request (surat cuti)', 'Surat Permohonan Cuti'),
    meterai: false,
    fields: [
      { key: 'gaya', label: T('Style', 'Gaya surat'), type: 'select', options: [
        { value: 'swasta', label: T('Company employee', 'Karyawan swasta') },
        { value: 'asn', label: T('Civil servant (ASN), simple request', 'ASN (permohonan sederhana)') }] },
      F.nama,
      { key: 'nip', label: T('NIP', 'NIP'), type: 'text', when: v => v.gaya === 'asn' },
      { key: 'pangkat', label: T('Rank / grade (optional)', 'Pangkat/golongan (opsional)'), type: 'text', when: v => v.gaya === 'asn', placeholder: T('e.g. Penata Muda, III/a', 'mis. Penata Muda, III/a') },
      F.jabatan,
      { key: 'unit', label: T('Unit / company', 'Unit kerja / perusahaan'), type: 'text' },
      F.penerima,
      { key: 'jenis', label: T('Type of leave', 'Jenis cuti'), type: 'select', options: [
        'Cuti Tahunan', 'Cuti Sakit', 'Cuti Melahirkan', 'Cuti Karena Alasan Penting', 'Cuti Besar',
      ].map(j => ({ value: j, label: T(j, j) })) },
      F.mulai, F.hari,
      { key: 'alasan', label: T('Purpose (optional)', 'Keperluan (opsional)'), type: 'text', placeholder: T('e.g. keperluan keluarga', 'mis. keperluan keluarga') },
      { key: 'alamatCuti', label: T('Address during leave', 'Alamat selama cuti'), type: 'text' },
      { key: 'telepon', label: T('Phone', 'Telepon'), type: 'text' },
      F.kota, F.tanggal],
    defaults: { gaya: 'swasta', jenis: 'Cuti Tahunan', hari: '3', penerima: 'Bapak/Ibu Pimpinan' },
    build: v => {
      const asn = v.gaya === 'asn';
      return {
        placeDate: placeDate(v), datePosition: 'top',
        body: lines(
          `Perihal : Permohonan ${val(v, 'jenis')}`, '',
          'Kepada Yth.', val(v, 'penerima'), val(v, 'unit'), 'di Tempat', '',
          'Dengan hormat,', 'Saya yang bertanda tangan di bawah ini:',
          `Nama : ${val(v, 'nama')}`,
          asn ? `NIP : ${val(v, 'nip')}` : false,
          asn && opt(v, 'pangkat') ? `Pangkat/Gol. : ${opt(v, 'pangkat')}` : false,
          `Jabatan : ${val(v, 'jabatan')}`, `${asn ? 'Unit Kerja' : 'Perusahaan'} : ${val(v, 'unit')}`, '',
          `dengan ini mengajukan permohonan ${val(v, 'jenis').toLowerCase()} ${periode(v, true)}${opt(v, 'alasan') ? ` untuk ${opt(v, 'alasan').replace(/\.$/, '')}` : ''}.`, '',
          'Selama menjalankan cuti, saya dapat dihubungi di:',
          `Alamat : ${val(v, 'alamatCuti')}`, `Telepon : ${val(v, 'telepon')}`, '',
          asn
            ? 'Demikian permohonan ini saya ajukan untuk dapat dipertimbangkan sesuai ketentuan yang berlaku. Atas perhatian Bapak/Ibu, saya ucapkan terima kasih.'
            : 'Demikian permohonan cuti ini saya sampaikan. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
        ),
        signers: [{ role: 'Hormat saya,', name: opt(v, 'nama'), sub: asn && opt(v, 'nip') ? `NIP. ${opt(v, 'nip')}` : undefined, main: true }],
      };
    },
  },
];

export function getTemplate(id: string): SuratTemplate {
  return TEMPLATES.find(t => t.id === id) ?? TEMPLATES[0];
}

/** Empty values for every field, plus the template's defaults and today's date. */
export function defaultValues(id: string): Values {
  const t = getTemplate(id);
  const v: Values = {};
  for (const f of t.fields) v[f.key] = f.type === 'select' ? f.options![0].value : '';
  return { ...v, tanggal: today(), mulai: today(), ...t.defaults };
}

export function buildLetter(id: string, values: Values): Letter {
  return getTemplate(id).build(values);
}

// ---- Body parsing and plain text ---------------------------------------

export type BodyLine = { kind: 'blank' } | { kind: 'text'; text: string } | { kind: 'kv'; key: string; value: string; flush?: boolean };

/** Letter-head rows (Nomor, Lampiran, Perihal…) sit at the margin instead of being indented. */
const FLUSH_KEYS = /^(nomor|no\.?|lampiran|perihal|hal)$/i;

export function parseBodyLine(line: string): BodyLine {
  if (!line.trim()) return { kind: 'blank' };
  const m = /^([^:]{1,28}?)\s+:\s?(.*)$/.exec(line);
  if (m && !/[,;]$/.test(m[1].trim())) {
    const key = m[1].trim();
    return FLUSH_KEYS.test(key) ? { kind: 'kv', key, value: m[2].trim(), flush: true } : { kind: 'kv', key, value: m[2].trim() };
  }
  return { kind: 'text', text: line.trim() };
}

/** The letter as plain text (for copying). */
export function letterToText(l: Letter): string {
  const out: string[] = [];
  if (l.datePosition === 'top') out.push(l.placeDate, '');
  if (l.title) out.push(l.title, '');
  out.push(l.body.trim(), '');
  if (l.datePosition === 'bottom') out.push(l.placeDate);
  for (const s of l.signers) {
    out.push(s.role, '', '', s.name || BLANK);
    if (s.sub) out.push(s.sub);
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}$/g, '\n').trim() + '\n';
}

// ---- Layout -------------------------------------------------------------

export interface SuratOptions { meterai: boolean; signature?: string }

const M = { l: 25, r: A4.w - 25, t: 22, b: A4.h - 20 };
const SIZE = 12;
const LH = 6.1; // line height (mm)
const KEY_X = M.l + 6, COLON_X = M.l + 48, VALUE_X = M.l + 51;
const FLUSH = { key: M.l, colon: M.l + 22, value: M.l + 25 };

/** Lay out the letter on A4 pages (mm ops per page). */
export function layoutSurat(l: Letter, measure: Measure, o: SuratOptions): KOp[][] {
  const pages: KOp[][] = [[]];
  let y = M.t;
  const page = () => pages[pages.length - 1];
  const text = (x: number, yy: number, t: string, style: FontStyle = 'regular', align: 'left' | 'center' | 'right' = 'left', size = SIZE) =>
    page().push({ kind: 'text', x, y: yy, text: t, size, style, align });
  const newline = (h = LH) => {
    y += h;
    if (y > M.b) { pages.push([]); y = M.t + LH; }
  };
  const w = (s: string) => measure(s, SIZE, 'regular');

  y += LH;
  if (l.datePosition === 'top') { text(M.r, y, l.placeDate, 'regular', 'right'); newline(LH * 2); }
  if (l.title) {
    text(A4.w / 2, y, l.title, 'bold', 'center', 13);
    const tw = measure(l.title, 13, 'bold');
    page().push({ kind: 'line', x1: A4.w / 2 - tw / 2, y1: y + 1, x2: A4.w / 2 + tw / 2, y2: y + 1, lineWidth: 0.3 });
    newline(LH * 2);
  }
  for (const raw of l.body.replace(/\s+$/, '').split('\n')) {
    const line = parseBodyLine(raw);
    if (line.kind === 'blank') { newline(LH * 0.6); continue; }
    if (line.kind === 'kv') {
      const c = line.flush ? FLUSH : { key: KEY_X, colon: COLON_X, value: VALUE_X };
      text(c.key, y, line.key);
      text(c.colon, y, ':');
      const vl = wrapText(line.value, M.r - c.value, w);
      vl.forEach((v, i) => { if (i) newline(); text(c.value, y, v); });
      newline();
      continue;
    }
    const tl = wrapText(line.text, M.r - M.l, w);
    tl.forEach((t, i) => { if (i) newline(); text(M.l, y, t); });
    newline();
  }

  // Signatures: keep the block together.
  const roleLines = Math.max(...l.signers.map(s => s.role.split('\n').length));
  const blockH = LH * (roleLines + 1) + 24 + LH * 2 + (l.datePosition === 'bottom' ? LH : 0);
  newline(LH * 0.6);
  if (y + blockH > M.b) { pages.push([]); y = M.t + LH; }
  const centers = l.signers.length === 1 ? [M.r - 38] : [M.l + 38, M.r - 38];
  if (l.datePosition === 'bottom') { text(centers[centers.length - 1], y, l.placeDate, 'regular', 'center'); y += LH; }
  const top = y;
  l.signers.forEach((s, i) => {
    const cx = centers[Math.min(i, centers.length - 1)];
    let yy = top;
    for (const r of s.role.split('\n')) { text(cx, yy, r, 'regular', 'center'); yy += LH; }
    const box = yy - 3;
    if (s.main && s.meterai && o.meterai) {
      page().push({ kind: 'rect', x: cx - 40, y: box + 2, w: 24, h: 16, stroke: '#666666', lineWidth: 0.3, dash: true });
      text(cx - 28, box + 9.5, 'METERAI', 'bold', 'center', 7);
      text(cx - 28, box + 13.5, '10.000', 'regular', 'center', 7);
    }
    if (s.main && o.signature) page().push({ kind: 'image', x: cx - 24, y: box, w: 48, h: 22, src: o.signature });
    yy = box + 27;
    const name = s.name || BLANK;
    text(cx, yy, name, 'bold', 'center');
    const nw = Math.max(30, measure(name, SIZE, 'bold'));
    page().push({ kind: 'line', x1: cx - nw / 2, y1: yy + 1, x2: cx + nw / 2, y2: yy + 1, lineWidth: 0.3 });
    if (s.sub) text(cx, yy + LH, s.sub, 'regular', 'center');
  });
  return pages;
}

// ---- PDF ----------------------------------------------------------------

export async function suratPdf(l: Letter, o: SuratOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(l.title || (/Perihal\s*:\s*(.+)/.exec(l.body)?.[1] ?? 'Surat'));
  doc.setCreator('GoodWebTools');
  const fonts = await embedTimes(doc);
  const pages = layoutSurat(l, pdfMeasure(fonts), o);
  const images = await embedOpImages(doc, pages.flat());
  for (const ops of pages) drawOpsOnPdf(doc.addPage([mmToPt(A4.w), mmToPt(A4.h)]), ops, fonts, images);
  return doc.save();
}

// ---- DOCX ---------------------------------------------------------------

const tw = (mm: number) => Math.round(mm * 56.6929); // twips

export async function suratDocx(l: Letter, o: SuratOptions): Promise<Blob> {
  const {
    Document, Packer, Paragraph, TextRun, AlignmentType, TabStopType, Table, TableRow, TableCell, WidthType, BorderStyle, ImageRun,
  } = await import('docx');
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noBorders = { top: none, bottom: none, left: none, right: none };
  const P = (text: string, opts: Record<string, unknown> = {}, run: Record<string, unknown> = {}) =>
    new Paragraph({ ...opts, children: [new TextRun({ text, ...run })] });

  const children: (InstanceType<typeof Paragraph> | InstanceType<typeof Table>)[] = [];
  if (l.datePosition === 'top') children.push(P(l.placeDate, { alignment: AlignmentType.RIGHT }), P(''));
  if (l.title) children.push(P(l.title, { alignment: AlignmentType.CENTER }, { bold: true, underline: {}, size: 26 }), P(''));
  for (const raw of l.body.replace(/\s+$/, '').split('\n')) {
    const line = parseBodyLine(raw);
    if (line.kind === 'blank') children.push(P(''));
    else if (line.kind === 'kv') {
      const c = line.flush ? FLUSH : { key: KEY_X, colon: COLON_X, value: VALUE_X };
      children.push(new Paragraph({
        indent: { left: tw(c.value - M.l), hanging: tw(c.value - c.key) },
        tabStops: [{ type: TabStopType.LEFT, position: tw(c.colon - M.l) }],
        children: [new TextRun({ text: `${line.key}\t: ${line.value}` })],
      }));
    } else children.push(P(line.text, { alignment: AlignmentType.JUSTIFIED }));
  }
  children.push(P(''));

  let sigBytes: Uint8Array | null = null;
  let sigSize = { w: 180, h: 80 };
  if (o.signature) {
    const { dataUrlToBytes } = await import('./doc-common.lib');
    sigBytes = dataUrlToBytes(o.signature);
    const dims = pngSize(sigBytes);
    if (dims) { const k = Math.min(180 / dims.w, 80 / dims.h); sigSize = { w: Math.round(dims.w * k), h: Math.round(dims.h * k) }; }
  }
  type Block = InstanceType<typeof Paragraph> | InstanceType<typeof Table>;
  const C = (text: string, run: Record<string, unknown> = {}) => P(text, { alignment: AlignmentType.CENTER }, run);
  const dashed = { style: BorderStyle.DASHED, size: 4, color: '666666' };
  // Rows so the parts line up across columns: date, role, signature space, name.
  const roleRows = Math.max(...l.signers.map(s => s.role.split('\n').length));
  const parts = (s: Signer | null): Block[][] => {
    if (!s) return [[C('')], [C('')], [C('')], [C('')]];
    const roles = s.role.split('\n');
    while (roles.length < roleRows) roles.push('');
    const gap: Block[] = [];
    if (s.main && s.meterai && o.meterai) {
      gap.push(new Table({
        alignment: AlignmentType.CENTER,
        width: { size: tw(26), type: WidthType.DXA },
        rows: [new TableRow({ children: [new TableCell({
          width: { size: tw(26), type: WidthType.DXA },
          borders: { top: dashed, bottom: dashed, left: dashed, right: dashed },
          children: [C('METERAI', { bold: true, size: 14 }), C('10.000', { size: 14 })],
        })] })],
      }));
    }
    if (s.main && sigBytes) {
      gap.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'png', data: sigBytes, transformation: { width: sigSize.w, height: sigSize.h } })] }));
    }
    if (!gap.length) gap.push(C(''), C(''), C(''), C(''));
    const name: Block[] = [C(s.name || BLANK, { bold: true, underline: {} })];
    if (s.sub) name.push(C(s.sub));
    return [[C('')], roles.map(r => C(r)), gap, name];
  };
  const sigs = l.signers.length === 1 ? [null, l.signers[0]] : l.signers.slice(0, 2);
  const cols = sigs.map(parts);
  if (l.datePosition === 'bottom') cols[cols.length - 1][0] = [C(l.placeDate)];
  const rows = [0, 1, 2, 3].filter(r => r !== 0 || l.datePosition === 'bottom').map(r => new TableRow({
    children: cols.map(c => new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE }, borders: noBorders,
      verticalAlign: r === 2 ? 'center' : undefined,
      children: c[r] as InstanceType<typeof Paragraph>[],
    })),
  }));
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { ...noBorders, insideHorizontal: none, insideVertical: none },
    rows,
  }));

  const doc = new Document({
    creator: 'GoodWebTools',
    title: l.title || 'Surat',
    styles: { default: { document: { run: { font: 'Times New Roman', size: 24 }, paragraph: { spacing: { after: 0, line: 300 } } } } },
    sections: [{
      properties: { page: { size: { width: tw(A4.w), height: tw(A4.h) }, margin: { top: tw(M.t), bottom: tw(20), left: tw(M.l), right: tw(25) } } },
      children,
    }],
  });
  return Packer.toBlob(doc);
}

/** Width/height of a PNG from its IHDR chunk. */
function pngSize(b: Uint8Array): { w: number; h: number } | null {
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}
