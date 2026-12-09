/** OpenSSH ssh-keygen in the Linux engine: validated argument builders and copy (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export const SSH_KEY_TYPES = ['ed25519', 'rsa-4096', 'ecdsa'] as const;
export type SshKeyType = (typeof SSH_KEY_TYPES)[number];

/** ssh-keygen accepts shorter passphrases with -N, but rejects them when typed; keep the interactive rule. */
export const MIN_PASSPHRASE = 5;
export const MAX_PASSPHRASE = 1024;
export const MAX_COMMENT = 200;

const SSH_TYPE: Record<SshKeyType, string> = { ed25519: 'ed25519', 'rsa-4096': 'rsa', ecdsa: 'ecdsa' };

/** Conventional OpenSSH file name of the private key (`id_rsa` for RSA 4096); the public key adds `.pub`. */
export const keyBase = (type: SshKeyType): string => `id_${SSH_TYPE[type]}`;

export interface SshKeygenOpts { type: SshKeyType; comment: string; passphrase: string }

/**
 * Arguments for `ssh-keygen` (run directly, no shell). ECDSA has no `-b`: the default is the
 * 256-bit curve (nistp256), verified on the image. The passphrase is only ever the value of `-N`.
 */
export function sshKeygenArgs(o: SshKeygenOpts): string[] {
  return [
    '-t', SSH_TYPE[o.type], ...(o.type === 'rsa-4096' ? ['-b', '4096'] : []),
    '-C', o.comment, '-N', o.passphrase, '-f', keyBase(o.type),
  ];
}

/** Arguments for the second run that prints the SHA256 fingerprint of the public key file. */
export const fingerprintArgs = (type: SshKeyType): string[] => ['-l', '-E', 'sha256', '-f', `${keyBase(type)}.pub`];

/** `SHA256:…` from `ssh-keygen -l` output, or null. */
export function parseFingerprint(out: string): string | null {
  return /\bSHA256:[A-Za-z0-9+/]{43}\b/.exec(out)?.[0] ?? null;
}

export type KeyField = 'comment' | 'short' | 'long' | 'mismatch';
export type Checked = { ok: true; comment: string; unprotected: boolean } | { ok: false; field: KeyField };

/** Comment goes into the .pub line, so it must be a single line without control characters. */
export function validateKey(o: { comment: string; passphrase: string; confirm: string }): Checked {
  const comment = o.comment.trim();
  // eslint-disable-next-line no-control-regex
  if (comment.length > MAX_COMMENT || /[\u0000-\u001f\u007f]/.test(comment)) return { ok: false, field: 'comment' };
  if (o.passphrase !== o.confirm) return { ok: false, field: 'mismatch' };
  if (o.passphrase && o.passphrase.length < MIN_PASSPHRASE) return { ok: false, field: 'short' };
  if (o.passphrase.length > MAX_PASSPHRASE) return { ok: false, field: 'long' };
  return { ok: true, comment, unprotected: o.passphrase === '' };
}

export interface SshkeyCopy {
  intro: string; keysNotKept: string;
  keyType: string; typeEd: string; typeRsa: string; typeEcdsa: string; slowKey: string;
  comment: string; commentHelp: string; passphrase: string; confirm: string; passphraseHelp: string; noPassphraseWarning: string;
  generate: string; reset: string; publicKey: string; fingerprint: string; privateKey: string; privateKeyWarning: string;
  copy: string; downloadAs: (name: string) => string;
  howToTitle: string; howTo: string[];
  starting: string; downloading: (pct: number) => string; working: string; workingSlow: string; cancel: string;
  done: string; cancelled: string; noOutput: string; failed: string; sshkeygenOutput: string;
  badComment: string; badShort: string; badLong: string; badMismatch: string;
}

