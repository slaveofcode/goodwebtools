/** GnuPG (PGP) in the Linux engine: argument builder, the shell script each run executes, and copy (pure, unit-tested). */
import type { Lang } from '@/i18n/config';

export type GpgOp = 'gen' | 'encrypt' | 'decrypt' | 'sign' | 'verify';

export interface GpgOpts {
  /** encrypt: ASCII-armored output (text) instead of binary (files). */
  armor?: boolean;
}

/**
 * A fresh keyring per run, in the guest's own /tmp. It cannot live under /mnt/io: gpg-agent
 * needs to create unix sockets in its homedir and the shared mount does not allow that.
 */
export const GPG_HOME = '/tmp/gnupg';

export const GPG_SCRIPT_NAME = 'gpg.sh';

/** Arguments every `gpg` call in a run starts with, plus the flags the operation needs. */
export function gpgArgs(op: GpgOp, o: GpgOpts): string[] {
  const args = ['--batch', '--yes', '--homedir', GPG_HOME, '--pinentry-mode', 'loopback'];
  if (op === 'gen' || op === 'decrypt' || op === 'sign') args.push('--passphrase-file', 'pass.txt');
  if (op === 'encrypt') {
    args.push('--trust-model', 'always');
    if (o.armor) args.push('--armor');
  }
  return args;
}

/** Arguments for `sh`: the script (shipped as an input file), the operation, then gpgArgs. */
export function gpgRunArgs(op: GpgOp, o: GpgOpts): string[] {
  return [GPG_SCRIPT_NAME, op, ...gpgArgs(op, o)];
}

/** Exit status of gpg.sh when the pasted public key block holds more than one key (encrypt). */
export const GPG_EXIT_MANY_KEYS = 3;
/** Exit status of gpg.sh verify when gpg finished but its status shows no single good, valid signature. */
export const GPG_EXIT_NO_VALID_SIG = 4;
/** Exit status of gpg.sh verify when the text is not exactly one clear-signed message with no other PGP block. */
export const GPG_EXIT_NOT_CLEARSIGNED = 5;

/** Status keywords (`--status-file`) that rule a verification out, whatever else gpg said. */
const BAD_STATUS = new Set([
  'BADSIG', 'ERRSIG', 'NO_PUBKEY', 'EXPSIG', 'EXPKEYSIG', 'REVKEYSIG', 'BADARMOR', 'NODATA', 'UNEXPECTED',
  'BEGIN_DECRYPTION', 'DECRYPTION_FAILED', 'ENC_TO', 'FAILURE',
]);

/**
 * Whether a gpg status log shows exactly one signature that is good and valid, and nothing
 * against it. Mirrors `goodsig` in GPG_SCRIPT, so the page checks the same thing the script did.
 */
export function gpgVerifyStatus(status: string): { ok: boolean; signer?: string } {
  let sigs = 0, good = 0, valid = 0, plain = 0, bad = 0;
  let signer: string | undefined;
  for (const line of status.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f[0] !== '[GNUPG:]') continue;
    const t = f[1];
    if (t === 'NEWSIG') sigs++;
    else if (t === 'GOODSIG') { good++; signer = f.slice(3).join(' ') || undefined; }
    else if (t === 'VALIDSIG') valid++;
    else if (t === 'PLAINTEXT') plain++;
    else if (BAD_STATUS.has(t)) bad++;
  }
  const ok = good === 1 && valid === 1 && sigs <= 1 && plain <= 1 && bad === 0;
  return ok ? { ok, signer } : { ok };
}

