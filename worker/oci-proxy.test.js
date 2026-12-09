// worker/oci-proxy.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { parseOciPath, handleOci, handleNpm, officialMirrorPath } from './oci-proxy.js';

const SHA = 'sha256:' + 'a'.repeat(64);
const limiter = (success = true) => ({ limit: vi.fn(async () => ({ success })) });
const env = (extra = {}) => ({ REGISTRY_LIMIT: limiter(), ...extra });
const req = (path, init = {}) => new Request('https://goodwebtools.com' + path, init);
const memCache = () => {
  const m = new Map();
  return {
    m,
    match: vi.fn(async (r) => m.get(r.url)?.clone()),
    put: vi.fn(async (r, res) => { m.set(r.url, res); }),
  };
};
const ctx = () => ({ waitUntil: vi.fn((p) => p) });

describe('parseOciPath', () => {
  it('classifies manifests, blobs, tags and base', () => {
    expect(parseOciPath('/oci/docker.io/v2/library/alpine/manifests/3.20'))
      .toMatchObject({ registry: 'docker.io', kind: 'manifest', immutable: false, rest: '/v2/library/alpine/manifests/3.20' });
    expect(parseOciPath(`/oci/docker.io/v2/library/alpine/manifests/${SHA}`)).toMatchObject({ kind: 'manifest', immutable: true });
    expect(parseOciPath(`/oci/ghcr.io/v2/o/r/blobs/${SHA}`)).toMatchObject({ kind: 'blob', immutable: true });
    expect(parseOciPath('/oci/quay.io/v2/a/b/tags/list')).toMatchObject({ kind: 'tags', immutable: false });
    expect(parseOciPath('/oci/docker.io/v2/')).toMatchObject({ kind: 'base' });
  });
  it('rejects unknown registries, traversal and odd paths', () => {
    expect(parseOciPath('/oci/evil.com/v2/')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v2/../x')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v2/a/../b/manifests/1')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v2/a%2f..%2fb/manifests/1')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v2/a/blobs/notadigest')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v3/a/manifests/1')).toBeNull();
    expect(parseOciPath('/oci/docker.io/v2/a/uploads/1')).toBeNull();
    expect(parseOciPath('/other')).toBeNull();
  });
});

