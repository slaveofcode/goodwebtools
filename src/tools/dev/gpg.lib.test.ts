import { describe, it, expect } from 'vitest';
import { GPG_SCRIPT, GPG_HOME, gpgArgs, gpgRunArgs, gpgUid, decryptedName, encryptedName, GPG_COPY, GPG_EXIT_MANY_KEYS, GPG_EXIT_NO_VALID_SIG, GPG_EXIT_NOT_CLEARSIGNED, gpgVerifyStatus } from './gpg.lib';

const BASE = ['--batch', '--yes', '--homedir', GPG_HOME, '--pinentry-mode', 'loopback'];

describe('gpgArgs', () => {
  it('always starts with the non-interactive, loopback base', () => {
    for (const op of ['gen', 'encrypt', 'decrypt', 'sign', 'verify'] as const) {
      expect(gpgArgs(op, {}).slice(0, BASE.length)).toEqual(BASE);
    }
  });
  it('reads the passphrase from a file for the ops that unlock a secret key', () => {
    for (const op of ['gen', 'decrypt', 'sign'] as const) expect(gpgArgs(op, {})).toContain('--passphrase-file');
    for (const op of ['encrypt', 'verify'] as const) expect(gpgArgs(op, {})).not.toContain('--passphrase-file');
  });
  it('encrypts to a pasted key without a trust prompt, armored only on request', () => {
    expect(gpgArgs('encrypt', { armor: true })).toEqual([...BASE, '--trust-model', 'always', '--armor']);
    expect(gpgArgs('encrypt', {})).toEqual([...BASE, '--trust-model', 'always']);
  });
  it('never puts user text in the arguments', () => {
    expect(gpgArgs('gen', {}).join(' ')).not.toMatch(/@|<|>/);
  });
});

describe('gpgRunArgs', () => {
  it('runs the shipped script with the operation first', () => {
    expect(gpgRunArgs('sign', {})).toEqual(['gpg.sh', 'sign', ...gpgArgs('sign', {})]);
  });
});

describe('GPG_SCRIPT', () => {
  it('uses a fresh homedir, quick-gen/add-key with the planned algorithms and stops the agent', () => {
    expect(GPG_SCRIPT).toContain(GPG_HOME);
    expect(GPG_SCRIPT).toContain('--quick-gen-key -- "$uid" ed25519 sign,cert');
    expect(GPG_SCRIPT).toContain('--quick-add-key "$fpr" cv25519 encr');
    expect(GPG_SCRIPT).toContain('gpgconf --homedir');
    expect(GPG_SCRIPT).toContain('--kill all');
  });
  it('has no eval and no user value interpolation', () => {
    expect(GPG_SCRIPT).not.toMatch(/\beval\b/);
    expect(GPG_SCRIPT).not.toContain('${');
  });
});

describe('gpgUid', () => {
  it('joins name and email', () => {
    expect(gpgUid(' Ada Lovelace ', ' ada@example.com ')).toEqual({ ok: true, uid: 'Ada Lovelace <ada@example.com>' });
  });
  it('requires a name and a plausible email', () => {
    expect(gpgUid('', 'a@example.com').ok).toBe(false);
    expect(gpgUid('Ada', 'nope').ok).toBe(false);
    expect(gpgUid('Ada', 'a b@example.com').ok).toBe(false);
  });
  it('rejects angle brackets and line breaks in the name', () => {
    expect(gpgUid('Ada <x>', 'a@example.com').ok).toBe(false);
    expect(gpgUid('Ada\nLovelace', 'a@example.com').ok).toBe(false);
  });
});

describe('gpgUid option-like values', () => {
  it('rejects a name or email that starts with a dash', () => {
    expect(gpgUid('--homedir=/x foo', 'a@example.com')).toEqual({ ok: false, reason: 'name' });
    expect(gpgUid(' -Ada', 'a@example.com').ok).toBe(false);
    expect(gpgUid('Ada', '-a@example.com')).toEqual({ ok: false, reason: 'email' });
  });
  it('puts -- before the uid and wipes the keyring on exit and signals', () => {
    expect(GPG_SCRIPT).toContain('--quick-gen-key -- "$uid"');
    expect(GPG_SCRIPT).toContain('trap cleanup EXIT');
    expect(GPG_SCRIPT).toMatch(/trap '.*' INT TERM HUP/);
  });
});

describe('file names', () => {
  it('adds .gpg when encrypting a file and strips it when decrypting', () => {
    expect(encryptedName('report.pdf')).toBe('report.pdf.gpg');
    expect(decryptedName('report.pdf.gpg')).toBe('report.pdf');
    expect(decryptedName('x.asc')).toBe('x');
    expect(decryptedName('x.pgp')).toBe('x');
    expect(decryptedName('blob')).toBe('blob.decrypted');
    expect(decryptedName('.gpg')).toBe('file.decrypted');
  });
});

describe('GPG_COPY', () => {
  it('has the same keys in EN and ID and never says "alat"', () => {
    expect(Object.keys(GPG_COPY.id).sort()).toEqual(Object.keys(GPG_COPY.en).sort());
    expect(JSON.stringify(GPG_COPY.id).toLowerCase()).not.toMatch(/\balat\b/);
  });
});

