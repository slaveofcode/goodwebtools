import { describe, it, expect } from 'vitest';
import {
  csrArgs, selfSignedArgs, decodeArgs, detectPemKind, looksLikePem, cleanStderr, validateRequest, OPENSSL_COPY, KEY_TYPES,
  type RequestOpts,
} from './openssl.lib';

const base: RequestOpts = { cn: 'example.com', sans: [], key: 'ec-p256' };
const reject = (o: Partial<RequestOpts>, field: string) => {
  const r = validateRequest({ ...base, ...o });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.field).toBe(field);
};

describe('validateRequest', () => {
  it('accepts hostnames, wildcards and IPs', () => {
    expect(validateRequest({ ...base, cn: '*.example.com', sans: ['www.example.com', '192.0.2.10', '2001:db8::1'] }).ok).toBe(true);
  });
  it('rejects subject injection in CN', () => {
    for (const cn of ['a/O=evil', 'a=b', 'a+b', 'a\\b', 'a,b', 'a:b', '', ' ', '-x', 'a b', 'a\nb', '.example.com', 'exa*mple.com', '*example.com', 'a..b']) reject({ cn }, 'cn');
  });
  it('rejects SAN injection', () => {
    for (const s of ['a.com,DNS:evil.com', 'DNS:evil.com', 'a.com:x', '-a.com', 'a/b', 'a b']) reject({ sans: [s] }, 'san');
  });
  it('rejects bad org', () => {
    for (const org of ['a/b', 'a=b', 'a+b', 'a\\b', 'a\nb', 'a\0b', '-Org']) reject({ org }, 'org');
  });
  it('accepts plain org text with a comma and a period', () => {
    expect(validateRequest({ ...base, org: 'Example Corp, Inc.' }).ok).toBe(true);
  });
  it('passes non-ASCII org text through with -utf8 so it is not double-encoded', () => {
    const a = csrArgs({ ...base, org: 'Café Ünï' });
    expect(a).toContain('-utf8');
    expect(a[a.indexOf('-subj') + 1]).toBe('/CN=example.com/O=Café Ünï');
  });
  it('requires a 2-letter country or empty', () => {
    for (const country of ['I', 'IDN', 'I1', '1D', 'é', '-D']) reject({ country }, 'country');
    expect(validateRequest({ ...base, country: 'ID' }).ok).toBe(true);
    expect(validateRequest({ ...base, country: '' }).ok).toBe(true);
  });
  it('rejects a bad key type and day count', () => {
    reject({ key: 'dsa' as never }, 'key');
    expect(validateRequest({ ...base, days: 0 }).ok).toBe(false);
    expect(validateRequest({ ...base, days: 3651 }).ok).toBe(false);
    expect(validateRequest({ ...base, days: 1.5 }).ok).toBe(false);
    expect(validateRequest({ ...base, days: 3650 }).ok).toBe(true);
  });
});

describe('csrArgs', () => {
  it('builds a CSR with an EC key and the CN as the first SAN', () => {
    expect(csrArgs(base)).toEqual([
      'req', '-new', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-noenc', '-utf8',
      '-keyout', 'key.pem', '-out', 'req.csr', '-subj', '/CN=example.com',
      '-addext', 'subjectAltName=DNS:example.com',
    ]);
  });
  it('maps key types', () => {
    expect(csrArgs({ ...base, key: 'rsa-2048' })).toContain('rsa:2048');
    expect(csrArgs({ ...base, key: 'rsa-4096' })).toContain('rsa:4096');
    expect(KEY_TYPES).toEqual(['ec-p256', 'rsa-2048', 'rsa-4096']);
  });
  it('emits IP: for addresses, DNS: otherwise, de-duplicated', () => {
    const a = csrArgs({ ...base, sans: ['example.com', 'www.example.com', '192.0.2.10', '2001:db8::1'] });
    expect(a[a.indexOf('-addext') + 1]).toBe('subjectAltName=DNS:example.com,DNS:www.example.com,IP:192.0.2.10,IP:2001:db8::1');
  });
  it('adds org and country to the subject', () => {
    const a = csrArgs({ ...base, org: ' Example Corp ', country: 'id' });
    expect(a[a.indexOf('-subj') + 1]).toBe('/CN=example.com/O=Example Corp/C=ID');
  });
  it('an IP as CN gets an IP SAN', () => {
    const a = csrArgs({ ...base, cn: '192.0.2.1' });
    expect(a[a.indexOf('-addext') + 1]).toBe('subjectAltName=IP:192.0.2.1');
  });
  it('throws on invalid input instead of building arguments', () => {
    expect(() => csrArgs({ ...base, cn: 'a/O=evil' })).toThrow();
  });
});

