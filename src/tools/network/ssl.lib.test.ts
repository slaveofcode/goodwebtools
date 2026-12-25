import { describe, it, expect } from 'vitest';
import { normalizeHost, issuerLabel, hostMatches, currentCert, daysLeft, certWarnings, parseSslAnswer, type CtCert } from './ssl.lib';

const NOW = new Date('2026-12-25T00:00:00Z');
const cert = (o: Partial<CtCert>): CtCert => ({
  id: 1, issuer: "C=US, O=Let's Encrypt, CN=R11", commonName: 'example.com', sans: ['example.com', 'www.example.com'],
  notBefore: '2026-11-01T00:00:00Z', notAfter: '2027-01-30T23:59:59Z', serial: 'aa', loggedAt: null, ...o,
});

describe('normalizeHost', () => {
  it('takes a host out of a pasted URL and punycodes IDN', () => {
    expect(normalizeHost('https://WWW.Example.com:8443/a?b')).toEqual({ ok: true, host: 'www.example.com' });
    expect(normalizeHost('bücher.de')).toEqual({ ok: true, host: 'xn--bcher-kva.de' });
  });
  it('rejects IPs, single labels, underscores and junk', () => {
    expect(normalizeHost('')).toEqual({ ok: false, error: 'empty' });
    expect(normalizeHost('192.168.1.1')).toEqual({ ok: false, error: 'ip' });
    expect(normalizeHost('::1')).toEqual({ ok: false, error: 'ip' });
    expect(normalizeHost('localhost')).toEqual({ ok: false, error: 'invalid' });
    expect(normalizeHost('_dmarc.example.com')).toEqual({ ok: false, error: 'invalid' });
    expect(normalizeHost('not a host')).toEqual({ ok: false, error: 'invalid' });
  });
});

describe('issuerLabel', () => {
  it('shows organisation and CN, including quoted commas', () => {
    expect(issuerLabel("C=US, O=Let's Encrypt, CN=R11")).toBe("Let's Encrypt (R11)");
    expect(issuerLabel('C=US, O="DigiCert, Inc.", CN=DigiCert Global G2 TLS RSA SHA256 2020 CA1')).toBe('DigiCert, Inc. (DigiCert Global G2 TLS RSA SHA256 2020 CA1)');
    expect(issuerLabel('CN=Only CN')).toBe('Only CN');
    expect(issuerLabel('')).toBe('');
  });
});

describe('hostMatches', () => {
  it('matches exact names and one-label wildcards', () => {
    expect(hostMatches(['example.com'], 'EXAMPLE.com')).toBe(true);
    expect(hostMatches(['*.example.com'], 'www.example.com')).toBe(true);
    expect(hostMatches(['*.example.com'], 'a.b.example.com')).toBe(false);
    expect(hostMatches(['*.example.com'], 'example.com')).toBe(false);
    expect(hostMatches([], 'example.com')).toBe(false);
  });
});

describe('currentCert and warnings', () => {
  const certs = [
    cert({ serial: 'future', notBefore: '2027-01-01T00:00:00Z', notAfter: '2027-04-01T00:00:00Z' }),
    cert({ serial: 'new', notBefore: '2026-12-01T00:00:00Z', notAfter: '2027-03-01T00:00:00Z' }),
    cert({ serial: 'other', sans: ['api.example.com'], notBefore: '2026-12-20T00:00:00Z', notAfter: '2027-03-20T00:00:00Z' }),
    cert({ serial: 'old', notBefore: '2026-06-01T00:00:00Z', notAfter: '2026-09-01T00:00:00Z' }),
  ];
  it('picks the newest certificate valid now that covers the host', () => {
    expect(currentCert(certs, 'www.example.com', NOW)?.serial).toBe('new');
  });
  it('falls back to the newest valid one, then null', () => {
    expect(currentCert(certs, 'api.example.com', NOW)?.serial).toBe('other');
    expect(currentCert([certs[3]], 'example.com', NOW)).toBeNull();
  });
  it('counts days left', () => {
    expect(daysLeft('2027-01-04T00:00:00Z', NOW)).toBe(10);
    expect(daysLeft('2026-12-24T00:00:00Z', NOW)).toBe(-1);
  });
  it('warns about expiry, soon expiry, not-yet-valid and a host not in the SANs', () => {
    expect(certWarnings(cert({}), 'example.com', NOW)).toEqual([]);
    expect(certWarnings(cert({ notAfter: '2027-01-10T00:00:00Z' }), 'example.com', NOW)).toEqual(['expires-soon']);
    expect(certWarnings(cert({ notAfter: '2026-12-01T00:00:00Z' }), 'example.com', NOW)).toEqual(['expired']);
    expect(certWarnings(cert({ notBefore: '2027-01-01T00:00:00Z' }), 'example.com', NOW)).toEqual(['not-yet-valid']);
    expect(certWarnings(cert({}), 'shop.example.com', NOW)).toEqual(['host-mismatch']);
    expect(certWarnings(cert({}), null, NOW)).toEqual([]);
  });
});

describe('parseSslAnswer', () => {
  it('accepts the /api/ssl body and rejects others', () => {
    const body = { host: 'example.com', checkedAt: '2026-12-25T00:00:00Z', live: { ok: true, status: 200 }, ct: { status: 'ok', certs: [cert({})], total: 1, truncated: false } };
    expect(parseSslAnswer(body)?.ct.status).toBe('ok');
    expect(parseSslAnswer({ host: 'x', live: {}, ct: { status: 'unavailable', reason: 'timeout' } })?.ct).toEqual({ status: 'unavailable', reason: 'timeout' });
    expect(parseSslAnswer({ error: 'invalid-host' })).toBeNull();
    expect(parseSslAnswer(null)).toBeNull();
  });
});
