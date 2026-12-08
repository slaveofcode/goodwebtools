/** OpenSSL in the Linux engine: validated argument builders and copy (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export const KEY_TYPES = ['ec-p256', 'rsa-2048', 'rsa-4096'] as const;
export type KeyType = (typeof KEY_TYPES)[number];

export interface RequestOpts {
  cn: string;
  /** Extra subject alternative names. The CN is always included, first. */
  sans: string[];
  key: KeyType;
  org?: string;
  country?: string;
  /** Self-signed only: validity in days (default 365). */
  days?: number;
}

export const DEFAULT_DAYS = 365;
export const MAX_DAYS = 3650;

/** Fixed file names in the run's working directory. */
export const KEY_FILE = 'key.pem';
export const CSR_FILE = 'req.csr';
export const CERT_FILE = 'cert.pem';
export const IN_FILE = 'in.pem';

export type RequestField = 'cn' | 'san' | 'org' | 'country' | 'key' | 'days';
export type Checked =
  | { ok: true; cn: string; sans: string[]; org: string; country: string; days: number }
  | { ok: false; field: RequestField };

const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const IPV4 = /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

function isIp(s: string): boolean {
  if (IPV4.test(s)) return true;
  if (!/^[0-9A-Fa-f:]+$/.test(s) || (s.match(/:/g) ?? []).length < 2) return false;
  try { new URL(`http://[${s}]/`); return true; } catch { return false; }
}

function isHostname(s: string): boolean {
  if (s.length > 253) return false;
  const rest = s.startsWith('*.') ? s.slice(2) : s;
  const labels = rest.split('.');
  return labels.every(l => LABEL.test(l));
}

/** `DNS:` or `IP:` entry for a hostname or address, or null when it is neither. */
function sanEntry(v: string): string | null {
  if (isIp(v)) return `IP:${v}`;
  if (isHostname(v)) return `DNS:${v}`;
  return null;
}

/**
 * Validates rather than escapes: any value that could add subject fields (/ = + \) or
 * alternative names (, :) or look like an option is rejected, so nothing needs quoting.
 */
export function validateRequest(o: RequestOpts): Checked {
  const cn = o.cn.trim();
  if (!cn || cn.length > 64 || !sanEntry(cn)) return { ok: false, field: 'cn' };
  const sans: string[] = [sanEntry(cn)!];
  for (const raw of o.sans) {
    const e = sanEntry(raw.trim());
    if (!e) return { ok: false, field: 'san' };
    if (!sans.includes(e)) sans.push(e);
  }
  const org = (o.org ?? '').trim();
  // eslint-disable-next-line no-control-regex
  if (org && (org.length > 64 || org.startsWith('-') || /[/=+\\\u0000-\u001f\u007f]/.test(org))) return { ok: false, field: 'org' };
  const country = (o.country ?? '').trim().toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) return { ok: false, field: 'country' };
  if (!KEY_TYPES.includes(o.key)) return { ok: false, field: 'key' };
  const days = o.days ?? DEFAULT_DAYS;
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) return { ok: false, field: 'days' };
  return { ok: true, cn, sans, org, country, days };
}

const KEY_ARGS: Record<KeyType, string[]> = {
  'ec-p256': ['-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256'],
  'rsa-2048': ['-newkey', 'rsa:2048'],
  'rsa-4096': ['-newkey', 'rsa:4096'],
};

/**
 * A self-signed certificate is issued as a TLS server leaf, not a CA: OpenSSL's default would
 * add CA:TRUE (rustls/webpki reject a CA as an end entity, and trusting it would let it sign any
 * name) and no extended key usage (Apple requires serverAuth). -addext replaces the default.
 * keyEncipherment is only for RSA key exchange, so EC keys get digitalSignature alone.
 * Verified on the real image: one CA:FALSE, serverAuth, and the usages below, for all key types.
 */