describe('selfSignedArgs', () => {
  it('adds -x509 and the validity', () => {
    const a = selfSignedArgs({ ...base, days: 90 });
    expect(a.slice(0, 3)).toEqual(['req', '-x509', '-new']);
    expect(a[a.indexOf('-days') + 1]).toBe('90');
    expect(a).toContain('-out'); expect(a[a.indexOf('-out') + 1]).toBe('cert.pem');
    expect(a).not.toContain('req.csr');
  });
  it('issues a server leaf, not a CA, with key usage that fits the key type', () => {
    const ext = (k: RequestOpts['key']) => selfSignedArgs({ ...base, key: k }).flatMap((a, i, all) => (all[i - 1] === '-addext' ? [a] : []));
    expect(ext('ec-p256')).toEqual(['subjectAltName=DNS:example.com', 'basicConstraints=critical,CA:FALSE', 'extendedKeyUsage=serverAuth', 'keyUsage=critical,digitalSignature']);
    for (const k of ['rsa-2048', 'rsa-4096'] as const) expect(ext(k)).toContain('keyUsage=critical,digitalSignature,keyEncipherment');
    expect(JSON.stringify(selfSignedArgs(base))).not.toContain('CA:TRUE');
  });
  it('the CSR path carries no leaf extensions', () => {
    const a = csrArgs(base).join(' ');
    expect(a).not.toMatch(/basicConstraints|extendedKeyUsage|keyUsage/);
  });
  it('defaults to 365 days and rejects out of range', () => {
    expect(selfSignedArgs(base)).toContain('365');
    expect(() => selfSignedArgs({ ...base, days: 0 })).toThrow();
  });
});

describe('decodeArgs / detectPemKind', () => {
  it('decodes a certificate or CSR from a named file', () => {
    expect(decodeArgs('cert', 'in.pem')).toEqual(['x509', '-noout', '-text', '-in', 'in.pem']);
    expect(decodeArgs('csr', 'in.pem')).toEqual(['req', '-noout', '-text', '-in', 'in.pem']);
    expect(decodeArgs('cert', 'in.der', true)).toEqual(['x509', '-noout', '-text', '-inform', 'DER', '-in', 'in.der']);
  });
  it('detects the kind from the PEM header', () => {
    expect(detectPemKind('-----BEGIN CERTIFICATE-----\nx')).toBe('cert');
    expect(detectPemKind('-----BEGIN TRUSTED CERTIFICATE-----\nx')).toBe('cert');
    expect(detectPemKind('\n -----BEGIN CERTIFICATE REQUEST-----\nx')).toBe('csr');
    expect(detectPemKind('-----BEGIN NEW CERTIFICATE REQUEST-----\nx')).toBe('csr');
    expect(detectPemKind('-----BEGIN PRIVATE KEY-----\nx')).toBeNull();
    expect(detectPemKind('hello')).toBeNull();
  });
});

describe('OPENSSL_COPY', () => {
  it('has the same keys in EN and ID and never uses "alat"', () => {
    expect(Object.keys(OPENSSL_COPY.id).sort()).toEqual(Object.keys(OPENSSL_COPY.en).sort());
    expect(JSON.stringify(Object.values(OPENSSL_COPY.id).map(v => typeof v === 'function' ? v(1) : v))).not.toMatch(/\balat\b/i);
  });
});

describe('looksLikePem / cleanStderr', () => {
  it('tells PEM from DER', () => {
    expect(looksLikePem(new TextEncoder().encode('\n-----BEGIN CERTIFICATE-----\n'))).toBe(true);
    expect(looksLikePem(new Uint8Array([0x30, 0x82, 0x03, 0x1a]))).toBe(false);
  });
  it('drops key-generation progress lines but keeps messages', () => {
    expect(cleanStderr('.+++*..\n..+*\nCould not read\n+.\n')).toBe('Could not read');
  });
});
