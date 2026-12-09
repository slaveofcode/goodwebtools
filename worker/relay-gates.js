// worker/relay-gates.js
// Kill switch and rate-limit gates shared by the build relay endpoints
// (/api/wisp, /oci/*, /pkg/npm/*).

const json = (body, status, extra = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra },
});

/** 503 `{ "error": "paused" }` when `BUILD_RELAY=off`, else null. */
export function pausedGate(env) {
  return env?.BUILD_RELAY === 'off' ? json({ error: 'paused' }, 503) : null;
}

export const unavailableResponse = () => json({ error: 'unavailable' }, 503);

/**
 * The rate-limit key for a client IP: an IPv4 address as is, an IPv6 address by its
 * /64 prefix (one subscriber usually holds a whole /64 and can rotate through it).
 * @param {string | null} ip
 */
export function rateLimitKey(ip) {
  if (!ip) return 'unknown';
  if (!ip.includes(':')) return ip;
  let s = ip.trim().toLowerCase().split('%')[0];
  // An embedded IPv4 tail (::ffff:1.2.3.4) is two hextets; only the first four matter.
  if (s.includes('.')) s = s.slice(0, s.lastIndexOf(':') + 1) + '0:0';
  const parts = s.split('::');
  if (parts.length > 2) return ip;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0) return ip;
  const groups = [...head, ...Array(fill).fill('0'), ...tail];
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) return ip;
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':') + '::/64';
}

/**
 * Rate limit by CF-Connecting-IP (IPv6 by its /64, see rateLimitKey). Fails CLOSED: a
 * missing binding or a rejected limit() call yields 503 `{ "error": "unavailable" }`.
 * @param {any} env
 * @param {string} binding  name of the Workers Rate Limiting binding
 * @param {Request} request
 * @param {() => Response} [limited]  response when the limit is exceeded
 * @returns {Promise<Response | null>} a refusal, or null when allowed
 */
export async function rateLimitGate(env, binding, request, limited) {
  if (!env?.[binding]) return unavailableResponse();
  try {
    const key = rateLimitKey(request.headers.get('CF-Connecting-IP'));
    const { success } = await env[binding].limit({ key });
    if (success) return null;
    return limited ? limited() : json({ error: 'rate' }, 429, { 'retry-after': '60' });
  } catch {
    return unavailableResponse();
  }
}