const LEAF_EXTENSIONS: Record<KeyType, string[]> = {
  'ec-p256': ['basicConstraints=critical,CA:FALSE', 'extendedKeyUsage=serverAuth', 'keyUsage=critical,digitalSignature'],
  'rsa-2048': ['basicConstraints=critical,CA:FALSE', 'extendedKeyUsage=serverAuth', 'keyUsage=critical,digitalSignature,keyEncipherment'],
  'rsa-4096': ['basicConstraints=critical,CA:FALSE', 'extendedKeyUsage=serverAuth', 'keyUsage=critical,digitalSignature,keyEncipherment'],
};

function build(o: RequestOpts, selfSigned: boolean): string[] {
  const c = validateRequest(o);
  if (!c.ok) throw new Error(`invalid ${c.field}`);
  let subj = `/CN=${c.cn}`;
  if (c.org) subj += `/O=${c.org}`;
  if (c.country) subj += `/C=${c.country}`;
  return [
    'req', ...(selfSigned ? ['-x509'] : []), '-new', ...KEY_ARGS[o.key], '-noenc', '-utf8', '-keyout', KEY_FILE,
    ...(selfSigned ? ['-days', String(c.days), '-out', CERT_FILE] : ['-out', CSR_FILE]),
    '-subj', subj, '-addext', `subjectAltName=${c.sans.join(',')}`,
    ...(selfSigned ? LEAF_EXTENSIONS[o.key].flatMap(e => ['-addext', e]) : []),
  ];
}

/** Arguments for `openssl` that make a private key and a CSR. Throws on invalid input (check with validateRequest first). */
export const csrArgs = (o: RequestOpts): string[] => build(o, false);

/** Arguments for `openssl` that make a private key and a self-signed certificate. */
export const selfSignedArgs = (o: RequestOpts): string[] => build(o, true);

/** Arguments for `openssl` that print a certificate or CSR as text. */
export function decodeArgs(kind: 'cert' | 'csr', name: string, der = false): string[] {
  return [kind === 'cert' ? 'x509' : 'req', '-noout', '-text', ...(der ? ['-inform', 'DER'] : []), '-in', name];
}

/** What a PEM block is, from its header, or null for anything else (keys, other text). */
export function detectPemKind(text: string): 'cert' | 'csr' | null {
  const m = /-----BEGIN ([A-Z0-9 ]+)-----/.exec(text);
  if (!m) return null;
  if (/CERTIFICATE REQUEST$/.test(m[1])) return 'csr';
  if (/CERTIFICATE$/.test(m[1])) return 'cert';
  return null;
}

/** True when the bytes start (after whitespace) with a PEM header, so no `-inform DER` is needed. */
export function looksLikePem(bytes: Uint8Array): boolean {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 64)).trimStart();
  return head.startsWith('-----BEGIN');
}

/** OpenSSL prints key-generation progress (+ . *) to stderr; drop those lines so an error tail shows the message. */
export function cleanStderr(s: string): string {
  return s.split('\n').filter(l => !/^[.+*\s]*$/.test(l)).join('\n').trim();
}

export interface OpensslCopy {
  intro: string; keysNotKept: string;
  tabCsr: string; tabSelf: string; tabDecode: string;
  commonName: string; commonNameHelp: string; sans: string; sansHelp: string; org: string; country: string; countryHelp: string;
  keyType: string; keyEc: string; keyRsa2048: string; keyRsa4096: string; slowKey: string; days: string; daysHelp: string;
  makeCsr: string; makeSelf: string; decode: string;
  privateKey: string; privateKeyWarning: string; csr: string; certificate: string;
  pasteLabel: string; pasteHelp: string; orUpload: string; dropFile: string; decoded: string; opensslOutput: string;
  copy: string; downloadAs: (name: string) => string;
  starting: string; downloading: (pct: number) => string; working: string; workingSlow: string; cancel: string;
  doneCsr: string; doneSelf: string; doneDecode: string; cancelled: string; tooLarge: string; noOutput: string;
  needInput: string; notCertOrCsr: string;
  badCn: string; badSan: string; badOrg: string; badCountry: string; badDays: string;
  failedCsr: string; failedSelf: string; failedDecode: string;
}

