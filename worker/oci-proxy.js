// worker/oci-proxy.js
// Pull-only registry proxy (/oci/<registry>/v2/...) and npm route
// (/pkg/npm/...) for the Dockerfile build tool. The in-browser guest speaks
// plain HTTP to <registry>.reg.gwt; the SDK turns that into a same-origin
// fetch() here, and we go upstream over HTTPS, handling the anonymous token
// dance ourselves (the guest could never reach the token realm).

import { REGISTRIES, REGISTRY_AUTH_HOSTS } from './build-allowlist.js';
import { pausedGate, rateLimitGate } from './relay-gates.js';

const NPM_UPSTREAM = 'https://registry.npmjs.org/';
const NPM_GUEST_PREFIX = 'http://registry.npmjs.org.pkg.gwt/';
const KEEP_HEADERS = ['content-type', 'content-length', 'docker-content-digest', 'etag'];
const IMMUTABLE = 'public, max-age=31536000, immutable';
const MAX_REDIRECTS = 5;
// cache.put() reads a clone of the response we stream to the client; when the client is
// slower than upstream, the gap between the two is buffered in Worker memory. Keep the
// cached size small enough that this can never exhaust it.
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
// Bump when the cached representation changes, so old entries are never served.
const CACHE_VERSION = 'v1';
const DEFAULT_TOKEN_TTL = 60;

const NAME_RE = /^[a-z0-9]+(?:[._-][a-z0-9]+)*(?:\/[a-z0-9]+(?:[._-][a-z0-9]+)*)*$/;
const TAG_RE = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const DIGEST_RE = /^sha256:[a-f0-9]{64}$/;

const jsonError = (error, status) => new Response(JSON.stringify({ error }), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

/**
 * Parse `/oci/<registry>/v2/...`. Returns null for anything that is not an
 * exact pull endpoint of a supported registry.
 * @param {string} pathname
 * @returns {{ registry: string; rest: string; kind: 'base' | 'manifest' | 'blob' | 'tags'; immutable: boolean } | null}
 */
export function parseOciPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/oci/')) return null;
  if (/[%\\\0]/.test(pathname)) return null;
  const tail = pathname.slice('/oci/'.length);
  const slash = tail.indexOf('/');
  if (slash < 1) return null;
  const registry = tail.slice(0, slash);
  if (!Object.prototype.hasOwnProperty.call(REGISTRIES, registry)) return null;
  const rest = tail.slice(slash);
  if (rest === '/v2/' || rest === '/v2') return { registry, rest: '/v2/', kind: 'base', immutable: false };
  const m = /^\/v2\/(.+)\/(manifests|blobs|tags)\/([^/]+)$/.exec(rest);
  if (!m) return null;
  const [, name, what, ref] = m;
  if (!NAME_RE.test(name) || name.length > 255) return null;
  if (what === 'manifests') {
    const digest = DIGEST_RE.test(ref);
    if (!digest && !TAG_RE.test(ref)) return null;
    return { registry, rest, kind: 'manifest', immutable: digest };
  }
  if (what === 'blobs') {
    if (!DIGEST_RE.test(ref)) return null;
    return { registry, rest, kind: 'blob', immutable: true };
  }
  if (ref !== 'list') return null;
  return { registry, rest, kind: 'tags', immutable: false };
}

/** @type {Map<string, { token: string; exp: number }>} */
const tokenCache = new Map();

function parseChallenge(header) {
  if (!header || !/^\s*bearer\s/i.test(header)) return null;
  const out = {};
  for (const m of header.matchAll(/([a-zA-Z_]+)="([^"]*)"/g)) out[m[1].toLowerCase()] = m[2];
  return out.realm ? out : null;
}

function realmAllowed(realm, reg) {
  let u;
  try { u = new URL(realm); } catch { return false; }
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  return host === new URL(reg.upstream).hostname || REGISTRY_AUTH_HOSTS.includes(host);
}

/**
 * fetch() that follows redirects by hand: https only, target host must satisfy
 * `allow`, and Authorization is dropped whenever the host changes.
 */
