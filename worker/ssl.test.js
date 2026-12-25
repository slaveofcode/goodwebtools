// worker/ssl.test.js
// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));
const { default: worker } = await import('./index.js');
const { handleSsl, checkHost, parseCrtSh, SSL_FRESH_MS } = await import('./ssl.js');

const CRT = [
  { id: 3, issuer_name: "C=US, O=Let's Encrypt, CN=R11", common_name: 'example.com', name_value: 'example.com\nwww.example.com',
    not_before: '2026-11-01T00:00:00', not_after: '2027-01-30T23:59:59', serial_number: '04aa', entry_timestamp: '2026-11-01T01:00:00.123' },
  // The precertificate of the same cert (same serial) is logged too.
  { id: 2, issuer_name: "C=US, O=Let's Encrypt, CN=R11", common_name: 'example.com', name_value: 'example.com\nWWW.example.com',
    not_before: '2026-11-01T00:00:00', not_after: '2027-01-30T23:59:59', serial_number: '04aa', entry_timestamp: '2026-11-01T00:59:00.000' },
  { id: 1, issuer_name: "C=US, O=Let's Encrypt, CN=R10", common_name: 'example.com', name_value: 'example.com',
    not_before: '2026-08-01T00:00:00', not_after: '2026-10-30T23:59:59', serial_number: '03bb', entry_timestamp: '2026-08-01T01:00:00' },
];

function fakeCache() {
  const store = new Map();
  return {
    store,
    match: async (req) => { const r = store.get(typeof req === 'string' ? req : req.url); return r ? r.clone() : undefined; },
    put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res.clone()); },
  };
}
const limiter = (ok = true) => ({ limit: vi.fn(async () => ({ success: ok })) });
const ctx = () => { const waits = []; return { waits, waitUntil: (p) => waits.push(p) }; };
const req = (host, method = 'GET') => new Request('https://x/api/ssl' + (host === undefined ? '' : '?host=' + encodeURIComponent(host)), { method, headers: { 'CF-Connecting-IP': '9.9.9.9' } });

/** fetch mock: the site answers 301, crt.sh answers CRT. */
function upstream({ site = () => new Response(null, { status: 301, headers: { location: 'https://www.example.com/' } }), crt = () => new Response(JSON.stringify(CRT)), spotter = () => new Response('busy', { status: 503 }) } = {}) {
  return vi.fn(async (url, init) => {
    const u = String(url);
    if (u.startsWith('https://api.certspotter.com/')) return spotter(url, init);
    return u.startsWith('https://crt.sh/') ? crt(url, init) : site(url, init);
  });
}

// Cert Spotter /v1/issuances?expand=dns_names&expand=issuer rows (oldest first, as the API returns them).
const SPOTTER = [
  { id: '10', cert_sha256: 'aa11', dns_names: ['example.com'], issuer: { name: "C=US, O=Let's Encrypt, CN=R10", friendly_name: "Let's Encrypt" },
    not_before: '2026-08-01T00:00:00Z', not_after: '2026-10-30T23:59:59Z' },
  { id: '11', cert_sha256: 'bb22', dns_names: ['WWW.example.com', 'example.com'], issuer: { name: "C=US, O=Let's Encrypt, CN=R11", friendly_name: "Let's Encrypt" },
    not_before: '2026-11-01T00:00:00Z', not_after: '2027-01-30T23:59:59Z' },
];
const hang = (_url, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new DOMException('The operation was aborted', 'AbortError'))));

