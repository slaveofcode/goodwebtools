import { describe, it, expect } from 'vitest';
import { GPG_SCRIPT, GPG_HOME, gpgArgs, gpgRunArgs, gpgUid, decryptedName, encryptedName, GPG_COPY, GPG_EXIT_MANY_KEYS } from './gpg.lib';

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
  it('verifies with --decrypt so only the signed content comes back', () => {
    expect(GPG_SCRIPT).toContain('--output verified.txt --decrypt signed.asc');
    expect(GPG_SCRIPT).not.toContain('--verify');
  });
  it('has the new copy in both languages', () => {
    for (const l of ['en', 'id'] as const) {
      expect(GPG_COPY[l].oneKeyOnly).toBeTruthy();
      expect(GPG_COPY[l].signedText).toBeTruthy();
      expect(GPG_COPY[l].signedTextHelp).toBeTruthy();
    }
  });
});