async function fetchFollow(fetchFn, url, init, allow) {
  let cur = url;
  let headers = new Headers(init.headers);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const res = await fetchFn(cur, { ...init, headers, redirect: 'manual' });
    if (res.status < 300 || res.status >= 400 || res.status === 304) return { res, url: cur };
    const loc = res.headers.get('location');
    drain(res);
    if (!loc) return null;
    let next;
    try { next = new URL(loc, cur); } catch { return null; }
    if (next.protocol !== 'https:' || !allow(next.hostname)) return null;
    if (next.hostname !== new URL(cur).hostname) {
      headers = new Headers(headers);
      headers.delete('authorization');
    }
    cur = next.toString();
  }
  return null;
}

function drain(res) {
  try { res.body?.cancel?.()?.catch?.(() => {}); } catch { /* ignore */ }
}

async function getToken(challenge, env, fetchFn, reg) {
  if (!realmAllowed(challenge.realm, reg)) return { error: 'auth' };
  const u = new URL(challenge.realm);
  if (challenge.service) u.searchParams.set('service', challenge.service);
  if (challenge.scope) u.searchParams.set('scope', challenge.scope);
  const headers = new Headers({ accept: 'application/json' });
  // Optional Docker Hub credentials, sent to the Hub token endpoint only. Must be a
  // personal access token with "Public Repo Read-only" scope, as "username:token":
  // anonymous callers share this identity and the proxied responses are cached
  // publicly, so it must not be able to read private repositories.
  if (env?.DOCKERHUB_TOKEN && u.hostname === 'auth.docker.io') {
    headers.set('authorization', 'Basic ' + btoa(String(env.DOCKERHUB_TOKEN)));
  }
  let res;
  try {
    res = await fetchFn(u.toString(), { headers, redirect: 'manual' });
    // A wrong or revoked DOCKERHUB_TOKEN must not turn every docker.io pull into
    // "needs a login": fall back to an anonymous token once.
    if ((res.status === 401 || res.status === 403) && headers.has('authorization')) {
      drain(res);
      headers.delete('authorization');
      res = await fetchFn(u.toString(), { headers, redirect: 'manual' });
    }
  } catch {
    return { error: 'auth' };
  }
  if (res.status === 429) return { error: 'rate' };
  if (!res.ok) return { error: 'auth' };
  try {
    const body = await res.json();
    const token = body.token || body.access_token;
    if (!token || typeof token !== 'string') return { error: 'auth' };
    const ttl = Number(body.expires_in);
    return { token, ttl: Number.isFinite(ttl) && ttl > 0 ? ttl : DEFAULT_TOKEN_TTL };
  } catch {
    return { error: 'auth' };
  }
}

function remember(key, token, ttl) {
  if (tokenCache.size > 200) tokenCache.clear();
  tokenCache.set(key, { token, exp: Date.now() + ttl * 1000 });
}

function cleanHeaders(upstream, cacheControl) {
  const h = new Headers();
  for (const k of KEEP_HEADERS) {
    const v = upstream.headers.get(k);
    if (v) h.set(k, v);
  }
  if (cacheControl) h.set('cache-control', cacheControl);
  return h;
}

function mapFailure(res) {
  if (res.status === 401) return jsonError('auth', 401);
  if (res.status === 429) return jsonError('rate', 429);
  if (res.status === 404) {
    const h = cleanHeaders(res);
    h.delete('content-length');
    h.set('cache-control', 'no-store');
    return new Response(res.body, { status: 404, headers: h });
  }
  return jsonError('upstream', res.status >= 500 ? 502 : res.status);
}

function sharedGates(request, env) {
  const paused = pausedGate(env);
  if (paused) return paused;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  if (request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return new Response('Forbidden', { status: 403 });
  }
  return null;
}

const acceptOf = (request) => {
  const a = request.headers.get('accept');
  return a && a.length <= 1024 ? a : null;
};

function getCache(deps) {
  if (deps?.cache !== undefined) return deps.cache;
  return typeof caches !== 'undefined' ? caches.default : null;
}

async function cacheLookup(cache, key, method) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(key));
    if (!hit) return null;
    return method === 'HEAD' ? new Response(null, { status: 200, headers: hit.headers }) : hit;
  } catch {
    return null;
  }
}

function cacheStore(cache, ctx, key, response) {
  if (!cache || response.status !== 200) return;
  // No content-length: the size is unknown, so it could be anything; do not cache.
  const raw = response.headers.get('content-length');
  const len = raw === null ? NaN : Number(raw);
  if (!Number.isFinite(len) || len > MAX_CACHE_BYTES) return;
  const p = Promise.resolve().then(() => cache.put(new Request(key), response)).catch(() => {});
  if (ctx?.waitUntil) ctx.waitUntil(p);
}

