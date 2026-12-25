// worker/ip.js
/**
 * GET /api/ip — the visitor's public IP (CF-Connecting-IP) and what Cloudflare already
 * knows about the connection from `request.cf` (country, city, ASN, colo, TLS…), for the
 * "What Is My IP" tool. No third-party lookup is made, and the IP is never logged or
 * stored: the answer is built from the request and sent back with `no-store`.
 */
const CF_FIELDS = ['country', 'city', 'region', 'regionCode', 'timezone', 'asn', 'asOrganization', 'colo', 'tlsVersion', 'httpProtocol'];

const json = (obj, status) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

/** 'IPv4' | 'IPv6' | 'unknown' for an address string. */
export function ipKind(ip) {
  if (typeof ip !== 'string') return 'unknown';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return 'IPv4';
  if (ip.includes(':') && /^[0-9a-f:.]+$/i.test(ip)) return 'IPv6';
  return 'unknown';
}

export function handleIp(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405);
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return json({ error: 'The IP address is not available here.' }, 503);
  const cf = request.cf || {};
  const body = { ip, kind: ipKind(ip) };
  for (const k of CF_FIELDS) body[k] = cf[k] ?? null;
  return json(body, 200);
}