describe('handleOci gates', () => {
  it('405 on POST, 503 paused, 403 cross-site, 404 unknown', async () => {
    const f = vi.fn();
    expect((await handleOci(req('/oci/docker.io/v2/', { method: 'POST' }), env(), ctx(), { fetch: f })).status).toBe(405);
    const p = await handleOci(req('/oci/docker.io/v2/'), env({ BUILD_RELAY: 'off' }), ctx(), { fetch: f });
    expect(p.status).toBe(503);
    expect(await p.json()).toEqual({ error: 'paused' });
    expect((await handleOci(req('/oci/docker.io/v2/', { headers: { 'sec-fetch-site': 'cross-site' } }), env(), ctx(), { fetch: f })).status).toBe(403);
    expect((await handleOci(req('/oci/nope/v2/'), env(), ctx(), { fetch: f })).status).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });
  it('fails closed without or with a throwing limiter; 429 when limited', async () => {
    const f = vi.fn();
    const none = await handleOci(req('/oci/docker.io/v2/'), {}, ctx(), { fetch: f });
    expect(none.status).toBe(503);
    expect(await none.json()).toEqual({ error: 'unavailable' });
    const boom = { REGISTRY_LIMIT: { limit: async () => { throw new Error('x'); } } };
    expect((await handleOci(req('/oci/docker.io/v2/'), boom, ctx(), { fetch: f })).status).toBe(503);
    expect((await handleOci(req('/oci/docker.io/v2/'), { REGISTRY_LIMIT: limiter(false) }, ctx(), { fetch: f })).status).toBe(429);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('handleOci upstream', () => {
  const challenge = 'Bearer realm="https://auth.docker.io/token",service="registry.docker.io",scope="repository:library/alpine:pull"';

  it('does the token dance and forwards Accept', async () => {
    const calls = [];
    const f = vi.fn(async (u, init) => {
      calls.push([String(u), init]);
      if (String(u).startsWith('https://auth.docker.io/token')) {
        return Response.json({ token: 'tok1', expires_in: 300 });
      }
      if (new Headers(init.headers).get('authorization') === 'Bearer tok1') {
        return new Response('{"m":1}', { headers: { 'content-type': 'application/vnd.oci.image.manifest.v1+json', 'docker-content-digest': SHA, 'set-cookie': 'a=b', etag: '"e"' } });
      }
      return new Response('', { status: 401, headers: { 'www-authenticate': challenge } });
    });
    const res = await handleOci(req('/oci/docker.io/v2/library/alpine/manifests/3.20', { headers: { accept: 'application/vnd.oci.image.manifest.v1+json' } }), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"m":1}');
    expect(res.headers.get('docker-content-digest')).toBe(SHA);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(calls[0][0]).toBe('https://registry-1.docker.io/v2/library/alpine/manifests/3.20');
    expect(new Headers(calls[0][1].headers).get('accept')).toBe('application/vnd.oci.image.manifest.v1+json');
    const tokenUrl = new URL(calls[1][0]);
    expect(tokenUrl.searchParams.get('service')).toBe('registry.docker.io');
    expect(tokenUrl.searchParams.get('scope')).toBe('repository:library/alpine:pull');
    expect(calls).toHaveLength(3);

    // second call reuses the cached token: no 401, no token request
    f.mockClear();
    const again = await handleOci(req('/oci/docker.io/v2/library/alpine/manifests/3.20'), env(), ctx(), { fetch: f, cache: null });
    expect(again.status).toBe(200);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('uses DOCKERHUB_TOKEN as Basic auth on the token request only, never in the response', async () => {
    const seen = [];
    const f = vi.fn(async (u, init) => {
      seen.push([String(u), new Headers(init.headers).get('authorization')]);
      if (String(u).startsWith('https://auth.docker.io/')) return Response.json({ token: 'tok2' });
      if (new Headers(init.headers).get('authorization') === 'Bearer tok2') return new Response('ok');
      return new Response('', { status: 401, headers: { 'www-authenticate': challenge.replace('alpine', 'busybox') } });
    });
    const res = await handleOci(req('/oci/docker.io/v2/library/busybox/manifests/1'), env({ DOCKERHUB_TOKEN: 'user:secret' }), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    const tokenCall = seen.find(([u]) => u.startsWith('https://auth.docker.io/'));
    expect(tokenCall[1]).toBe('Basic ' + btoa('user:secret'));
    expect(seen.filter(([u]) => !u.startsWith('https://auth.docker.io/')).every(([, a]) => !a || a.startsWith('Bearer'))).toBe(true);
    const dump = JSON.stringify([...res.headers]) + (await res.text());
    expect(dump).not.toContain('secret');
    expect(dump).not.toContain(btoa('user:secret'));
  });

  it('no Basic header without DOCKERHUB_TOKEN', async () => {
    const seen = [];
    const f = vi.fn(async (u, init) => {
      seen.push([String(u), new Headers(init.headers).get('authorization')]);
      if (String(u).startsWith('https://auth.docker.io/')) return Response.json({ token: 'tok3' });
      if (new Headers(init.headers).get('authorization')) return new Response('ok');
      return new Response('', { status: 401, headers: { 'www-authenticate': challenge.replace('alpine', 'redis') } });
    });
    await handleOci(req('/oci/docker.io/v2/library/redis/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(seen.find(([u]) => u.startsWith('https://auth.docker.io/'))[1]).toBeNull();
  });

  it('refuses a token realm on a non-allowed host', async () => {
    const f = vi.fn(async () => new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer realm="https://evil.example/token",service="x"' } }));
    const res = await handleOci(req('/oci/docker.io/v2/library/nginx/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'auth' });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('maps 401 after token to auth, 429 to rate, passes 404', async () => {
    const still401 = vi.fn(async (u) => (String(u).startsWith('https://auth.docker.io/')
      ? Response.json({ token: 't' })
      : new Response('', { status: 401, headers: { 'www-authenticate': challenge } })));
    const a = await handleOci(req('/oci/docker.io/v2/library/private1/manifests/1'), env(), ctx(), { fetch: still401, cache: null });
    expect(a.status).toBe(401);
    expect(await a.json()).toEqual({ error: 'auth' });

    const r429 = vi.fn(async () => new Response('slow', { status: 429 }));
    const b = await handleOci(req('/oci/ghcr.io/v2/o/r/manifests/1'), env(), ctx(), { fetch: r429, cache: null });
    expect(b.status).toBe(429);
    expect(await b.json()).toEqual({ error: 'rate' });

    const r404 = vi.fn(async () => new Response('{"errors":[]}', { status: 404, headers: { 'content-type': 'application/json' } }));
    expect((await handleOci(req('/oci/ghcr.io/v2/o/r/manifests/zzz'), env(), ctx(), { fetch: r404, cache: null })).status).toBe(404);
  });

  it('follows a blob redirect to an allowed CDN without Authorization; refuses others', async () => {
    const seen = [];
    const f = vi.fn(async (u, init) => {
      const h = new Headers(init.headers);
      seen.push([String(u), h.get('authorization')]);
      if (String(u).startsWith('https://registry-1.docker.io/')) {
        if (!h.get('authorization')) return new Response('', { status: 401, headers: { 'www-authenticate': challenge.replace('alpine', 'blobby') } });
        return new Response(null, { status: 307, headers: { location: 'https://production.cloudflare.docker.com/x?sig=1' } });
      }
      if (String(u).startsWith('https://auth.docker.io/')) return Response.json({ token: 'bt' });
      return new Response('BLOB', { headers: { 'content-type': 'application/octet-stream', 'content-length': '4' } });
    });
    const res = await handleOci(req(`/oci/docker.io/v2/library/blobby/blobs/${SHA}`), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('BLOB');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(seen.at(-1)).toEqual(['https://production.cloudflare.docker.com/x?sig=1', null]);

    const evil = vi.fn(async () => new Response(null, { status: 307, headers: { location: 'https://evil.example/x' } }));
    const bad = await handleOci(req(`/oci/ghcr.io/v2/o/r/blobs/${SHA}`), env(), ctx(), { fetch: evil, cache: null });
    expect(bad.status).toBe(502);
    expect(evil).toHaveBeenCalledTimes(1);
  });

  it('refuses a token realm on another registry\'s or a RUN host', async () => {
    const f = vi.fn(async () => new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer realm="https://github.com/token",service="x"' } }));
    const res = await handleOci(req('/oci/docker.io/v2/library/nginx2/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(401);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('refuses a redirect to an allowlisted RUN host', async () => {
    const f = vi.fn(async () => new Response(null, { status: 307, headers: { location: 'https://github.com/x' } }));
    const res = await handleOci(req(`/oci/ghcr.io/v2/o/r/blobs/${SHA}`), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(502);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('retries a challenge against the redirect target that issued it', async () => {
    const seen = [];
    const f = vi.fn(async (u, init) => {
      const url = String(u);
      const auth = new Headers(init.headers).get('authorization');
      seen.push([url, auth]);
      if (url.startsWith('https://ghcr.io/v2/')) return new Response(null, { status: 307, headers: { location: 'https://pkg-containers.githubusercontent.com/v2/o/hop/manifests/1' } });
      if (url.startsWith('https://ghcr.io/token')) return Response.json({ token: 'hoptok' });
      if (auth === 'Bearer hoptok') return new Response('OK');
      return new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer realm="https://ghcr.io/token",service="ghcr.io",scope="repository:o/hop:pull"' } });
    });
    const res = await handleOci(req('/oci/ghcr.io/v2/o/hop/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(seen.at(-1)).toEqual(['https://pkg-containers.githubusercontent.com/v2/o/hop/manifests/1', 'Bearer hoptok']);
  });

  it('serves an immutable blob from cache without fetching, stores only 200s', async () => {
    const cache = memCache();
    const f = vi.fn(async () => new Response('DATA', { headers: { 'content-length': '4' } }));
    const path = `/oci/ghcr.io/v2/o/cached/blobs/${SHA}`;
    const first = await handleOci(req(path), env(), ctx(), { fetch: f, cache });
    expect(await first.text()).toBe('DATA');
    expect(cache.put).toHaveBeenCalledTimes(1);
    f.mockClear();
    const second = await handleOci(req(path), env(), ctx(), { fetch: f, cache });
    expect(await second.text()).toBe('DATA');
    expect(f).not.toHaveBeenCalled();

    const f404 = vi.fn(async () => new Response('no', { status: 404 }));
    await handleOci(req('/oci/ghcr.io/v2/o/missing/manifests/1'), env(), ctx(), { fetch: f404, cache });
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('keys manifest cache by Accept and supports HEAD', async () => {
    const cache = memCache();
    const f = vi.fn(async () => new Response('M', { headers: { 'content-type': 'x/y', 'content-length': '1' } }));
    await handleOci(req('/oci/ghcr.io/v2/o/m/manifests/1', { headers: { accept: 'a/1' } }), env(), ctx(), { fetch: f, cache });
    await handleOci(req('/oci/ghcr.io/v2/o/m/manifests/1', { headers: { accept: 'a/2' } }), env(), ctx(), { fetch: f, cache });
    expect(f).toHaveBeenCalledTimes(2);
    f.mockClear();
    const head = await handleOci(req('/oci/ghcr.io/v2/o/m/manifests/1', { method: 'HEAD', headers: { accept: 'a/1' } }), env(), ctx(), { fetch: f, cache });
    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe('x/y');
    expect(f).not.toHaveBeenCalled();
  });
});

describe('handleOci hardening', () => {
  const challenge = (repo) => `Bearer realm="https://auth.docker.io/token",service="registry.docker.io",scope="repository:library/${repo}:pull"`;

  it('retries the token request anonymously when DOCKERHUB_TOKEN is rejected', async () => {
    const tokenAuth = [];
    const f = vi.fn(async (u, init) => {
      const auth = new Headers(init.headers).get('authorization');
      if (String(u).startsWith('https://auth.docker.io/')) {
        tokenAuth.push(auth);
        return auth ? new Response('denied', { status: 401 }) : Response.json({ token: 'anon' });
      }
      if (auth === 'Bearer anon') return new Response('ok');
      return new Response('', { status: 401, headers: { 'www-authenticate': challenge('revoked') } });
    });
    const res = await handleOci(req('/oci/docker.io/v2/library/revoked/manifests/1'), env({ DOCKERHUB_TOKEN: 'user:bad' }), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(tokenAuth).toEqual(['Basic ' + btoa('user:bad'), null]);
  });

  it('does not retry an anonymous token request that is refused', async () => {
    let tokenCalls = 0;
    const f = vi.fn(async (u) => {
      if (String(u).startsWith('https://auth.docker.io/')) { tokenCalls++; return new Response('no', { status: 403 }); }
      return new Response('', { status: 401, headers: { 'www-authenticate': challenge('anonref') } });
    });
    const res = await handleOci(req('/oci/docker.io/v2/library/anonref/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(401);
    expect(tokenCalls).toBe(1);
  });

  it('caches only responses with a content-length of at most 64 MB', async () => {
    const cache = memCache();
    const blob = (n) => `/oci/ghcr.io/v2/o/size${n}/blobs/${SHA}`;
    await handleOci(req(blob(1)), env(), ctx(), { fetch: vi.fn(async () => new Response('DATA')), cache });
    expect(cache.put).not.toHaveBeenCalled();
    const big = String(64 * 1024 * 1024 + 1);
    await handleOci(req(blob(2)), env(), ctx(), { fetch: vi.fn(async () => new Response('DATA', { headers: { 'content-length': big } })), cache });
    expect(cache.put).not.toHaveBeenCalled();
    await handleOci(req(blob(3)), env(), ctx(), { fetch: vi.fn(async () => new Response('DATA', { headers: { 'content-length': String(64 * 1024 * 1024) } })), cache });
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('versions the cache key and caches a by-digest response only when its digest matches', async () => {
    const cache = memCache();
    const other = 'sha256:' + 'b'.repeat(64);
    const send = (digest) => vi.fn(async () => new Response('D', { headers: { 'content-length': '1', 'docker-content-digest': digest } }));
    await handleOci(req(`/oci/ghcr.io/v2/o/dg/blobs/${SHA}`), env(), ctx(), { fetch: send(other), cache });
    await handleOci(req(`/oci/ghcr.io/v2/o/dg/manifests/${SHA}`), env(), ctx(), { fetch: send(other), cache });
    expect(cache.put).not.toHaveBeenCalled();
    await handleOci(req(`/oci/ghcr.io/v2/o/dg/blobs/${SHA}`), env(), ctx(), { fetch: send(SHA), cache });
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect([...cache.m.keys()][0]).toBe(`https://oci-cache.gwt.invalid/v1/ghcr.io/v2/o/dg/blobs/${SHA}?accept=`);
    // A tag manifest's digest is whatever the tag points at: cached regardless.
    await handleOci(req('/oci/ghcr.io/v2/o/dg/manifests/latest'), env(), ctx(), { fetch: send(other), cache });
    expect(cache.put).toHaveBeenCalledTimes(2);
  });
});

describe('handleOci Docker Hub rate-limit fallback', () => {
  const hubChallenge = (repo) => `Bearer realm="https://auth.docker.io/token",service="registry.docker.io",scope="repository:${repo}:pull"`;
  const ecrChallenge = (repo) => `Bearer realm="https://public.ecr.aws/token/",service="public.ecr.aws",scope="aws:repository:${repo}:pull"`;

  /** Docker Hub answers `hubStatus` (or 429 from the token endpoint); ECR does its own token dance. */
  const upstream = ({ hubStatus = 429, tokenRate = false, ecr = () => new Response('M', { headers: { 'content-type': 'x/y', 'content-length': '1', 'docker-content-digest': SHA, 'set-cookie': 'a=b' } }) } = {}) => {
    const seen = [];
    const f = vi.fn(async (u, init) => {
      const url = String(u);
      const auth = new Headers(init.headers).get('authorization');
      seen.push([url, auth]);
      if (url.startsWith('https://auth.docker.io/')) return tokenRate ? new Response('', { status: 429 }) : Response.json({ token: 'hub' });
      if (url.startsWith('https://registry-1.docker.io/')) {
        if (tokenRate && !auth) return new Response('', { status: 401, headers: { 'www-authenticate': hubChallenge('library/x') } });
        return new Response('{"errors":[]}', { status: hubStatus, headers: { 'content-type': 'application/json' } });
      }
      if (url.startsWith('https://public.ecr.aws/token/')) return Response.json({ token: 'ecr' });
      if (url.startsWith('https://public.ecr.aws/v2/')) {
        if (auth !== 'Bearer ecr') return new Response('', { status: 401, headers: { 'www-authenticate': ecrChallenge('docker/library/x') } });
        return ecr(url);
      }
      if (url.startsWith('https://d2glxqk2uabbnd.cloudfront.net/')) return new Response('BLOB', { headers: { 'content-length': '4' } });
      return new Response('', { status: 599 });
    });
    return { f, seen };
  };

  it('maps official images to the ECR Public mirror path only', () => {
    expect(officialMirrorPath('/v2/library/node/manifests/22-slim')).toBe('/v2/docker/library/node/manifests/22-slim');
    expect(officialMirrorPath(`/v2/library/node/blobs/${SHA}`)).toBe(`/v2/docker/library/node/blobs/${SHA}`);
    expect(officialMirrorPath('/v2/bitnami/redis/manifests/7')).toBeNull();
    expect(officialMirrorPath('/v2/library/a/b/manifests/1')).toBeNull();
    expect(officialMirrorPath('/v2/library/node/tags/list')).toBeNull();
  });

  it('serves a rate-limited library manifest from ECR Public and caches it under the docker.io key', async () => {
    const cache = memCache();
    const { f, seen } = upstream();
    const res = await handleOci(req('/oci/docker.io/v2/library/fbm/manifests/3.20', { headers: { accept: 'x/y' } }),
      env({ DOCKERHUB_TOKEN: 'user:secret' }), ctx(), { fetch: f, cache });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('M');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(seen.at(-1)).toEqual(['https://public.ecr.aws/v2/docker/library/fbm/manifests/3.20', 'Bearer ecr']);
    // DOCKERHUB_TOKEN never leaves for ECR.
    expect(seen.filter(([u]) => u.includes('ecr.aws')).every(([, a]) => !a || a === 'Bearer ecr')).toBe(true);
    expect([...cache.m.keys()]).toEqual(['https://oci-cache.gwt.invalid/v1/docker.io/v2/library/fbm/manifests/3.20?accept=x%2Fy']);
    f.mockClear();
    const again = await handleOci(req('/oci/docker.io/v2/library/fbm/manifests/3.20', { headers: { accept: 'x/y' } }), env(), ctx(), { fetch: f, cache });
    expect(await again.text()).toBe('M');
    expect(f).not.toHaveBeenCalled();
  });

  it('falls back when the Docker Hub token endpoint answers 429', async () => {
    const { f, seen } = upstream({ tokenRate: true });
    const res = await handleOci(req('/oci/docker.io/v2/library/fbtok/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(seen.at(-1)[0]).toBe('https://public.ecr.aws/v2/docker/library/fbtok/manifests/1');
  });

  it('falls back for blobs and follows only ECR Public\'s CDN redirect', async () => {
    const { f, seen } = upstream({ ecr: () => new Response(null, { status: 307, headers: { location: 'https://d2glxqk2uabbnd.cloudfront.net/blob?sig=1' } }) });
    const res = await handleOci(req(`/oci/docker.io/v2/library/fbblob/blobs/${SHA}`), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('BLOB');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(seen.at(-1)).toEqual(['https://d2glxqk2uabbnd.cloudfront.net/blob?sig=1', null]);

    const evil = upstream({ ecr: () => new Response(null, { status: 307, headers: { location: 'https://production.cloudflare.docker.com/x' } }) });
    const bad = await handleOci(req(`/oci/docker.io/v2/library/fbevil/blobs/${SHA}`), env(), ctx(), { fetch: evil.f, cache: null });
    expect(bad.status).toBe(429);
    expect(evil.seen.some(([u]) => u.startsWith('https://production.cloudflare.docker.com/'))).toBe(false);
  });

  it('keeps the rate error for non-library repositories', async () => {
    const { f, seen } = upstream();
    const res = await handleOci(req('/oci/docker.io/v2/bitnami/redis/manifests/7'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate' });
    expect(seen.some(([u]) => u.includes('ecr.aws'))).toBe(false);
  });

  it('does not fall back on 404 or 401', async () => {
    for (const hubStatus of [404, 401]) {
      const { f, seen } = upstream({ hubStatus });
      const res = await handleOci(req(`/oci/docker.io/v2/library/fb${hubStatus}/manifests/1`), env(), ctx(), { fetch: f, cache: null });
      expect(res.status).toBe(hubStatus);
      expect(seen.some(([u]) => u.includes('ecr.aws'))).toBe(false);
    }
  });

  it('returns the rate error when the mirror does not have the image either', async () => {
    const { f } = upstream({ ecr: () => new Response('', { status: 404 }) });
    const res = await handleOci(req('/oci/docker.io/v2/library/fbmissing/manifests/1'), env(), ctx(), { fetch: f, cache: null });
    expect(res.status).toBe(429);
  });
});

describe('handleNpm', () => {
  it('rewrites dist.tarball in packuments', async () => {
    const doc = { name: 'left-pad', versions: { '1.0.0': { dist: { tarball: 'https://registry.npmjs.org/left-pad/-/left-pad-1.0.0.tgz', shasum: 'x' } } } };
    const f = vi.fn(async () => Response.json(doc, { headers: { etag: '"x"' } }));
    const res = await handleNpm(req('/pkg/npm/left-pad'), env(), ctx(), { fetch: f, cache: null });
    expect(f.mock.calls[0][0]).toBe('https://registry.npmjs.org/left-pad');
    const body = await res.json();
    expect(body.versions['1.0.0'].dist.tarball).toBe('http://registry.npmjs.org.pkg.gwt/left-pad/-/left-pad-1.0.0.tgz');
    expect(res.headers.get('cache-control')).toBe('public, max-age=300');
    expect(Number(res.headers.get('content-length'))).toBe(new TextEncoder().encode(JSON.stringify(body)).byteLength);
  });
  it('streams tarballs untouched and caches them immutable', async () => {
    const cache = memCache();
    const f = vi.fn(async () => new Response('TGZ', { headers: { 'content-type': 'application/octet-stream', 'content-length': '3' } }));
    const res = await handleNpm(req('/pkg/npm/left-pad/-/left-pad-1.0.0.tgz'), env(), ctx(), { fetch: f, cache });
    expect(await res.text()).toBe('TGZ');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(cache.put).toHaveBeenCalledTimes(1);
  });
  it('handles scoped names, rejects traversal and non-GET, honours the gates', async () => {
    const f = vi.fn(async () => Response.json({}));
    expect((await handleNpm(req('/pkg/npm/@types%2fnode'), env(), ctx(), { fetch: f, cache: null })).status).toBe(200);
    expect((await handleNpm(req('/pkg/npm/@s%2f..'), env(), ctx(), { fetch: f, cache: null })).status).toBe(404);
    expect((await handleNpm(req('/pkg/npm/x', { method: 'POST' }), env(), ctx(), { fetch: f })).status).toBe(405);
    expect((await handleNpm(req('/pkg/npm/x'), env({ BUILD_RELAY: 'off' }), ctx(), { fetch: f })).status).toBe(503);
    expect((await handleNpm(req('/pkg/npm/x'), {}, ctx(), { fetch: f })).status).toBe(503);
  });
});