export const SSHKEY_COPY: Record<Lang, SshkeyCopy> = {
  en: {
    intro: 'Generate an SSH key pair for GitHub, GitLab or your servers with OpenSSH ssh-keygen, running in a Linux system inside your browser tab. The private key is made on your device.',
    keysNotKept: 'Nothing is stored: the private key exists only on this page and is gone when you change the key type, reset the form or close the page. Download it first.',
    keyType: 'Key type', typeEd: 'Ed25519 (recommended, fast)', typeRsa: 'RSA 4096 (most compatible, may take a while)', typeEcdsa: 'ECDSA (256-bit, nistp256)',
    slowKey: 'An RSA 4096 key can take 10 seconds or more on a slower device.',
    comment: 'Comment (optional)', commentHelp: 'Shown at the end of the public key, usually an email address such as me@example.com. One line, up to 200 characters.',
    passphrase: 'Passphrase (optional)', confirm: 'Confirm passphrase', passphraseHelp: 'Encrypts the private key file. At least 5 characters, or leave both empty.',
    noPassphraseWarning: 'Without a passphrase, anyone who gets the private key file can use it.',
    generate: 'Generate key pair', reset: 'Reset', publicKey: 'Public key', fingerprint: 'Fingerprint (SHA256)', privateKey: 'Private key',
    privateKeyWarning: 'Keep the private key secret and never share it. Download it now: it is gone when you change the key type, reset the form or close the page.',
    copy: 'Copy', downloadAs: n => `Download ${n}`,
    howToTitle: 'How to use it',
    howTo: [
      'Move both files into the ~/.ssh/ folder on your computer.',
      'Protect the private key: chmod 600 ~/.ssh/{key}.',
      'Paste the public key into GitHub, GitLab or the ~/.ssh/authorized_keys file on your server.',
    ],
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, working: 'Generating the key…', workingSlow: 'Generating the key. RSA 4096 may take a while…', cancel: 'Cancel',
    done: 'Key pair created.', cancelled: 'Cancelled.', noOutput: 'ssh-keygen finished but produced no key.', failed: 'ssh-keygen could not create the key pair.', sshkeygenOutput: 'ssh-keygen output',
    badComment: 'The comment must be a single line without control characters, up to 200 characters.',
    badShort: 'The passphrase needs at least 5 characters, or leave it empty.',
    badLong: 'The passphrase is too long (up to 1024 characters).',
    badMismatch: 'The passphrase and its confirmation do not match.',
  },
  id: {
    intro: 'Buat pasangan kunci SSH untuk GitHub, GitLab, atau server Anda dengan ssh-keygen dari OpenSSH, yang berjalan di sistem Linux di dalam tab browser Anda. Kunci privat dibuat di perangkat Anda.',
    keysNotKept: 'Tidak ada yang disimpan: kunci privat hanya ada di halaman ini dan hilang saat Anda mengganti jenis kunci, mengatur ulang formulir, atau menutup halaman. Unduh terlebih dahulu.',
    keyType: 'Jenis kunci', typeEd: 'Ed25519 (disarankan, cepat)', typeRsa: 'RSA 4096 (paling kompatibel, bisa lama)', typeEcdsa: 'ECDSA (256-bit, nistp256)',
    slowKey: 'Kunci RSA 4096 bisa memakan 10 detik atau lebih di perangkat yang lebih lambat.',
    comment: 'Komentar (opsional)', commentHelp: 'Tampil di akhir kunci publik, biasanya alamat email seperti saya@example.com. Satu baris, maksimal 200 karakter.',
    passphrase: 'Frasa sandi (opsional)', confirm: 'Konfirmasi frasa sandi', passphraseHelp: 'Mengenkripsi file kunci privat. Minimal 5 karakter, atau kosongkan keduanya.',
    noPassphraseWarning: 'Tanpa frasa sandi, siapa pun yang mendapat file kunci privat bisa memakainya.',
    generate: 'Buat pasangan kunci', reset: 'Atur ulang', publicKey: 'Kunci publik', fingerprint: 'Sidik jari (SHA256)', privateKey: 'Kunci privat',
    privateKeyWarning: 'Jaga kunci privat tetap rahasia dan jangan dibagikan. Unduh sekarang: kunci ini hilang saat Anda mengganti jenis kunci, mengatur ulang formulir, atau menutup halaman.',
    copy: 'Salin', downloadAs: n => `Unduh ${n}`,
    howToTitle: 'Cara memakainya',
    howTo: [
      'Pindahkan kedua file ke folder ~/.ssh/ di komputer Anda.',
      'Lindungi kunci privat: chmod 600 ~/.ssh/{key}.',
      'Tempel kunci publik ke GitHub, GitLab, atau file ~/.ssh/authorized_keys di server Anda.',
    ],
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, working: 'Membuat kunci…', workingSlow: 'Membuat kunci. RSA 4096 bisa lama…', cancel: 'Batal',
    done: 'Pasangan kunci dibuat.', cancelled: 'Dibatalkan.', noOutput: 'ssh-keygen selesai tetapi tidak menghasilkan kunci.', failed: 'ssh-keygen tidak bisa membuat pasangan kunci.', sshkeygenOutput: 'Keluaran ssh-keygen',
    badComment: 'Komentar harus satu baris tanpa karakter kontrol, maksimal 200 karakter.',
    badShort: 'Frasa sandi minimal 5 karakter, atau kosongkan.',
    badLong: 'Frasa sandi terlalu panjang (maksimal 1024 karakter).',
    badMismatch: 'Frasa sandi dan konfirmasinya tidak sama.',
  },
};