let cache;
beforeEach(() => { cache = fakeCache(); vi.stubGlobal('caches', { default: cache }); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

async function call(host, { env = { NET_LIMIT: limiter() }, fetch = upstream(), ...opts } = {}) {
  const x = ctx();
  const res = await handleSsl(req(host), env, x, { fetch, liveTimeoutMs: 50, ctTimeoutMs: 50, ...opts });
  await Promise.all(x.waits);
  return res;
}

describe('checkHost', () => {
  it('accepts public hostnames, lowercased, without a trailing dot', () => {
    expect(checkHost('Example.COM.')).toBe('example.com');
    expect(checkHost('xn--bcher-kva.de')).toBe('xn--bcher-kva.de');
    expect(checkHost('a-b.c.example.co.id')).toBe('a-b.c.example.co.id');
  });
  it('rejects IPs, local names and junk', () => {
    for (const h of ['10.0.0.1', '192.168.1.1', '127.0.0.1', '169.254.169.254', '::1', '[::1]', '0x7f000001', '2130706433',
      'localhost', 'foo.localhost', 'printer.local', 'db.internal', 'x.test', 'router.lan', 'home.arpa', '1.0.0.10.in-addr.arpa',
      'example', '-bad.com', 'bad-.com', 'a_b.com', 'exa mple.com', 'https://example.com', 'example.com:443', 'example.com/x', '', 'a'.repeat(64) + '.com']) {
      expect(checkHost(h), h).toBeNull();
    }
  });
});

describe('parseCrtSh', () => {
  it('dedupes by serial, merges SANs, sorts newest first and normalises dates', () => {
    const { certs, total } = parseCrtSh(CRT, 50);
    expect(total).toBe(2);
    expect(certs.map(c => c.serial)).toEqual(['04aa', '03bb']);
    expect(certs[0]).toMatchObject({
      id: 2, issuer: "C=US, O=Let's Encrypt, CN=R11", commonName: 'example.com', sans: ['example.com', 'www.example.com'],
      notBefore: '2026-11-01T00:00:00Z', notAfter: '2027-01-30T23:59:59Z',
    });
  });
  it('caps the list', () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ ...CRT[2], id: i, serial_number: 's' + i, not_before: `2026-01-${String(i % 28 + 1).padStart(2, '0')}T00:00:00` }));
    const { certs, total, truncated } = parseCrtSh(many, 10);
    expect(total).toBe(30);
    expect(certs).toHaveLength(10);
    expect(truncated).toBe(true);
  });
});

describe('/api/ssl', () => {
  it('checks the site live and lists its CT certificates', async () => {
    const f = upstream();
    const res = await call('Example.com', { fetch: f });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-ssl-cache')).toBe('miss');
    const body = await res.json();
    expect(body.host).toBe('example.com');
    expect(body.live).toMatchObject({ ok: true, status: 301, location: 'https://www.example.com/' });
    expect(body.ct.status).toBe('ok');
    expect(body.ct.certs).toHaveLength(2);
    const urls = f.mock.calls.map(c => String(c[0]));
    expect(urls).toContain('https://example.com/');
    expect(urls).toContain('https://crt.sh/?q=example.com&output=json');
    const siteInit = f.mock.calls.find(c => String(c[0]) === 'https://example.com/')[1];
    expect(siteInit.redirect).toBe('manual');
  });

  it('serves a cache hit for an hour without any upstream call or rate-limit use', async () => {
    await call('example.com');
    const f = upstream();
    const env = { NET_LIMIT: limiter() };
    const res = await call('example.com', { fetch: f, env });
    expect(res.headers.get('x-ssl-cache')).toBe('hit');
    expect((await res.json()).ct.certs).toHaveLength(2);
    expect(f).not.toHaveBeenCalled();
    expect(env.NET_LIMIT.limit).not.toHaveBeenCalled();
  });

  it('checks again once the cached answer is older than an hour', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-25T00:00:00Z'));
    await call('example.com');
    vi.setSystemTime(new Date(Date.now() + SSL_FRESH_MS + 1000));
    const f = upstream();
    const res = await call('example.com', { fetch: f });
    expect(res.headers.get('x-ssl-cache')).toBe('miss');
    expect(f).toHaveBeenCalled();
  });

  it('reports a CT log timeout as temporarily unavailable and does not cache it', async () => {
    const res = await call('example.com', { fetch: upstream({ crt: hang }) });
    const body = await res.json();
    expect(body.live.ok).toBe(true);
    expect(body.ct).toEqual({ status: 'unavailable', reason: 'timeout' });
    expect(cache.store.size).toBe(0);
  });

  it('reports crt.sh errors and oversized answers', async () => {
    let body = await (await call('example.com', { fetch: upstream({ crt: () => new Response('Bad Gateway', { status: 502 }) }) })).json();
    expect(body.ct).toEqual({ status: 'unavailable', reason: 'upstream' });
    body = await (await call('example.org', { fetch: upstream({ crt: () => new Response('x'.repeat(2000)) }), ctMaxBytes: 1000 })).json();
    expect(body.ct).toEqual({ status: 'unavailable', reason: 'too-large' });
    body = await (await call('example.net', { fetch: upstream({ crt: () => new Response('<html>') }) })).json();
    expect(body.ct).toEqual({ status: 'unavailable', reason: 'upstream' });
  });

  it('classifies a site that times out, has a bad certificate or does not resolve', async () => {
    let body = await (await call('slow.example.com', { fetch: upstream({ site: hang }) })).json();
    expect(body.live).toMatchObject({ ok: false, error: 'timeout' });
    body = await (await call('bad.example.com', { fetch: upstream({ site: () => new Response('', { status: 526 }) }) })).json();
    expect(body.live).toMatchObject({ ok: false, error: 'tls', status: 526 });
    body = await (await call('tls.example.com', { fetch: upstream({ site: async () => { throw new Error('TLS peer certificate is not trusted'); } }) })).json();
    expect(body.live).toMatchObject({ ok: false, error: 'tls' });
    body = await (await call('nx.example.com', { fetch: upstream({ site: async () => { throw new Error('DNS lookup failed'); } }) })).json();
    expect(body.live).toMatchObject({ ok: false, error: 'dns' });
  });

  it('rejects invalid hosts and private IPs with 400 before any request', async () => {
    for (const h of [undefined, 'not a host', '10.0.0.1', '127.0.0.1', '192.168.0.10', '[::1]', 'localhost', 'https://example.com/']) {
      const f = upstream();
      const res = await call(h, { fetch: f });
      expect(res.status, String(h)).toBe(400);
      expect(f).not.toHaveBeenCalled();
    }
  });

  it('rate limits by IP (429) and fails closed without the binding (503)', async () => {
    expect((await call('example.com', { env: { NET_LIMIT: limiter(false) } })).status).toBe(429);
    expect((await call('example.org', { env: {} })).status).toBe(503);
  });

  it('is routed by the Worker and refuses other methods', async () => {
    vi.stubGlobal('fetch', upstream());
    const env = { NET_LIMIT: limiter(), ASSETS: { fetch: async () => new Response('') } };
    const x = ctx();
    const res = await worker.fetch(req('example.com'), env, x);
    await Promise.all(x.waits);
    expect(res.status).toBe(200);
    expect((await res.json()).ct.status).toBe('ok');
    expect((await worker.fetch(req('example.com', 'POST'), env, ctx())).status).toBe(405);
  });
});