/**
 * A by-digest blob or manifest is cached forever, so cache it only when upstream's
 * `docker-content-digest` (when sent) names the digest that was asked for.
 */
function digestMatches(parsed, res) {
  if (!parsed.immutable) return true;
  const sent = res.headers.get('docker-content-digest');
  if (!sent) return true;
  return sent.trim().toLowerCase() === parsed.rest.slice(parsed.rest.lastIndexOf('/') + 1);
}

const DOCKER_HUB = 'docker.io';
const OFFICIAL_MIRROR = 'public.ecr.aws';

/**
 * ECR Public path of a Docker Hub official image (`library/<name>`), keeping the
 * endpoint and reference; null for any other repository.
 * @param {string} rest `/v2/<name>/(manifests|blobs|tags)/<ref>`
 * @returns {string | null}
 */
export function officialMirrorPath(rest) {
  const m = /^\/v2\/library\/([^/]+)\/(manifests|blobs)\/([^/]+)$/.exec(rest);
  return m ? `/v2/docker/library/${m[1]}/${m[2]}/${m[3]}` : null;
}

/**
 * One pull from a supported registry, with its token dance and redirect rules.
 * Resolves to `{ res }` (a 200 response) or `{ error, rate }`: the error response
 * to send, and whether upstream (registry or token endpoint) answered 429.
 * @returns {Promise<{ res?: Response, error?: Response, rate?: boolean }>}
 */
async function pullUpstream(registry, pathAndQuery, method, accept, env, fetchFn) {
  const reg = REGISTRIES[registry];
  const target = reg.upstream + pathAndQuery;
  const nameMatch = /^\/v2\/(.+)\/(?:manifests|blobs|tags)\//.exec(pathAndQuery);
  const guessScope = nameMatch ? `repository:${nameMatch[1]}:pull` : '';
  const tokenKey = `${registry}|${guessScope}`;
  const regHosts = new Set([new URL(reg.upstream).hostname, ...reg.cdn]);
  const allow = (host) => regHosts.has(host.toLowerCase());

  const send = (token, to = target) => {
    const headers = new Headers();
    if (accept) headers.set('accept', accept);
    if (token) headers.set('authorization', `Bearer ${token}`);
    return fetchFollow(fetchFn, to, { method, headers }, allow);
  };

  let res;
  try {
    const cached = tokenCache.get(tokenKey);
    const fresh = cached && cached.exp > Date.now() ? cached.token : null;
    let hop = await send(fresh);
    res = hop?.res;
    if (res && res.status === 401) {
      const challenge = parseChallenge(res.headers.get('www-authenticate'));
      drain(res);
      if (!challenge) return { error: jsonError('auth', 401) };
      const t = await getToken(challenge, env, fetchFn, reg);
      if (t.error === 'rate') return { error: jsonError('rate', 429), rate: true };
      if (t.error) return { error: jsonError('auth', 401) };
      remember(tokenKey, t.token, t.ttl);
      // Retry against the host that issued the challenge (it may be a redirect target).
      hop = await send(t.token, hop.url);
      res = hop?.res;
    }
  } catch {
    return { error: jsonError('upstream', 502) };
  }
  if (!res) return { error: jsonError('upstream', 502) };
  if (res.status !== 200) {
    const rate = res.status === 429;
    if (rate) drain(res);
    return { error: mapFailure(res), rate };
  }
  return { res };
}

/**
 * @param {Request} request
 * @param {any} env
 * @param {any} ctx
 * @param {{ fetch?: typeof fetch, cache?: any }} [deps]
 */