export const OPENSSL_COPY: Record<Lang, OpensslCopy> = {
  en: {
    intro: 'Create a certificate signing request (CSR) or a self-signed certificate, and read what is inside a certificate or CSR, with OpenSSL running in a Linux system inside your browser tab. Keys and certificates stay on your device.',
    keysNotKept: 'Nothing is stored: the private key exists only on this page and is gone when you switch tabs or close the page. Download it first.',
    tabCsr: 'Create CSR', tabSelf: 'Self-signed certificate', tabDecode: 'Decode',
    commonName: 'Common name (domain or IP)', commonNameHelp: 'For example example.com or *.example.com. It is also added as a subject alternative name.',
    sans: 'Extra alternative names (optional)', sansHelp: 'One per line or separated by commas: domains, wildcards such as *.example.com, or IP addresses.',
    org: 'Organization (optional)', country: 'Country (optional)', countryHelp: 'Two-letter code, for example ID or US.',
    keyType: 'Key type', keyEc: 'ECDSA P-256 (fast, modern)', keyRsa2048: 'RSA 2048', keyRsa4096: 'RSA 4096 (may take a while)',
    slowKey: 'An RSA 4096 key can take 10 seconds or more on a slower device.', days: 'Valid for (days)', daysHelp: '1 to 3650. A browser will not trust a self-signed certificate unless you add it to your trust store. It is issued as a server certificate, not a CA.',
    makeCsr: 'Create CSR and key', makeSelf: 'Create certificate and key', decode: 'Decode',
    privateKey: 'Private key', privateKeyWarning: 'Keep the private key secret. It never left this device and is not kept anywhere: download it now, because it is gone when you switch tabs or close the page.',
    csr: 'Certificate signing request (CSR)', certificate: 'Certificate',
    pasteLabel: 'Certificate or CSR (PEM)', pasteHelp: 'Paste a PEM block that starts with -----BEGIN CERTIFICATE----- or -----BEGIN CERTIFICATE REQUEST-----.',
    orUpload: 'Or choose a file (.pem, .crt, .cer, .csr)', dropFile: 'Drop a file or click to browse', decoded: 'Decoded', opensslOutput: 'OpenSSL output',
    copy: 'Copy', downloadAs: n => `Download ${n}`,
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, working: 'Working with OpenSSL…', workingSlow: 'Generating the key with OpenSSL. RSA 4096 may take a while…', cancel: 'Cancel',
    doneCsr: 'CSR and private key created.', doneSelf: 'Certificate and private key created.', doneDecode: 'Decoded.', cancelled: 'Cancelled.', tooLarge: 'This file is too large to be a certificate.', noOutput: 'OpenSSL finished but produced no output.',
    needInput: 'Paste a certificate or CSR, or choose a file.', notCertOrCsr: 'This is not a certificate or CSR. Private keys are not decoded here.',
    badCn: 'Enter a domain name (letters, digits, - and dots, optionally starting with *.) or an IP address, up to 64 characters.',
    badSan: 'Each alternative name must be a domain name (optionally starting with *.) or an IP address. Separate them with commas or new lines.',
    badOrg: 'The organization cannot contain / = + \\ or control characters, cannot start with -, and is at most 64 characters.',
    badCountry: 'Enter a two-letter country code such as ID, or leave it empty.', badDays: 'Enter a whole number of days from 1 to 3650.',
    failedCsr: 'OpenSSL could not create the CSR.', failedSelf: 'OpenSSL could not create the certificate.', failedDecode: 'OpenSSL could not read this. Check that it is a certificate or CSR.',
  },
  id: {
    intro: 'Buat permintaan penandatanganan sertifikat (CSR) atau sertifikat tertanda tangan sendiri, dan baca isi sertifikat atau CSR, dengan OpenSSL yang berjalan di sistem Linux di dalam tab browser Anda. Kunci dan sertifikat tetap di perangkat Anda.',
    keysNotKept: 'Tidak ada yang disimpan: kunci privat hanya ada di halaman ini dan hilang saat Anda berpindah tab atau menutup halaman. Unduh terlebih dahulu.',
    tabCsr: 'Buat CSR', tabSelf: 'Sertifikat tertanda tangan sendiri', tabDecode: 'Baca isi',
    commonName: 'Common name (domain atau IP)', commonNameHelp: 'Contoh example.com atau *.example.com. Juga ditambahkan sebagai subject alternative name.',
    sans: 'Nama alternatif tambahan (opsional)', sansHelp: 'Satu per baris atau dipisah koma: domain, wildcard seperti *.example.com, atau alamat IP.',
    org: 'Organisasi (opsional)', country: 'Negara (opsional)', countryHelp: 'Kode dua huruf, misalnya ID atau US.',
    keyType: 'Jenis kunci', keyEc: 'ECDSA P-256 (cepat, modern)', keyRsa2048: 'RSA 2048', keyRsa4096: 'RSA 4096 (bisa lama)',
    slowKey: 'Kunci RSA 4096 bisa memakan 10 detik atau lebih di perangkat yang lebih lambat.', days: 'Berlaku (hari)', daysHelp: '1 sampai 3650. Browser tidak akan memercayai sertifikat tertanda tangan sendiri kecuali Anda menambahkannya ke penyimpanan kepercayaan. Sertifikat ini diterbitkan sebagai sertifikat server, bukan CA.',
    makeCsr: 'Buat CSR dan kunci', makeSelf: 'Buat sertifikat dan kunci', decode: 'Baca isi',
    privateKey: 'Kunci privat', privateKeyWarning: 'Jaga kunci privat tetap rahasia. Kunci ini tidak pernah keluar dari perangkat ini dan tidak disimpan di mana pun: unduh sekarang, karena akan hilang saat Anda berpindah tab atau menutup halaman.',
    csr: 'Permintaan penandatanganan sertifikat (CSR)', certificate: 'Sertifikat',
    pasteLabel: 'Sertifikat atau CSR (PEM)', pasteHelp: 'Tempel blok PEM yang diawali -----BEGIN CERTIFICATE----- atau -----BEGIN CERTIFICATE REQUEST-----.',
    orUpload: 'Atau pilih file (.pem, .crt, .cer, .csr)', dropFile: 'Letakkan file atau klik untuk menelusuri', decoded: 'Hasil baca', opensslOutput: 'Keluaran OpenSSL',
    copy: 'Salin', downloadAs: n => `Unduh ${n}`,
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, working: 'Bekerja dengan OpenSSL…', workingSlow: 'Membuat kunci dengan OpenSSL. RSA 4096 bisa lama…', cancel: 'Batal',
    doneCsr: 'CSR dan kunci privat dibuat.', doneSelf: 'Sertifikat dan kunci privat dibuat.', doneDecode: 'Selesai dibaca.', cancelled: 'Dibatalkan.', tooLarge: 'File ini terlalu besar untuk sebuah sertifikat.', noOutput: 'OpenSSL selesai tetapi tidak menghasilkan keluaran.',
    needInput: 'Tempel sertifikat atau CSR, atau pilih file.', notCertOrCsr: 'Ini bukan sertifikat atau CSR. Kunci privat tidak dibaca di sini.',
    badCn: 'Isi nama domain (huruf, angka, - dan titik, boleh diawali *.) atau alamat IP, maksimal 64 karakter.',
    badSan: 'Setiap nama alternatif harus berupa nama domain (boleh diawali *.) atau alamat IP. Pisahkan dengan koma atau baris baru.',
    badOrg: 'Organisasi tidak boleh berisi / = + \\ atau karakter kontrol, tidak boleh diawali -, dan maksimal 64 karakter.',
    badCountry: 'Isi kode negara dua huruf seperti ID, atau kosongkan.', badDays: 'Isi jumlah hari bilangan bulat dari 1 sampai 3650.',
    failedCsr: 'OpenSSL tidak bisa membuat CSR.', failedSelf: 'OpenSSL tidak bisa membuat sertifikat.', failedDecode: 'OpenSSL tidak bisa membaca ini. Pastikan ini sertifikat atau CSR.',
  },
};