describe('/api/ssl certificate sources and live-check edge cases', () => {
  const run = (fetchFn, url) => handleSsl(url ? new Request(url, { headers: { 'CF-Connecting-IP': '9.9.9.9' } }) : req('example.com'),
    { NET_LIMIT: limiter() }, ctx(), { fetch: fetchFn });

  it('uses Cert Spotter first and does not ask crt.sh when it answers', async () => {
    const f = upstream({ spotter: () => new Response(JSON.stringify(SPOTTER)) });
    const body = await (await run(f)).json();
    expect(body.ct.status).toBe('ok');
    expect(body.ct.source).toBe('certspotter');
    expect(body.ct.certs.map((c) => c.sha256)).toEqual(['bb22', 'aa11']);
    expect(body.ct.certs[0]).toMatchObject({ issuer: "C=US, O=Let's Encrypt, CN=R11", sans: ['example.com', 'www.example.com'], notAfter: '2027-01-30T23:59:59Z' });
    expect(f.mock.calls.some(([u]) => String(u).startsWith('https://crt.sh/'))).toBe(false);
  });

  it('falls back to crt.sh when Cert Spotter fails', async () => {
    const body = await (await run(upstream())).json();
    expect(body.ct.status).toBe('ok');
    expect(body.ct.source).toBe('crt.sh');
    expect(body.ct.certs).toHaveLength(2);
  });

  it("treats Cloudflare's 52x answers as a failed live check", async () => {
    // A different host each time, so the hour-long cache doesn't answer the next call.
    const at = async (status) => (await (await run(upstream({ site: () => new Response('', { status }) }), `https://x/api/ssl?host=s${status}.example.com`)).json()).live;
    expect(await at(522)).toMatchObject({ ok: false, error: 'timeout', status: 522 });
    expect(await at(521)).toMatchObject({ ok: false, error: 'network', status: 521 });
    expect(await at(200)).toMatchObject({ ok: true, status: 200 });
  });

  it("answers for its own domain without fetching itself", async () => {
    const f = upstream({ site: () => new Response('', { status: 522 }) });
    const body = await (await run(f, 'https://goodwebtools.com/api/ssl?host=goodwebtools.com')).json();
    expect(body.live).toMatchObject({ ok: true, self: true });
    expect(f.mock.calls.some(([u]) => String(u) === 'https://goodwebtools.com/')).toBe(false);
  });
});