/**
 * One operation per run: every run gets its own fresh working directory (removed
 * afterwards) and the keyring is a throwaway homedir in the guest's /tmp, so nothing
 * survives between runs. Inputs are files in the run's working directory (uid.txt,
 * pass.txt, pub.asc, sec.asc, in.bin, msg.txt, signed.asc), which the script runs in;
 * outputs go to fixed names there (pub.asc, sec.asc, fpr.txt, out.bin, out.asc,
 * verified.txt). User values only ever arrive as file contents, never in a command line.
 *
 * - encrypt refuses a block with more than one public key (exit GPG_EXIT_MANY_KEYS)
 *   rather than silently encrypting to whichever key comes first.
 * - verify accepts exactly one clear-signed message and no other armored block (exit
 *   GPG_EXIT_NOT_CLEARSIGNED), and exactly one signer key (exit GPG_EXIT_MANY_KEYS).
 *   `--decrypt` alone is not a check: it exits 0 on unsigned literal data. So the script
 *   runs `--decrypt` (which writes only the signed content to verified.txt, leaving out text
 *   pasted around the block) and then `--verify`, each with `--status-file`, and succeeds
 *   only if both status logs show exactly one GOODSIG and VALIDSIG and nothing in
 *   BAD_STATUS (exit GPG_EXIT_NO_VALID_SIG otherwise). The page re-checks status.txt.
 */
export const GPG_SCRIPT = String.raw`# GnuPG driver: sh gpg.sh <op> <gpg args...>. One throwaway homedir per run.
main() {
  op=$1; shift
  rm -rf /tmp/gnupg; mkdir -m 700 /tmp/gnupg || return 1
  case "$op" in
    gen)
      uid=$(cat uid.txt)
      gpg "$@" --quick-gen-key -- "$uid" ed25519 sign,cert never || return 1
      fpr=$(gpg "$@" --list-keys --with-colons | awk -F: '$1=="fpr"{print $10;exit}')
      gpg "$@" --quick-add-key "$fpr" cv25519 encr never || return 1
      gpg "$@" --armor --export "$fpr" > pub.asc || return 1
      gpg "$@" --armor --export-secret-keys "$fpr" > sec.asc || return 1
      printf '%s\n' "$fpr" > fpr.txt ;;
    encrypt)
      gpg "$@" --import pub.asc || return 1
      n=$(gpg "$@" --list-keys --with-colons | awk -F: '$1=="pub"{n++} END{print n+0}')
      if [ "$n" != 1 ]; then echo "gpg.sh: expected exactly one public key, found $n" >&2; return 3; fi
      fpr=$(gpg "$@" --list-keys --with-colons | awk -F: '$1=="fpr"{print $10;exit}')
      gpg "$@" --recipient "$fpr" --output out.bin --encrypt in.bin ;;
    decrypt)
      gpg "$@" --import sec.asc || return 1
      gpg "$@" --output out.bin --decrypt in.bin ;;
    sign)
      gpg "$@" --import sec.asc || return 1
      gpg "$@" --output out.asc --clear-sign msg.txt ;;
    verify)
      # Exactly one clear-signed message and no other armored block: a literal-data or
      # forged unsigned block would otherwise "decrypt" fine without any signature.
      shape=$(awk '{ sub(/[ \t\r]+$/, "") } /^-----BEGIN PGP /{ n++; h = h "|" $0 } END{ print n+0 h }' signed.asc)
      if [ "$shape" != "2|-----BEGIN PGP SIGNED MESSAGE-----|-----BEGIN PGP SIGNATURE-----" ]; then
        echo "gpg.sh: expected exactly one clear-signed message and no other PGP block" >&2; return 5
      fi
      gpg "$@" --import pub.asc || return 1
      n=$(gpg "$@" --list-keys --with-colons | awk -F: '$1=="pub"{n++} END{print n+0}')
      if [ "$n" != 1 ]; then echo "gpg.sh: expected exactly one public key, found $n" >&2; return 3; fi
      gpg "$@" --status-file status.txt --output verified.txt --decrypt signed.asc || { rc=$?; rm -f verified.txt; return $rc; }
      goodsig status.txt || { rm -f verified.txt; echo "gpg.sh: no valid signature found" >&2; return 4; }
      gpg "$@" --status-file vstatus.txt --verify signed.asc 2>/dev/null || { rm -f verified.txt; return 4; }
      goodsig vstatus.txt || { rm -f verified.txt; echo "gpg.sh: no valid signature found" >&2; return 4; } ;;
    *) echo "unknown operation: $op" >&2; return 2 ;;
  esac
}
# Success only with exactly one signature, good and valid, and nothing that says otherwise.
goodsig() {
  awk '$1=="[GNUPG:]" { t = $2
    if (t == "NEWSIG") s++; else if (t == "GOODSIG") g++; else if (t == "VALIDSIG") v++; else if (t == "PLAINTEXT") p++
    else if (t ~ /^(BADSIG|ERRSIG|NO_PUBKEY|EXPSIG|EXPKEYSIG|REVKEYSIG|BADARMOR|NODATA|UNEXPECTED|BEGIN_DECRYPTION|DECRYPTION_FAILED|ENC_TO|FAILURE)$/) bad++ }
    END { exit !(g == 1 && v == 1 && s <= 1 && p <= 1 && bad == 0) }' "$1"
}
cleanup() {
  gpgconf --homedir /tmp/gnupg --kill all 2>/dev/null
  rm -rf /tmp/gnupg
}
trap cleanup EXIT
trap 'exit 143' INT TERM HUP
main "$@"
exit $?
`;