describe('GPG_SCRIPT safety checks', () => {
  it('refuses a public key block with more than one key', () => {
    expect(GPG_SCRIPT).toContain(`$1=="pub"{n++}`);
    expect(GPG_SCRIPT).toContain(`return ${GPG_EXIT_MANY_KEYS}`);
  });
  it('verify needs one clear-signed block, one key and a good status from --decrypt and --verify', () => {
    expect(GPG_SCRIPT).toContain('"2|-----BEGIN PGP SIGNED MESSAGE-----|-----BEGIN PGP SIGNATURE-----"');
    expect(GPG_SCRIPT).toContain(`return ${GPG_EXIT_NOT_CLEARSIGNED}`);
    expect(GPG_SCRIPT).toContain('--status-file status.txt --output verified.txt --decrypt signed.asc');
    expect(GPG_SCRIPT).toContain('goodsig status.txt ||');
    expect(GPG_SCRIPT).toContain('--status-file vstatus.txt --verify signed.asc');
    expect(GPG_SCRIPT).toContain('goodsig vstatus.txt ||');
    expect(GPG_SCRIPT).toContain(`return ${GPG_EXIT_NO_VALID_SIG}`);
    const verify = GPG_SCRIPT.slice(GPG_SCRIPT.indexOf('    verify)'), GPG_SCRIPT.indexOf('    *)'));
    expect(verify).toContain(`$1=="pub"{n++}`);
    expect(verify).toContain(`return ${GPG_EXIT_MANY_KEYS}`);
  });
  it('the script and the page rule out the same status keywords', () => {
    for (const k of ['BADSIG', 'ERRSIG', 'NO_PUBKEY', 'EXPSIG', 'EXPKEYSIG', 'REVKEYSIG', 'BADARMOR', 'NODATA', 'UNEXPECTED', 'BEGIN_DECRYPTION', 'DECRYPTION_FAILED', 'ENC_TO', 'FAILURE']) {
      expect(GPG_SCRIPT).toMatch(new RegExp(`[(|]${k}[|)]`));
      expect(gpgVerifyStatus(`${GOOD}[GNUPG:] ${k} x\n`).ok).toBe(false);
    }
  });
  it('has the new copy in both languages', () => {
    for (const l of ['en', 'id'] as const) {
      expect(GPG_COPY[l].oneKeyOnly).toBeTruthy();
      expect(GPG_COPY[l].signedText).toBeTruthy();
      expect(GPG_COPY[l].signedTextHelp).toBeTruthy();
      expect(GPG_COPY[l].oneSignerKey).toBeTruthy();
      expect(GPG_COPY[l].oneSignedBlock).toBeTruthy();
      expect(GPG_COPY[l].noValidSig).toBeTruthy();
    }
  });
});

// Status logs captured from GnuPG 2.4.4 (`--status-file`, `--decrypt`, only the signer's key).
const GOOD = `[GNUPG:] NEWSIG
[GNUPG:] KEY_CONSIDERED 04A83A04A6EBE978AE83843447186D72C5F04691 0
[GNUPG:] SIG_ID 93ghoCZXzX4V8sgT7XxoDggT0UY 2026-12-08 1796764339
[GNUPG:] GOODSIG 47186D72C5F04691 Alice <alice@example.com>
[GNUPG:] VALIDSIG 04A83A04A6EBE978AE83843447186D72C5F04691 2026-12-08 1796764339 0 4 0 22 10 01 04A83A04A6EBE978AE83843447186D72C5F04691
[GNUPG:] TRUST_UNDEFINED 0 pgp
[GNUPG:] PLAINTEXT 74 0
`;

describe('gpgVerifyStatus', () => {
  it('accepts exactly one good, valid signature and names the signer', () => {
    expect(gpgVerifyStatus(GOOD)).toEqual({ ok: true, signer: 'Alice <alice@example.com>' });
    expect(gpgVerifyStatus(GOOD.replace(/\n/g, '\r\n')).ok).toBe(true);
  });
  it('rejects unsigned literal data (gpg --store -a), which --decrypt passes with exit 0', () => {
    expect(gpgVerifyStatus('[GNUPG:] PLAINTEXT 62 1796764339 \n[GNUPG:] PLAINTEXT_LENGTH 22\n').ok).toBe(false);
    expect(gpgVerifyStatus('').ok).toBe(false);
  });
  it('rejects a forged unsigned block ahead of a signed one (two plaintexts)', () => {
    expect(gpgVerifyStatus(`[GNUPG:] PLAINTEXT 62 0 \n${GOOD}`).ok).toBe(false);
  });
  it('rejects a bad signature, a missing key and more than one signature', () => {
    expect(gpgVerifyStatus('[GNUPG:] NEWSIG\n[GNUPG:] BADSIG 47186D72C5F04691 Alice <alice@example.com>\n').ok).toBe(false);
    expect(gpgVerifyStatus('[GNUPG:] NEWSIG\n[GNUPG:] ERRSIG 47186D72C5F04691 22 10 01 1796764339 9 -\n[GNUPG:] NO_PUBKEY 47186D72C5F04691\n').ok).toBe(false);
    expect(gpgVerifyStatus(GOOD + GOOD).ok).toBe(false);
    expect(gpgVerifyStatus(GOOD.replace(/^\[GNUPG:\] VALIDSIG.*\n/m, '')).ok).toBe(false);
  });
  it('ignores lines that are not status lines', () => {
    expect(gpgVerifyStatus(`gpg: GOODSIG pretend\n${GOOD}`).ok).toBe(true);
    expect(gpgVerifyStatus('GOODSIG x\nVALIDSIG y\n').ok).toBe(false);
  });
});
