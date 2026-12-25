import { describe, it, expect, vi } from 'vitest';
import {
  normalizeDomain, ptrName, dohUrl, parseDoh, answerKey, queryDoh, formatTtl, propagationTargets, RECORD_TYPES, ECS_REGIONS,
} from './dns.lib';

describe('normalizeDomain', () => {
  it('cleans pasted URLs and trailing dots', () => {
    expect(normalizeDomain('  https://Example.COM/path?q=1 ')).toEqual({ ok: true, kind: 'domain', name: 'example.com' });
    expect(normalizeDomain('example.com.')).toEqual({ ok: true, kind: 'domain', name: 'example.com' });
    expect(normalizeDomain('www.example.com:8443')).toEqual({ ok: true, kind: 'domain', name: 'www.example.com' });
  });
  it('turns IDN into punycode', () => {
    expect(normalizeDomain('bücher.de')).toEqual({ ok: true, kind: 'domain', name: 'xn--bcher-kva.de' });
  });
  it('allows service labels with underscores', () => {
    expect(normalizeDomain('_dmarc.example.com')).toMatchObject({ ok: true, name: '_dmarc.example.com' });
    expect(normalizeDomain('_sip._tcp.example.com')).toMatchObject({ ok: true, name: '_sip._tcp.example.com' });
  });
  it('recognises IP addresses for reverse lookups', () => {
    expect(normalizeDomain('8.8.8.8')).toEqual({ ok: true, kind: 'ip', name: '8.8.8.8' });
    expect(normalizeDomain('2001:4860:4860::8888')).toEqual({ ok: true, kind: 'ip', name: '2001:4860:4860::8888' });
  });
  it('rejects junk', () => {
    expect(normalizeDomain('')).toEqual({ ok: false, error: 'empty' });
    expect(normalizeDomain('exa mple.com')).toEqual({ ok: false, error: 'invalid' });
    expect(normalizeDomain('-bad.com')).toEqual({ ok: false, error: 'invalid' });
    expect(normalizeDomain('a'.repeat(64) + '.com')).toEqual({ ok: false, error: 'invalid' });
    expect(normalizeDomain('999.1.1.1')).toEqual({ ok: false, error: 'invalid' });
  });
});

describe('ptrName', () => {
  it('reverses IPv4 into in-addr.arpa', () => {
    expect(ptrName('8.8.4.4')).toBe('4.4.8.8.in-addr.arpa');
  });
  it('expands IPv6 into ip6.arpa nibbles', () => {
    expect(ptrName('2001:db8::1')).toBe('1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa');
  });
  it('returns null for non-IPs', () => {
    expect(ptrName('example.com')).toBeNull();
  });
});

describe('dohUrl', () => {
  it('builds the Cloudflare and Google JSON API URLs', () => {
    expect(dohUrl('cloudflare', 'example.com', 'MX')).toBe('https://cloudflare-dns.com/dns-query?name=example.com&type=MX');
    expect(dohUrl('google', 'example.com', 'A')).toBe('https://dns.google/resolve?name=example.com&type=A');
    expect(dohUrl('google', 'example.com', 'A', '36.80.0.0/24')).toBe('https://dns.google/resolve?name=example.com&type=A&edns_client_subnet=36.80.0.0%2F24');
  });
  it('knows every record type the page offers', () => {
    expect(Object.keys(RECORD_TYPES)).toEqual(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'CAA', 'SRV', 'PTR']);
    expect(ECS_REGIONS.some(r => r.id === 'id')).toBe(true);
  });
});

const GOOGLE_A = {
  Status: 0, AD: true,
  Question: [{ name: 'www.example.com.', type: 1 }],
  Answer: [
    { name: 'www.example.com.', type: 5, TTL: 300, data: 'example.com.' },
    { name: 'example.com.', type: 1, TTL: 120, data: '93.184.216.34' },
    { name: 'example.com.', type: 1, TTL: 120, data: '93.184.216.35' },
  ],
  edns_client_subnet: '36.80.0.0/20',
};