/** "Name <email>" for --quick-gen-key, or why the inputs are not usable. */
export function gpgUid(name: string, email: string): { ok: true; uid: string } | { ok: false; reason: 'name' | 'email' } {
  const n = name.trim();
  const e = email.trim();
  if (!n || n.startsWith('-') || /[<>\r\n\0]/.test(n)) return { ok: false, reason: 'name' };
  if (e.startsWith('-') || !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(e)) return { ok: false, reason: 'email' };
  return { ok: true, uid: `${n} <${e}>` };
}

export const encryptedName = (name: string) => `${name}.gpg`;

/** The name without a .gpg/.pgp/.asc suffix, or `<name>.decrypted` when there is none to strip. */
export function decryptedName(name: string): string {
  const stripped = name.replace(/\.(gpg|pgp|asc)$/i, '');
  if (stripped && stripped !== name) return stripped;
  return name && !/^\.(gpg|pgp|asc)$/i.test(name) ? `${name}.decrypted` : 'file.decrypted';
}

export interface GpgCopy {
  intro: string; keysNotKept: string;
  tabGen: string; tabEncrypt: string; tabDecrypt: string; tabSign: string; tabVerify: string;
  name: string; email: string; passphrase: string; passphraseOptional: string; passphraseHelp: string;
  generate: string; generating: string; fingerprint: string; publicKey: string; secretKey: string;
  secretWarning: string; downloadPublic: string; downloadSecret: string;
  recipientKey: string; recipientHelp: string; yourSecretKey: string; secretHelp: string; signerPublicKey: string;
  modeText: string; modeFile: string; plaintext: string; ciphertext: string; chooseFile: string; dropFile: string;
  encrypt: string; decrypt: string; sign: string; verify: string;
  message: string; signedMessage: string; signedOutput: string; result: string; gpgOutput: string;
  copy: string; download: string; downloadAs: (name: string) => string;
  starting: string; downloading: (pct: number) => string; working: string; cancel: string;
  doneEncrypt: string; doneDecrypt: string; doneSign: string; doneVerify: string; doneGen: string;
  cancelled: string; tooLarge: string; noOutput: string;
  badName: string; badEmail: string; needKey: string; needInput: string;
  failedGen: string; failedEncrypt: string; failedDecrypt: string; failedSign: string; failedVerify: string;
  oneKeyOnly: string; signedText: string; signedTextHelp: string;
  oneSignerKey: string; oneSignedBlock: string; noValidSig: string;
}

