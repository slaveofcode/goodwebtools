// worker/ssl.js
/**
 * GET /api/ssl?host=<hostname> — for the SSL Certificate Checker:
 *   (a) a live HTTPS reachability check from the Worker (https://<host>/, no redirects
 *       followed, short timeout), reporting the status or the class of error, and
 *   (b) the certificates logged for that exact name in Certificate Transparency logs,
 *       from Cert Spotter (fast; unexpired certificates) or, when it fails, crt.sh's JSON
 *       output (full history; often slow or down). Timeouts, size cap, deduped, newest first.
 *
 * Only these fixed upstreams (the site, Cert Spotter, crt.sh) are ever fetched, and only for a strictly validated
 * public hostname: no IP literals (so no private ranges), no localhost or local-only
 * suffixes, no ports or paths. Workers can't reach private networks in any case.
 * Answers with a working CT lookup are cached per host for an hour; a cache miss
 * costs one NET_LIMIT rate-limit token (per IP).
 */
import { rateLimitGate } from './relay-gates.js';

export const SSL_FRESH_MS = 60 * 60 * 1000;
const CACHE_PREFIX = 'https://goodwebtools.internal/api/ssl/v1/';
const MAX_CERTS = 100;
const CF_ERRORS = { 520: 'network', 521: 'network', 522: 'timeout', 523: 'network', 524: 'timeout', 525: 'tls', 526: 'tls', 530: 'network' };
const BLOCKED_SUFFIXES = ['localhost', 'local', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private',
  'test', 'example', 'invalid', 'onion', 'arpa', 'alt'];
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const TLD = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

const json = (obj, status, headers = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', ...headers } });

/** The hostname, lowercased and without a trailing dot, or null when it isn't a public DNS name. */
export function checkHost(raw) {
  if (typeof raw !== 'string') return null;
  const h = raw.trim().toLowerCase().replace(/\.$/, '');
  if (!h || h.length > 253 || !/^[a-z0-9.-]+$/.test(h)) return null;
  const labels = h.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return null;
  // A numeric or hex last label means an IP address (10.0.0.1, 0x7f000001…), never a TLD.
  if (!TLD.test(labels[labels.length - 1])) return null;
  if (BLOCKED_SUFFIXES.includes(labels[labels.length - 1])) return null;
  return h;
}

function withTimeout(ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return { signal: ctrl.signal, done: () => clearTimeout(timer) };
}

function errorClass(e, aborted) {
  if (aborted || (e && e.name === 'AbortError') || (e && e.name === 'TimeoutError')) return 'timeout';
  // Workers put the reason in the message; other runtimes (Node's undici) in e.cause.
  const cause = e && e.cause;
  const m = [e && e.message, cause && cause.code, cause && cause.message].filter(Boolean).join(' ').toLowerCase() || String(e).toLowerCase();
  if (/certificate|cert_|ssl|tls|handshake|x509/.test(m)) return 'tls';
  if (/dns|resolve|name not|not known|nxdomain|no such host|enotfound|eai_again/.test(m)) return 'dns';
  return 'network';
}

export async function liveCheck(host, fetchFn, timeoutMs) {
  const t = withTimeout(timeoutMs);
  const started = Date.now();
  try {
    const res = await fetchFn(`https://${host}/`, {
      method: 'GET', redirect: 'manual', signal: t.signal,
      headers: { 'user-agent': 'goodwebtools-ssl-checker (+https://goodwebtools.com/tools/ssl-checker)' },
    });
    try { await res.body?.cancel(); } catch { /* already consumed */ }
    const ms = Date.now() - started;
    // Cloudflare's own error pages for a site behind it: the origin is unreachable (520, 521, 523, 530),
    // timed out (522, 524) or failed the TLS handshake / has an invalid certificate (525, 526).
    const cfError = CF_ERRORS[res.status];
    if (cfError) return { ok: false, error: cfError, status: res.status, ms };
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    return { ok: true, status: res.status, location, ms };
  } catch (e) {
    return { ok: false, error: errorClass(e, t.signal.aborted), message: String((e && e.message) || e).slice(0, 200) };
  } finally {
    t.done();
  }
}

async function readCapped(res, maxBytes) {
  const len = Number(res.headers.get('content-length'));
  if (len > maxBytes) { try { await res.body?.cancel(); } catch { /* ignore */ } return null; }
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) { try { await reader.cancel(); } catch { /* ignore */ } return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.byteLength; }
  return new TextDecoder().decode(all);
}

