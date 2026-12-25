// worker/ip.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));
const { default: worker } = await import('./index.js');
const { ipKind } = await import('./ip.js');

const env = { ASSETS: { fetch: async () => new Response('asset') } };
const get = (headers = {}, cf, method = 'GET') => {
  const req = new Request('https://x/api/ip', { method, headers });
  if (cf) Object.defineProperty(req, 'cf', { value: cf });
  return worker.fetch(req, env, { waitUntil() {} });
};

describe('/api/ip', () => {
  it('returns the visitor IP, its kind and what Cloudflare knows, never cached', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const res = await get({ 'CF-Connecting-IP': '36.80.12.34' }, {
      country: 'ID', city: 'Jakarta', region: 'Jakarta', regionCode: 'JK', timezone: 'Asia/Jakarta',
      asn: 7713, asOrganization: 'PT Telekomunikasi Indonesia', colo: 'CGK', tlsVersion: 'TLSv1.3',
      httpProtocol: 'HTTP/2', latitude: '-6.2', botManagement: { score: 99 },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toEqual({
      ip: '36.80.12.34', kind: 'IPv4', country: 'ID', city: 'Jakarta', region: 'Jakarta', regionCode: 'JK',
      timezone: 'Asia/Jakarta', asn: 7713, asOrganization: 'PT Telekomunikasi Indonesia', colo: 'CGK',
      tlsVersion: 'TLSv1.3', httpProtocol: 'HTTP/2',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('reports IPv6 and leaves unknown fields null when request.cf is missing', async () => {
    const body = await (await get({ 'CF-Connecting-IP': '2001:db8::1' })).json();
    expect(body.ip).toBe('2001:db8::1');
    expect(body.kind).toBe('IPv6');
    expect(body.country).toBeNull();
    expect(body.asn).toBeNull();
  });

  it('answers 503 without an IP header and 405 for other methods', async () => {
    expect((await get()).status).toBe(503);
    expect((await get({ 'CF-Connecting-IP': '1.1.1.1' }, undefined, 'POST')).status).toBe(405);
  });

  it('classifies addresses', () => {
    expect(ipKind('1.2.3.4')).toBe('IPv4');
    expect(ipKind('::ffff:1.2.3.4')).toBe('IPv6');
    expect(ipKind('fe80::1')).toBe('IPv6');
    expect(ipKind('nope')).toBe('unknown');
  });
});
