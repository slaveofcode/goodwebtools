// DNS Lookup & Propagation: input checks, DNS-over-HTTPS (JSON API) query URLs and
// answer parsing. The browser asks Cloudflare (cloudflare-dns.com) and Google
// (dns.google) directly; nothing goes through this site's server.
import { expandIPv6 } from './myip.lib';

export const RECORD_TYPES = {
  A: 1, AAAA: 28, CNAME: 5, MX: 15, TXT: 16, NS: 2, SOA: 6, CAA: 257, SRV: 33, PTR: 12,
} as const;
export type RecordType = keyof typeof RECORD_TYPES;
const TYPE_NAMES: Record<number, string> = {
  ...Object.fromEntries(Object.entries(RECORD_TYPES).map(([k, v]) => [v, k])),
  39: 'DNAME', 43: 'DS', 46: 'RRSIG', 47: 'NSEC', 48: 'DNSKEY', 64: 'SVCB', 65: 'HTTPS',
};
const RCODES = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'];

export type Resolver = 'cloudflare' | 'google';

/** Google honours EDNS client subnet, so these show what a resolver near each place gets. */
export const ECS_REGIONS = [
  { id: 'id', en: 'Indonesia', idn: 'Indonesia', subnet: '36.80.0.0/24' },
  { id: 'sg', en: 'Singapore', idn: 'Singapura', subnet: '116.14.0.0/24' },
  { id: 'jp', en: 'Japan', idn: 'Jepang', subnet: '126.0.0.0/24' },
  { id: 'au', en: 'Australia', idn: 'Australia', subnet: '1.120.0.0/24' },
  { id: 'de', en: 'Germany', idn: 'Jerman', subnet: '79.192.0.0/24' },
  { id: 'us', en: 'United States', idn: 'Amerika Serikat', subnet: '73.0.0.0/24' },
] as const;

export type Normalized =
  | { ok: true; kind: 'domain' | 'ip'; name: string }
  | { ok: false; error: 'empty' | 'invalid' };

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const isIPv4 = (s: string) => { const m = IPV4.exec(s); return !!m && m.slice(1).every(x => Number(x) <= 255); };
const LABEL = /^(?!-)[a-z0-9_-]{1,63}(?<!-)$/;

export function normalizeDomain(input: string): Normalized {
  let s = input.trim();
  if (!s) return { ok: false, error: 'empty' };
  const bare = s.replace(/^\[|\]$/g, '');
  if (isIPv4(bare)) return { ok: true, kind: 'ip', name: bare };
  if (bare.includes(':') && !bare.includes('/') && expandIPv6(bare)) return { ok: true, kind: 'ip', name: bare.toLowerCase() };
  if (/\s/.test(s)) return { ok: false, error: 'invalid' };
  // Pasted URLs and host:port: let the URL parser pull the host out (it also turns IDN into punycode).
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'http://' + s;
  let host: string;
  try { host = new URL(s).hostname; } catch { return { ok: false, error: 'invalid' }; }
  host = host.replace(/\.$/, '').toLowerCase();
  if (!host || host.length > 253 || IPV4.test(host) || /^\d+$/.test(host.split('.').pop() ?? '')) return { ok: false, error: 'invalid' };
  // The URL parser lets through labels DNS can't carry (e.g. longer than 63 characters).
  if (!host.split('.').every(l => LABEL.test(l))) return { ok: false, error: 'invalid' };
  return { ok: true, kind: 'domain', name: host };
}

/** The reverse-DNS (PTR) name for an IP address, or null. */
export function ptrName(ip: string): string | null {
  if (isIPv4(ip)) return ip.split('.').reverse().join('.') + '.in-addr.arpa';
  const full = expandIPv6(ip);
  if (!full) return null;
  return full.replace(/:/g, '').split('').reverse().join('.') + '.ip6.arpa';
}

export function dohUrl(resolver: Resolver, name: string, type: RecordType, ecs?: string): string {
  const q = new URLSearchParams({ name, type });
  if (ecs) q.set('edns_client_subnet', ecs);
  return (resolver === 'cloudflare' ? 'https://cloudflare-dns.com/dns-query?' : 'https://dns.google/resolve?') + q.toString();
}

export interface DnsRecord { name: string; type: string; ttl: number; data: string }
export interface DnsAnswer { rcode: string; answers: DnsRecord[]; authority: DnsRecord[]; dnssec: boolean; ecs: string | null }

function records(v: unknown): DnsRecord[] {
  if (!Array.isArray(v)) return [];
  return v.filter(r => r && typeof r === 'object').map((r: Record<string, unknown>) => ({
    name: String(r.name ?? '').replace(/\.$/, ''),
    type: TYPE_NAMES[Number(r.type)] ?? `TYPE${Number(r.type)}`,
    ttl: Number(r.TTL) || 0,
    data: String(r.data ?? ''),
  }));
}

export function parseDoh(body: unknown): DnsAnswer | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.Status !== 'number') return null;
  return {
    rcode: RCODES[b.Status] ?? `RCODE${b.Status}`,
    answers: records(b.Answer),
    authority: records(b.Authority),
    dnssec: b.AD === true,
    ecs: typeof b.edns_client_subnet === 'string' ? b.edns_client_subnet : null,
  };
}

/** A comparable fingerprint of the records of one type (order, case and TXT quoting ignored). */
export function answerKey(a: DnsAnswer, type: RecordType): string {
  if (a.rcode !== 'NOERROR') return a.rcode;
  const data = a.answers.filter(r => r.type === type).map(r => (type === 'TXT' || type === 'CAA')
    ? r.data.replace(/"\s*"/g, '').replace(/^"|"$/g, '')
    : r.data.toLowerCase());
  return 'NOERROR:' + data.sort().join('|');
}

export type QueryResult = { ok: true; answer: DnsAnswer } | { ok: false; error: 'timeout' | 'http' | 'bad' | 'network' };

export async function queryDoh(url: string, fetchFn: typeof fetch = fetch, timeoutMs = 8000): Promise<QueryResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchFn(url, { headers: { accept: 'application/dns-json' }, signal: ctrl.signal });
    if (!res.ok) return { ok: false, error: 'http' };
    let body: unknown;
    try { body = await res.json(); } catch { return { ok: false, error: 'bad' }; }
    const answer = parseDoh(body);
    return answer ? { ok: true, answer } : { ok: false, error: 'bad' };
  } catch (e) {
    return { ok: false, error: ctrl.signal.aborted || (e as Error)?.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

export function formatTtl(s: number): string {
  if (s < 60) return `${s}s`;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, sec && !d && `${sec}s`].filter(Boolean).join(' ');
}

export interface Target { id: string; resolver: Resolver; region?: (typeof ECS_REGIONS)[number]; url: string }

export function propagationTargets(name: string, type: RecordType): Target[] {
  return [
    { id: 'cloudflare', resolver: 'cloudflare', url: dohUrl('cloudflare', name, type) },
    { id: 'google', resolver: 'google', url: dohUrl('google', name, type) },
    ...ECS_REGIONS.map(region => ({ id: 'google-' + region.id, resolver: 'google' as const, region, url: dohUrl('google', name, type, region.subnet) })),
  ];
}
