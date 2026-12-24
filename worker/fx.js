// worker/fx.js
/**
 * GET /api/fx — daily euro foreign-exchange reference rates (European Central Bank,
 * via the free, key-less Frankfurter API), for the Currency Converter. Only rates
 * travel; the amounts people convert never leave their browser.
 *
 * The upstream answer is kept in the Cache API and reused for 6 hours. When the
 * upstream is down, the last cached copy is served (marked `x-fx-stale: 1`).
 */
export const FX_UPSTREAM = 'https://api.frankfurter.dev/v1/latest?base=EUR';
const CACHE_KEY = 'https://goodwebtools.internal/api/fx/v1';
export const FX_FRESH_MS = 6 * 60 * 60 * 1000;
const CLIENT_CACHE = 'public, max-age=900';

const json = (obj, status, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...headers } });

function cacheStore() {
  try { return (globalThis.caches && globalThis.caches.default) || null; } catch { return null; }
}

async function fetchUpstream() {
  // fetch follows redirects (api.frankfurter.app now 301s to api.frankfurter.dev).
  const res = await fetch(FX_UPSTREAM, { headers: { accept: 'application/json', 'user-agent': 'goodwebtools-fx' } });
  if (!res.ok) throw new Error('upstream ' + res.status);
  const data = await res.json();
  const rates = data && data.rates;
  if (!rates || typeof rates.IDR !== 'number' || typeof data.date !== 'string') throw new Error('bad upstream body');
  const base = typeof data.base === 'string' ? data.base : 'EUR';
  return { base, date: data.date, rates: { ...rates, [base]: 1 }, source: 'ECB via frankfurter.dev' };
}

export async function handleFx(request, env, ctx) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405);
  const cache = cacheStore();
  let cached = null;
  if (cache) {
    try { cached = await cache.match(CACHE_KEY); } catch { cached = null; }
  }
  const fetchedAt = cached ? Number(cached.headers.get('x-fx-fetched-at')) || 0 : 0;
  if (cached && Date.now() - fetchedAt < FX_FRESH_MS) {
    return json(await cached.json(), 200, { 'cache-control': CLIENT_CACHE });
  }
  try {
    const body = await fetchUpstream();
    if (cache) {
      // Keep the copy for a month so it can be served stale; freshness is tracked by x-fx-fetched-at.
      const stored = json(body, 200, { 'cache-control': 'public, max-age=2592000', 'x-fx-fetched-at': String(Date.now()) });
      const put = cache.put(CACHE_KEY, stored).catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put); else await put;
    }
    return json(body, 200, { 'cache-control': CLIENT_CACHE });
  } catch (e) {
    if (cached) return json(await cached.json(), 200, { 'cache-control': 'public, max-age=300', 'x-fx-stale': '1' });
    return json({ error: 'Rates are unavailable right now: ' + ((e && e.message) || e) }, 502, { 'cache-control': 'no-store' });
  }
}