export const GPG_COPY: Record<Lang, GpgCopy> = {
  en: {
    intro: 'Make PGP keys and encrypt, decrypt, sign and verify with GnuPG running in a Linux system inside your browser tab. Keys, passphrases and messages stay on your device.',
    keysNotKept: 'Nothing is stored: keys exist only on this page. Download your keys before you close or reload the tab.',
    tabGen: 'Generate key pair', tabEncrypt: 'Encrypt', tabDecrypt: 'Decrypt', tabSign: 'Sign', tabVerify: 'Verify',
    name: 'Name', email: 'Email', passphrase: 'Passphrase', passphraseOptional: 'Passphrase (optional)',
    passphraseHelp: 'Protects the secret key. Leave it empty for a key without a passphrase.',
    generate: 'Generate key pair', generating: 'Generating keys with GnuPG…', fingerprint: 'Fingerprint', publicKey: 'Public key', secretKey: 'Secret key',
    secretWarning: 'Keep the secret key private. Anyone who has it (and the passphrase) can read messages sent to you and sign as you.',
    downloadPublic: 'Download public key', downloadSecret: 'Download secret key',
    recipientKey: 'Recipient public key', recipientHelp: 'Paste the armored public key (-----BEGIN PGP PUBLIC KEY BLOCK-----) of the person you are writing to.',
    yourSecretKey: 'Your secret key', secretHelp: 'Paste your armored secret key (-----BEGIN PGP PRIVATE KEY BLOCK-----).',
    signerPublicKey: 'Signer public key',
    modeText: 'Text', modeFile: 'File', plaintext: 'Message', ciphertext: 'Encrypted message', chooseFile: 'File', dropFile: 'Drop a file or click to browse',
    encrypt: 'Encrypt', decrypt: 'Decrypt', sign: 'Sign', verify: 'Verify signature',
    message: 'Message to sign', signedMessage: 'Signed message', signedOutput: 'Signed message', result: 'Result', gpgOutput: 'GnuPG output',
    copy: 'Copy', download: 'Download', downloadAs: n => `Download ${n}`,
    starting: 'Starting Linux…', downloading: p => `Downloading the Linux system (first use only)… ${p}%`, working: 'Working with GnuPG…', cancel: 'Cancel',
    doneEncrypt: 'Encrypted.', doneDecrypt: 'Decrypted.', doneSign: 'Signed.', doneVerify: 'The signature is good.', doneGen: 'Key pair generated.',
    cancelled: 'Cancelled.', tooLarge: 'This file is too large for the beta Linux engine on this device.', noOutput: 'GnuPG finished but produced no output.',
    badName: 'Enter a name that does not start with - and has no < > or line breaks.', badEmail: 'Enter a valid email address that does not start with -.', needKey: 'Paste a key first.', needInput: 'Enter text or choose a file first.',
    failedGen: 'GnuPG could not generate the keys.', failedEncrypt: 'GnuPG could not encrypt this.', failedDecrypt: 'GnuPG could not decrypt this. Check the key, the passphrase and the message.',
    failedSign: 'GnuPG could not sign this. Check the key and the passphrase.', failedVerify: 'The signature could not be verified.',
    oneKeyOnly: 'Paste exactly one public key. This block holds more than one, so it is not clear whom to encrypt to.',
    signedText: 'Signed text', signedTextHelp: 'Only this text is covered by the signature. Anything outside the signed block is ignored.',
    oneSignerKey: 'Paste exactly one public key: the key of the person who signed. This block holds more than one.',
    oneSignedBlock: 'Paste exactly one clear-signed message (-----BEGIN PGP SIGNED MESSAGE-----). Other PGP blocks in the text are not allowed, so nothing unsigned can pass as signed.',
    noValidSig: 'No valid signature found.',
  },
  id: {
    intro: 'Buat kunci PGP lalu enkripsi, dekripsi, tanda tangani, dan verifikasi dengan GnuPG yang berjalan di sistem Linux di dalam tab browser Anda. Kunci, passphrase, dan pesan tetap di perangkat Anda.',
    keysNotKept: 'Tidak ada yang disimpan: kunci hanya ada di halaman ini. Unduh kunci Anda sebelum menutup atau memuat ulang tab.',
    tabGen: 'Buat pasangan kunci', tabEncrypt: 'Enkripsi', tabDecrypt: 'Dekripsi', tabSign: 'Tanda tangan', tabVerify: 'Verifikasi',
    name: 'Nama', email: 'Email', passphrase: 'Passphrase', passphraseOptional: 'Passphrase (opsional)',
    passphraseHelp: 'Melindungi kunci rahasia. Kosongkan untuk kunci tanpa passphrase.',
    generate: 'Buat pasangan kunci', generating: 'Membuat kunci dengan GnuPG…', fingerprint: 'Sidik jari', publicKey: 'Kunci publik', secretKey: 'Kunci rahasia',
    secretWarning: 'Jaga kunci rahasia tetap pribadi. Siapa pun yang memilikinya (dan passphrase-nya) bisa membaca pesan untuk Anda dan menandatangani atas nama Anda.',
    downloadPublic: 'Unduh kunci publik', downloadSecret: 'Unduh kunci rahasia',
    recipientKey: 'Kunci publik penerima', recipientHelp: 'Tempel kunci publik (-----BEGIN PGP PUBLIC KEY BLOCK-----) dari orang yang Anda tuju.',
    yourSecretKey: 'Kunci rahasia Anda', secretHelp: 'Tempel kunci rahasia Anda (-----BEGIN PGP PRIVATE KEY BLOCK-----).',
    signerPublicKey: 'Kunci publik penanda tangan',
    modeText: 'Teks', modeFile: 'File', plaintext: 'Pesan', ciphertext: 'Pesan terenkripsi', chooseFile: 'File', dropFile: 'Letakkan file atau klik untuk menelusuri',
    encrypt: 'Enkripsi', decrypt: 'Dekripsi', sign: 'Tanda tangani', verify: 'Verifikasi tanda tangan',
    message: 'Pesan yang ditandatangani', signedMessage: 'Pesan bertanda tangan', signedOutput: 'Pesan bertanda tangan', result: 'Hasil', gpgOutput: 'Keluaran GnuPG',
    copy: 'Salin', download: 'Unduh', downloadAs: n => `Unduh ${n}`,
    starting: 'Menyalakan Linux…', downloading: p => `Mengunduh sistem Linux (hanya pemakaian pertama)… ${p}%`, working: 'Bekerja dengan GnuPG…', cancel: 'Batal',
    doneEncrypt: 'Terenkripsi.', doneDecrypt: 'Terdekripsi.', doneSign: 'Ditandatangani.', doneVerify: 'Tanda tangan valid.', doneGen: 'Pasangan kunci dibuat.',
    cancelled: 'Dibatalkan.', tooLarge: 'File ini terlalu besar untuk mesin Linux beta di perangkat ini.', noOutput: 'GnuPG selesai tetapi tidak menghasilkan keluaran.',
    badName: 'Isi nama yang tidak diawali - dan tanpa < > atau pindah baris.', badEmail: 'Isi alamat email yang valid dan tidak diawali -.', needKey: 'Tempel kunci terlebih dahulu.', needInput: 'Isi teks atau pilih file terlebih dahulu.',
    failedGen: 'GnuPG tidak bisa membuat kunci.', failedEncrypt: 'GnuPG tidak bisa mengenkripsi ini.', failedDecrypt: 'GnuPG tidak bisa mendekripsi ini. Periksa kunci, passphrase, dan pesannya.',
    failedSign: 'GnuPG tidak bisa menandatangani ini. Periksa kunci dan passphrase.', failedVerify: 'Tanda tangan tidak bisa diverifikasi.',
    oneKeyOnly: 'Tempel tepat satu kunci publik. Blok ini berisi lebih dari satu kunci, jadi tidak jelas untuk siapa pesan dienkripsi.',
    signedText: 'Teks yang ditandatangani', signedTextHelp: 'Hanya teks ini yang dicakup tanda tangan. Apa pun di luar blok bertanda tangan diabaikan.',
    oneSignerKey: 'Tempel tepat satu kunci publik, yaitu kunci orang yang menandatangani. Blok ini berisi lebih dari satu kunci.',
    oneSignedBlock: 'Tempel tepat satu pesan clear-signed (-----BEGIN PGP SIGNED MESSAGE-----). Blok PGP lain dalam teks tidak diizinkan, jadi teks tanpa tanda tangan tidak bisa lolos sebagai teks bertanda tangan.',
    noValidSig: 'Tidak ada tanda tangan valid yang ditemukan.',
  },
};