describe('parseDoh', () => {
  it('reads status, answers with type names and TTLs, DNSSEC and ECS', () => {
    const r = parseDoh(GOOGLE_A)!;
    expect(r.rcode).toBe('NOERROR');
    expect(r.dnssec).toBe(true);
    expect(r.ecs).toBe('36.80.0.0/20');
    expect(r.answers).toHaveLength(3);
    expect(r.answers[0]).toEqual({ name: 'www.example.com', type: 'CNAME', ttl: 300, data: 'example.com.' });
    expect(r.answers[1].type).toBe('A');
  });
  it('names NXDOMAIN and keeps the SOA authority', () => {
    const r = parseDoh({ Status: 3, Authority: [{ name: 'example.com.', type: 6, TTL: 1800, data: 'ns. host. 1 2 3 4 5' }] })!;
    expect(r.rcode).toBe('NXDOMAIN');
    expect(r.answers).toEqual([]);
    expect(r.authority[0].type).toBe('SOA');
  });
  it('rejects non-DoH bodies', () => {
    expect(parseDoh(null)).toBeNull();
    expect(parseDoh({ foo: 1 })).toBeNull();
  });
});

describe('answerKey', () => {
  it('compares only the asked type, order and case insensitive', () => {
    const a = parseDoh(GOOGLE_A)!;
    const b = parseDoh({ Status: 0, Answer: [{ name: 'example.com.', type: 1, TTL: 5, data: '93.184.216.35' }, { name: 'example.com.', type: 1, TTL: 5, data: '93.184.216.34' }] })!;
    expect(answerKey(a, 'A')).toBe(answerKey(b, 'A'));
    const mx1 = parseDoh({ Status: 0, Answer: [{ name: 'x.', type: 15, TTL: 1, data: '10 Mail.X.com.' }] })!;
    const mx2 = parseDoh({ Status: 0, Answer: [{ name: 'x.', type: 15, TTL: 1, data: '10 mail.x.com.' }] })!;
    expect(answerKey(mx1, 'MX')).toBe(answerKey(mx2, 'MX'));
  });
  it('keeps TXT case and folds the rcode into the key', () => {
    const t1 = parseDoh({ Status: 0, Answer: [{ name: 'x.', type: 16, TTL: 1, data: '"v=spf1 -all"' }] })!;
    const t2 = parseDoh({ Status: 0, Answer: [{ name: 'x.', type: 16, TTL: 1, data: 'v=spf1 -all' }] })!;
    expect(answerKey(t1, 'TXT')).toBe(answerKey(t2, 'TXT'));
    expect(answerKey(parseDoh({ Status: 3 })!, 'A')).toBe('NXDOMAIN');
    expect(answerKey(parseDoh({ Status: 0 })!, 'A')).toBe('NOERROR:');
  });
});

describe('queryDoh', () => {
  it('asks with the dns-json accept header and parses the answer', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(GOOGLE_A)));
    const r = await queryDoh('https://dns.google/resolve?name=a&type=A', f as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    expect((f.mock.calls[0] as unknown[])[1]).toMatchObject({ headers: { accept: 'application/dns-json' } });
  });
  it('reports HTTP errors, bad bodies and timeouts', async () => {
    expect(await queryDoh('u', (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).toEqual({ ok: false, error: 'http' });
    expect(await queryDoh('u', (async () => new Response('nope')) as unknown as typeof fetch)).toEqual({ ok: false, error: 'bad' });
    const hang = ((_u: string, init: RequestInit) => new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(new DOMException('t', 'AbortError'))))) as unknown as typeof fetch;
    expect(await queryDoh('u', hang, 20)).toEqual({ ok: false, error: 'timeout' });
    expect(await queryDoh('u', (async () => { throw new TypeError('net'); }) as unknown as typeof fetch)).toEqual({ ok: false, error: 'network' });
  });
});

describe('formatTtl and targets', () => {
  it('formats TTLs compactly', () => {
    expect(formatTtl(45)).toBe('45s');
    expect(formatTtl(300)).toBe('5m');
    expect(formatTtl(3600)).toBe('1h');
    expect(formatTtl(5400)).toBe('1h 30m');
    expect(formatTtl(86400)).toBe('1d');
  });
  it('lists both resolvers and the Google subnet variants', () => {
    const t = propagationTargets('example.com', 'A');
    expect(t[0]).toMatchObject({ id: 'cloudflare', url: dohUrl('cloudflare', 'example.com', 'A') });
    expect(t[1]).toMatchObject({ id: 'google' });
    expect(t.slice(2).every(x => x.url.includes('edns_client_subnet='))).toBe(true);
    expect(t).toHaveLength(2 + ECS_REGIONS.length);
  });
});