export async function handleOci(request, env, ctx, deps = {}) {
  const early = sharedGates(request, env);
  if (early) return early;
  const url = new URL(request.url);
  const parsed = parseOciPath(url.pathname);
  if (!parsed) return new Response('Not found', { status: 404 });
  const limited = await rateLimitGate(env, 'REGISTRY_LIMIT', request);
  if (limited) return limited;

  const fetchFn = deps.fetch ?? fetch;
  const cache = getCache(deps);
  const { registry, rest, kind, immutable } = parsed;
  const accept = kind === 'manifest' ? acceptOf(request) : null;
  const cacheable = kind === 'manifest' || kind === 'blob';
  const cacheKey = cacheable
    ? `https://oci-cache.gwt.invalid/${CACHE_VERSION}/${registry}${rest}?accept=${encodeURIComponent(accept || '')}`
    : null;
  const cacheControl = kind === 'blob' || immutable ? IMMUTABLE
    : kind === 'manifest' ? 'public, max-age=300' : 'no-store';

  if (cacheKey) {
    const hit = await cacheLookup(cache, cacheKey, request.method);
    if (hit) return hit;
  }

  let search = '';
  if (kind === 'tags') {
    const q = new URLSearchParams();
    for (const k of ['n', 'last']) {
      const v = url.searchParams.get(k);
      if (v && v.length <= 256) q.set(k, v);
    }
    search = q.size ? `?${q}` : '';
  }

  let pulled = await pullUpstream(registry, rest + search, request.method, accept, env, fetchFn);
  // Docker Hub rate-limits anonymous pulls per egress IP, and Workers share theirs.
  // Official images are mirrored by ECR Public under docker/library/<name> with
  // identical digests: serve those from there instead of failing the build.
  const mirrored = pulled.rate && registry === DOCKER_HUB ? officialMirrorPath(rest) : null;
  if (mirrored) {
    const alt = await pullUpstream(OFFICIAL_MIRROR, mirrored + search, request.method, accept, env, fetchFn);
    if (alt.res) pulled = alt;
    else drain(alt.error);
  }
  if (pulled.error) return pulled.error;
  const res = pulled.res;

  const out = new Response(res.body, { status: 200, headers: cleanHeaders(res, cacheControl) });
  if (cacheKey && request.method === 'GET' && digestMatches(parsed, res)) {
    cacheStore(cache, ctx, cacheKey, out.clone());
  }
  return out;
}

const NPM_PATH_RE = /^\/pkg\/npm\/((?:@[a-z0-9._~-]+(?:\/|%2[fF]))?[a-zA-Z0-9._~-]+(?:\/(?:-\/)?[a-zA-Z0-9._~@+-]+)*)$/;

/**
 * @param {Request} request
 * @param {any} env
 * @param {any} ctx
 * @param {{ fetch?: typeof fetch, cache?: any }} [deps]
 */
export async function handleNpm(request, env, ctx, deps = {}) {
  const early = sharedGates(request, env);
  if (early) return early;
  const url = new URL(request.url);
  const m = NPM_PATH_RE.exec(url.pathname);
  if (!m || /(^|\/|%2[fF])\.+(\/|$)/.test(m[1])) {
    return new Response('Not found', { status: 404 });
  }
  const limited = await rateLimitGate(env, 'REGISTRY_LIMIT', request);
  if (limited) return limited;

  const fetchFn = deps.fetch ?? fetch;
  const cache = getCache(deps);
  const isTarball = m[1].includes('/-/') && m[1].endsWith('.tgz');
  const accept = acceptOf(request);
  const cacheKey = `https://npm-cache.gwt.invalid/${m[1]}?accept=${encodeURIComponent(accept || '')}`;
  const cacheControl = isTarball ? IMMUTABLE : 'public, max-age=300';

  const hit = await cacheLookup(cache, cacheKey, request.method);
  if (hit) return hit;

  const headers = new Headers();
  if (accept) headers.set('accept', accept);
  let res;
  try {
    res = (await fetchFollow(fetchFn, NPM_UPSTREAM + m[1], { method: request.method, headers },
      (h) => h === 'registry.npmjs.org'))?.res;
  } catch {
    return jsonError('upstream', 502);
  }
  if (!res) return jsonError('upstream', 502);
  if (res.status !== 200) return mapFailure(res);

  const type = res.headers.get('content-type') || '';
  let out;
  if (!isTarball && /json/i.test(type) && request.method === 'GET') {
    let body;
    try {
      body = (await res.text()).replaceAll(
        `"tarball":"${NPM_UPSTREAM}`, `"tarball":"${NPM_GUEST_PREFIX}`);
    } catch {
      return jsonError('upstream', 502);
    }
    const h = cleanHeaders(res, cacheControl);
    h.set('content-length', String(new TextEncoder().encode(body).byteLength));
    h.delete('etag');
    out = new Response(body, { status: 200, headers: h });
  } else {
    out = new Response(res.body, { status: 200, headers: cleanHeaders(res, cacheControl) });
  }
  if (request.method === 'GET') cacheStore(cache, ctx, cacheKey, out.clone());
  return out;
}