const isoUtc = (s) => (typeof s === 'string' && s ? (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z') : null);

/** crt.sh JSON rows → certificates deduped by serial (a precert and its cert share one), newest first. */
export function parseCrtSh(rows, cap = MAX_CERTS) {
  const bySerial = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object') continue;
    const serial = String(r.serial_number || r.id || '');
    const sans = String(r.name_value || '').split(/\s+/).map((s) => s.toLowerCase()).filter(Boolean);
    const prev = bySerial.get(serial);
    if (prev) {
      for (const s of sans) prev.sanSet.add(s);
      if (Number(r.id) < prev.id) prev.id = Number(r.id);
      continue;
    }
    bySerial.set(serial, {
      id: Number(r.id) || 0,
      issuer: String(r.issuer_name || ''),
      commonName: r.common_name ? String(r.common_name).toLowerCase() : null,
      sanSet: new Set(sans),
      notBefore: isoUtc(r.not_before),
      notAfter: isoUtc(r.not_after),
      serial,
      loggedAt: isoUtc(r.entry_timestamp),
    });
  }
  const all = [...bySerial.values()]
    .map(({ sanSet, ...c }) => ({ ...c, sans: [...sanSet].sort() }))
    .sort((a, b) => String(b.notBefore).localeCompare(String(a.notBefore)) || b.id - a.id);
  return { certs: all.slice(0, cap), total: all.length, truncated: all.length > cap };
}

/** Cert Spotter issuance rows → the same certificate shape as parseCrtSh, newest first. */
export function parseCertSpotter(rows, cap = MAX_CERTS) {
  const seen = new Set();
  const all = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object' || !r.cert_sha256 || seen.has(r.cert_sha256)) continue;
    seen.add(r.cert_sha256);
    const sans = [...new Set((Array.isArray(r.dns_names) ? r.dns_names : []).map((n) => String(n).toLowerCase()))].sort();
    all.push({
      id: 0,
      issuer: String((r.issuer && (r.issuer.name || r.issuer.friendly_name)) || ''),
      commonName: null,
      sans,
      notBefore: isoUtc(r.not_before),
      notAfter: isoUtc(r.not_after),
      serial: '',
      sha256: String(r.cert_sha256),
      loggedAt: null,
    });
  }
  all.sort((a, b) => String(b.notBefore).localeCompare(String(a.notBefore)));
  return { certs: all.slice(0, cap), total: all.length, truncated: all.length > cap };
}

/** Cert Spotter (fast, unexpired certificates only), then crt.sh (full history, often slow or down). */
export async function ctLookup(host, fetchFn, timeoutMs, maxBytes, spotterTimeoutMs = 8000) {
  const spotter = await certSpotterLookup(host, fetchFn, spotterTimeoutMs, maxBytes);
  if (spotter.status === 'ok') return spotter;
  return crtShLookup(host, fetchFn, timeoutMs, maxBytes);
}

async function certSpotterLookup(host, fetchFn, timeoutMs, maxBytes) {
  const t = withTimeout(timeoutMs);
  try {
    const url = `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(host)}&expand=dns_names&expand=issuer`;
    const res = await fetchFn(url, { headers: { accept: 'application/json', 'user-agent': 'goodwebtools-ssl-checker' }, signal: t.signal });
    if (!res.ok) { try { await res.body?.cancel(); } catch { /* ignore */ } return { status: 'unavailable', reason: 'upstream' }; }
    const text = await readCapped(res, maxBytes);
    if (text === null) return { status: 'unavailable', reason: 'too-large' };
    let rows;
    try { rows = JSON.parse(text || '[]'); } catch { return { status: 'unavailable', reason: 'upstream' }; }
    if (!Array.isArray(rows)) return { status: 'unavailable', reason: 'upstream' };
    return { status: 'ok', source: 'certspotter', ...parseCertSpotter(rows) };
  } catch {
    return { status: 'unavailable', reason: 'upstream' };
  } finally {
    t.done();
  }
}

