import { describe, it, expect } from 'vitest';
import {
  sshKeygenArgs, keyBase, validateKey, parseFingerprint, fingerprintArgs, SSH_KEY_TYPES, SSHKEY_COPY,
  MIN_PASSPHRASE, MAX_COMMENT,
} from './sshkey.lib';

const o = { comment: 'me@example.com', passphrase: '' };

describe('sshKeygenArgs', () => {
  it('builds ed25519', () => {
    expect(sshKeygenArgs({ ...o, type: 'ed25519' })).toEqual(['-t', 'ed25519', '-C', 'me@example.com', '-N', '', '-f', 'id_ed25519']);
  });
  it('builds rsa with 4096 bits and the conventional file name', () => {
    expect(sshKeygenArgs({ ...o, type: 'rsa-4096' })).toEqual(['-t', 'rsa', '-b', '4096', '-C', 'me@example.com', '-N', '', '-f', 'id_rsa']);
  });
  it('builds ecdsa without -b (OpenSSH default is the 256-bit curve)', () => {
    expect(sshKeygenArgs({ ...o, type: 'ecdsa' })).toEqual(['-t', 'ecdsa', '-C', 'me@example.com', '-N', '', '-f', 'id_ecdsa']);
  });
  it('puts the passphrase only after -N, as one argument', () => {
    const a = sshKeygenArgs({ type: 'ed25519', comment: 'c', passphrase: 'two words -x' });
    expect(a[a.indexOf('-N') + 1]).toBe('two words -x');
    expect(a.filter(x => x.includes('two words'))).toHaveLength(1);
  });
});

describe('keyBase / fingerprintArgs', () => {
  it('names files like OpenSSH', () => {
    expect(SSH_KEY_TYPES.map(keyBase)).toEqual(['id_ed25519', 'id_rsa', 'id_ecdsa']);
  });
  it('reads the public key file', () => {
    expect(fingerprintArgs('rsa-4096')).toEqual(['-l', '-E', 'sha256', '-f', 'id_rsa.pub']);
  });
});

describe('validateKey', () => {
  it('accepts an empty passphrase and comment', () => {
    expect(validateKey({ comment: '', passphrase: '', confirm: '' })).toEqual({ ok: true, comment: '', unprotected: true });
  });
  it('trims the comment and accepts a 5 character passphrase', () => {
    expect(validateKey({ comment: ' me@example.com ', passphrase: 'abcde', confirm: 'abcde' })).toEqual({ ok: true, comment: 'me@example.com', unprotected: false });
  });
  it('rejects control characters and newlines in the comment', () => {
    for (const comment of ['a\nb', 'a\rb', 'a\tb', 'a\0b', 'a\u007fb']) expect(validateKey({ comment, passphrase: '', confirm: '' })).toEqual({ ok: false, field: 'comment' });
  });
  it('rejects an overlong comment', () => {
    expect(validateKey({ comment: 'x'.repeat(MAX_COMMENT + 1), passphrase: '', confirm: '' })).toEqual({ ok: false, field: 'comment' });
    expect(validateKey({ comment: 'x'.repeat(MAX_COMMENT), passphrase: '', confirm: '' }).ok).toBe(true);
  });
  it('rejects a short passphrase', () => {
    expect(MIN_PASSPHRASE).toBe(5);
    expect(validateKey({ comment: '', passphrase: 'abcd', confirm: 'abcd' })).toEqual({ ok: false, field: 'short' });
  });
  it('rejects a mismatch, even when only the confirmation is filled', () => {
    expect(validateKey({ comment: '', passphrase: 'abcde', confirm: 'abcdf' })).toEqual({ ok: false, field: 'mismatch' });
    expect(validateKey({ comment: '', passphrase: '', confirm: 'abcde' })).toEqual({ ok: false, field: 'mismatch' });
  });
});

describe('parseFingerprint', () => {
  it('reads the SHA256 token', () => {
    expect(parseFingerprint('256 SHA256:PDNcuV+gSfeiqDpCl6jF4PPmUjMOlJXWAyEx+JbH5yI me@example.com (ED25519)\n')).toBe('SHA256:PDNcuV+gSfeiqDpCl6jF4PPmUjMOlJXWAyEx+JbH5yI');
  });
  it('is null for anything else', () => {
    expect(parseFingerprint('')).toBeNull();
    expect(parseFingerprint('no key here')).toBeNull();
  });
});

describe('copy', () => {
  it('has English and Indonesian without "alat"', () => {
    expect(Object.keys(SSHKEY_COPY).sort()).toEqual(['en', 'id']);
    expect(JSON.stringify(SSHKEY_COPY.id, (_, v) => (typeof v === 'function' ? v('x') : v)).toLowerCase()).not.toMatch(/\balat\b/);
  });
});
