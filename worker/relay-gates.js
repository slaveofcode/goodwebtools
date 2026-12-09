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
 * Rate limit by CF-Connecting-IP. Fails CLOSED: a missing binding or a
 * rejected limit() call yields 503 `{ "error": "unavailable" }`.
 * @param {any} env
 * @param {string} binding  name of the Workers Rate Limiting binding
 * @param {Request} request
 * @param {() => Response} [limited]  response when the limit is exceeded
 * @returns {Promise<Response | null>} a refusal, or null when allowed
 */
export async function rateLimitGate(env, binding, request, limited) {
  if (!env?.[binding]) return unavailableResponse();
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env[binding].limit({ key });
    if (success) return null;
    return limited ? limited() : json({ error: 'rate' }, 429, { 'retry-after': '60' });
  } catch {
    return unavailableResponse();
  }
}