async function crtShLookup(host, fetchFn, timeoutMs, maxBytes) {
  const t = withTimeout(timeoutMs);
  try {
    const res = await fetchFn(`https://crt.sh/?q=${encodeURIComponent(host)}&output=json`, {
      headers: { accept: 'application/json', 'user-agent': 'goodwebtools-ssl-checker' }, signal: t.signal,
    });
    if (!res.ok) { try { await res.body?.cancel(); } catch { /* ignore */ } return { status: 'unavailable', reason: 'upstream' }; }
    const text = await readCapped(res, maxBytes);
    if (text === null) return { status: 'unavailable', reason: 'too-large' };
    let rows;
    try { rows = JSON.parse(text || '[]'); } catch { return { status: 'unavailable', reason: 'upstream' }; }
    if (!Array.isArray(rows)) return { status: 'unavailable', reason: 'upstream' };
    return { status: 'ok', source: 'crt.sh', ...parseCrtSh(rows) };
  } catch (e) {
    return { status: 'unavailable', reason: errorClass(e, t.signal.aborted) === 'timeout' ? 'timeout' : 'upstream' };
  } finally {
    t.done();
  }
}

function cacheStore() {
  try { return (globalThis.caches && globalThis.caches.default) || null; } catch { return null; }
}

/**
 * @param {Request} request
 * @param {any} env
 * @param {any} ctx
 * @param {{ fetch?: typeof fetch, liveTimeoutMs?: number, ctTimeoutMs?: number, ctMaxBytes?: number }} [opts]
 */
export async function handleSsl(request, env, ctx, opts = {}) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'Method not allowed' }, 405);
  const fetchFn = opts.fetch || ((...a) => fetch(...a));
  const host = checkHost(new URL(request.url).searchParams.get('host'));
  if (!host) return json({ error: 'invalid-host' }, 400, { 'cache-control': 'no-store' });

  const cache = cacheStore();
  const key = CACHE_PREFIX + host;
  if (cache) {
    let hit = null;
    try { hit = await cache.match(key); } catch { hit = null; }
    const at = hit ? Number(hit.headers.get('x-ssl-fetched-at')) || 0 : 0;
    if (hit && Date.now() - at < SSL_FRESH_MS) {
      return json(await hit.json(), 200, { 'cache-control': 'public, max-age=300', 'x-ssl-cache': 'hit' });
    }
  }

  const refused = await rateLimitGate(env, 'NET_LIMIT', request);
  if (refused) return refused;

  // A Worker can't fetch its own hostname (Cloudflare answers 522), and this request already
  // reached it over HTTPS, so its own domain needs no live check.
  const self = host === new URL(request.url).hostname;
  const [live, ct] = await Promise.all([
    self ? { ok: true, status: 200, location: null, ms: 0, self: true } : liveCheck(host, fetchFn, opts.liveTimeoutMs ?? 6000),
    ctLookup(host, fetchFn, opts.ctTimeoutMs ?? 20000, opts.ctMaxBytes ?? 8 * 1024 * 1024, opts.spotterTimeoutMs ?? 8000),
  ]);
  const body = { host, checkedAt: new Date().toISOString(), live, ct };
  if (cache && ct.status === 'ok') {
    const stored = json(body, 200, { 'cache-control': 'public, max-age=3600', 'x-ssl-fetched-at': String(Date.now()) });
    const put = cache.put(key, stored).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put); else await put;
  }
  return json(body, 200, { 'cache-control': ct.status === 'ok' ? 'public, max-age=300' : 'no-store', 'x-ssl-cache': 'miss' });
}
