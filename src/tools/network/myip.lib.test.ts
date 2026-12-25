import { describe, it, expect } from 'vitest';
import { parseIpInfo, expandIPv6, ipv6Prefix64, infoRows } from './myip.lib';

const BODY = {
  ip: '36.80.12.34', kind: 'IPv4', country: 'ID', city: 'Jakarta', region: 'Jakarta', regionCode: 'JK',
  timezone: 'Asia/Jakarta', asn: 7713, asOrganization: 'PT Telekomunikasi Indonesia', colo: 'CGK',
  tlsVersion: 'TLSv1.3', httpProtocol: 'HTTP/2',
};

describe('parseIpInfo', () => {
  it('accepts a /api/ip body', () => {
    expect(parseIpInfo(BODY)).toMatchObject({ ip: '36.80.12.34', kind: 'IPv4', asn: 7713, colo: 'CGK' });
  });
  it('rejects bodies without an IP', () => {
    expect(parseIpInfo(null)).toBeNull();
    expect(parseIpInfo({ error: 'x' })).toBeNull();
    expect(parseIpInfo({ ip: 5 })).toBeNull();
  });
  it('turns missing or wrongly typed fields into null', () => {
    const p = parseIpInfo({ ip: '::1', kind: 'IPv6', asn: 'x', city: 3 });
    expect(p).toMatchObject({ ip: '::1', kind: 'IPv6', asn: null, city: null, country: null });
  });
});

describe('IPv6 helpers', () => {
  it('expands compressed addresses', () => {
    expect(expandIPv6('2001:db8::1')).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
    expect(expandIPv6('::')).toBe('0000:0000:0000:0000:0000:0000:0000:0000');
    expect(expandIPv6('::ffff:1.2.3.4')).toBe('0000:0000:0000:0000:0000:ffff:0102:0304');
    expect(expandIPv6('1.2.3.4')).toBeNull();
    expect(expandIPv6('1::2::3')).toBeNull();
  });
  it('gives the /64 network', () => {
    expect(ipv6Prefix64('2001:db8:aa:bb:1:2:3:4')).toBe('2001:db8:aa:bb::/64');
    expect(ipv6Prefix64('2001:db8::1')).toBe('2001:db8::/64');
  });
});

describe('infoRows', () => {
  it('lists the known facts in the page language, skipping unknowns', () => {
    const rows = infoRows(parseIpInfo({ ...BODY, region: null })!, 'id');
    const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
    expect(map.country).toBe('Indonesia (ID)');
    expect(map.location).toBe('Jakarta');
    expect(map.network).toBe('AS7713 · PT Telekomunikasi Indonesia');
    expect(map.colo).toBe('CGK');
    expect(map.connection).toBe('HTTP/2 · TLSv1.3');
    expect(rows.map(r => r.key)).toEqual(['country', 'location', 'timezone', 'network', 'colo', 'connection']);
  });
  it('shows city and region together when they differ', () => {
    const rows = infoRows(parseIpInfo({ ...BODY, city: 'Bandung', region: 'West Java' })!, 'en');
    expect(rows.find(r => r.key === 'location')?.value).toBe('Bandung, West Java');
  });
});
