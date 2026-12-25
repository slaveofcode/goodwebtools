// What Is My IP: parsing and presenting the /api/ip answer (the Worker reads it from
// the request; nothing is looked up anywhere else).
import type { Lang } from '@/i18n/config';

export interface IpInfo {
  ip: string;
  kind: 'IPv4' | 'IPv6' | 'unknown';
  country: string | null;
  city: string | null;
  region: string | null;
  regionCode: string | null;
  timezone: string | null;
  asn: number | null;
  asOrganization: string | null;
  colo: string | null;
  tlsVersion: string | null;
  httpProtocol: string | null;
}

const STR_FIELDS = ['country', 'city', 'region', 'regionCode', 'timezone', 'asOrganization', 'colo', 'tlsVersion', 'httpProtocol'] as const;

export function parseIpInfo(body: unknown): IpInfo | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (typeof b.ip !== 'string' || !b.ip) return null;
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const out = {
    ip: b.ip,
    kind: b.kind === 'IPv4' || b.kind === 'IPv6' ? b.kind : 'unknown',
    asn: typeof b.asn === 'number' && Number.isFinite(b.asn) ? b.asn : null,
  } as IpInfo;
  for (const k of STR_FIELDS) out[k] = str(b[k]);
  return out;
}

/** The full eight-group form of an IPv6 address, or null when it isn't one. */
export function expandIPv6(ip: string): string | null {
  let s = ip.trim().toLowerCase().split('%')[0];
  if (!s.includes(':')) return null;
  const v4 = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (v4) {
    const n = v4.slice(1).map(Number);
    if (n.some(x => x > 255)) return null;
    s = s.slice(0, v4.index) + ((n[0] << 8) | n[1]).toString(16) + ':' + ((n[2] << 8) | n[3]).toString(16);
  }
  const parts = s.split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (parts.length === 1 && head.length !== 8)) return null;
  const groups = [...head, ...Array(fill).fill('0'), ...tail];
  if (groups.length !== 8 || !groups.every(g => /^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.map(g => g.padStart(4, '0')).join(':');
}

/** The /64 network an IPv6 address belongs to (what ISPs usually hand one household). */
export function ipv6Prefix64(ip: string): string | null {
  const full = expandIPv6(ip);
  if (!full) return null;
  const head = full.split(':').slice(0, 4).map(g => parseInt(g, 16).toString(16));
  while (head.length && head[head.length - 1] === '0') head.pop();
  return head.join(':') + '::/64';
}

export interface InfoRow { key: 'country' | 'location' | 'timezone' | 'network' | 'colo' | 'connection'; value: string }

export function infoRows(info: IpInfo, lang: Lang): InfoRow[] {
  const rows: InfoRow[] = [];
  if (info.country) {
    let name: string | undefined;
    try { name = new Intl.DisplayNames([lang === 'id' ? 'id' : 'en'], { type: 'region' }).of(info.country); } catch { name = undefined; }
    rows.push({ key: 'country', value: name && name !== info.country ? `${name} (${info.country})` : info.country });
  }
  const place = [info.city, info.region && info.region !== info.city ? info.region : null].filter(Boolean).join(', ');
  if (place) rows.push({ key: 'location', value: place });
  if (info.timezone) rows.push({ key: 'timezone', value: info.timezone });
  const net = [info.asn != null ? `AS${info.asn}` : null, info.asOrganization].filter(Boolean).join(' · ');
  if (net) rows.push({ key: 'network', value: net });
  if (info.colo) rows.push({ key: 'colo', value: info.colo });
  const conn = [info.httpProtocol, info.tlsVersion].filter(Boolean).join(' · ');
  if (conn) rows.push({ key: 'connection', value: conn });
  return rows;
}
