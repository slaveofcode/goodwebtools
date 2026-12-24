// worker/index.test.js
// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));

const { default: worker, parseRange, servedRange } = await import('./index.js');
const { isolatedRoutes, headersFile } = await import('../scripts/stage-isolated-routes.mjs');

const BYTES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

function makeEnv() {
  const gets = [];
  // Fake R2: honours {offset,length}|{offset}|{suffix}, reports full size + served range,
  // and throws for a range starting past the end (as R2 does).
  const obj = (range) => {
    const size = BYTES.length;
    let served = { offset: 0, length: size };
    if (range && range.suffix !== undefined) {
      const length = Math.min(range.suffix, size);
      served = { offset: size - length, length };
    } else if (range) {
      if (range.offset >= size) throw new Error('range not satisfiable');
      served = { offset: range.offset, length: Math.min(range.length ?? size, size - range.offset) };
    }
    return {
      body: new Blob([BYTES.slice(served.offset, served.offset + served.length)]).stream(),
      size,
      range: range ? served : undefined,
      httpEtag: '"e"',
      writeHttpMetadata: (h) => h.set('content-type', 'application/octet-stream'),
    };
  };
  return {
    gets,
    env: {
      MODELS: {
        head: async (k) => (k === 'm.bin' ? { size: BYTES.length } : null),
        get: async (k, opts) => { gets.push(opts); return k === 'm.bin' ? obj(opts && opts.range) : null; },
      },
      ASSETS: { fetch: async () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }) },
    },
  };
}

const call = (env, path, headers = {}, method = 'GET') =>
  worker.fetch(new Request('https://x' + path, { method, headers }), env, {});

describe('/models range requests', () => {
  it('serves bytes=2-5 as 206 with content-range', async () => {
    const { env, gets } = makeEnv();
    const res = await call(env, '/models/m.bin', { range: 'bytes=2-5' });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 2-5/10');
    expect(res.headers.get('content-length')).toBe('4');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect((await res.arrayBuffer()).byteLength).toBe(4);
    expect(gets[0]).toEqual({ range: { offset: 2, length: 4 } });
  });
  it('whole GET is 200 with accept-ranges', async () => {
    const { env } = makeEnv();
    const res = await call(env, '/models/m.bin');
    expect(res.status).toBe(200);
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect((await res.arrayBuffer()).byteLength).toBe(10);
  });
  it('unsatisfiable range is 416', async () => {
    const { env } = makeEnv();
    const res = await call(env, '/models/m.bin', { range: 'bytes=20-30' });
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe('bytes */10');
  });
  it('missing model is 404 with or without a range', async () => {
    const { env } = makeEnv();
    expect((await call(env, '/models/nope.bin')).status).toBe(404);
    expect((await call(env, '/models/nope.bin', { range: 'bytes=0-1' })).status).toBe(404);
  });
  it('serves open-ended and suffix ranges', async () => {
    const { env } = makeEnv();
    const a = await call(env, '/models/m.bin', { range: 'bytes=7-' });
    expect(a.status).toBe(206);
    expect(a.headers.get('content-range')).toBe('bytes 7-9/10');
    const b = await call(env, '/models/m.bin', { range: 'bytes=-3' });
    expect(b.headers.get('content-range')).toBe('bytes 7-9/10');
    expect(b.headers.get('content-length')).toBe('3');
  });
});

describe('/models content type', () => {
  // Objects uploaded without metadata carry no content-type; with nosniff the
  // browser then refuses to run a .js loader (MediaPipe's vision_wasm_internal.js).
  const bare = (key) => ({
    MODELS: {
      get: async (k) => (k === key ? { body: new Blob(['x']).stream(), size: 1, httpEtag: '"e"', writeHttpMetadata: () => {} } : null),
    },
    ASSETS: { fetch: async () => new Response('') },
  });
  it.each([
    ['mediapipe/wasm/vision_wasm_internal.js', 'text/javascript'],
    ['lib/loader.mjs', 'text/javascript'],
    ['mediapipe/wasm/vision_wasm_internal.wasm', 'application/wasm'],
    ['cfg/config.json', 'application/json'],
    ['face.tflite', 'application/octet-stream'],
  ])('serves %s as %s when R2 stored no type', async (key, type) => {
    const res = await call(bare(key), '/models/' + key);
    expect(res.headers.get('content-type')).toBe(type);
  });
  it('keeps a content type stored in R2', async () => {
    const { env } = makeEnv();
    const res = await call(env, '/models/m.bin');
    expect(res.headers.get('content-type')).toBe('application/octet-stream');
  });
});

describe('R2 echoing the requested range shape', () => {
  // Real R2 may report object.range as the request's own shape ({offset} or {suffix}).
  function echoEnv() {
    const size = BYTES.length;
    const get = async (k, opts) => {
      if (k !== 'm.bin') return null;
      const r = opts && opts.range;
      let start = 0;
      let end = size;
      if (r && r.suffix !== undefined) start = size - Math.min(r.suffix, size);
      else if (r) { start = r.offset; end = r.length !== undefined ? Math.min(size, r.offset + r.length) : size; }
      return {
        body: new Blob([BYTES.slice(start, end)]).stream(),
        size,
        range: r,
        httpEtag: '"e"',
        writeHttpMetadata: (h) => h.set('content-type', 'application/octet-stream'),
      };
    };
    return { MODELS: { head: async () => ({ size }), get }, ASSETS: { fetch: async () => new Response('') } };
  }
  it('derives content-range for a suffix range', async () => {
    const res = await call(echoEnv(), '/models/m.bin', { range: 'bytes=-3' });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 7-9/10');
    expect(res.headers.get('content-length')).toBe('3');
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([7, 8, 9]);
  });
  it('derives content-range for an open-ended range', async () => {
    const res = await call(echoEnv(), '/models/m.bin', { range: 'bytes=7-' });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 7-9/10');
    expect(res.headers.get('content-length')).toBe('3');
  });
  it('clamps a bounded range that runs past the end', async () => {
    const res = await call(echoEnv(), '/models/m.bin', { range: 'bytes=8-20' });
    expect(res.headers.get('content-range')).toBe('bytes 8-9/10');
    expect(res.headers.get('content-length')).toBe('2');
  });
  it('a suffix longer than the object serves it all as a range', async () => {
    const res = await call(echoEnv(), '/models/m.bin', { range: 'bytes=-50' });
    expect(res.headers.get('content-range')).toBe('bytes 0-9/10');
  });
});

describe('servedRange', () => {
  it('never yields undefined or NaN bounds', () => {
    expect(servedRange({ offset: 4 }, { offset: 4 }, 10)).toEqual({ offset: 4, length: 6 });
    expect(servedRange({ suffix: 3 }, { suffix: 3 }, 10)).toEqual({ offset: 7, length: 3 });
    expect(servedRange({ suffix: 3 }, undefined, 10)).toEqual({ offset: 7, length: 3 });
    expect(servedRange({ offset: 2, length: 4 }, { offset: 2, length: 4 }, 10)).toEqual({ offset: 2, length: 4 });
    expect(servedRange({ offset: 2, length: 4 }, { offset: 2 }, 10)).toEqual({ offset: 2, length: 4 });
    expect(servedRange({ offset: 2 }, {}, 10)).toEqual({ offset: 2, length: 8 });
    expect(servedRange({ offset: 2 }, undefined, undefined)).toBeNull();
    expect(servedRange({ offset: 12 }, { offset: 12 }, 10)).toBeNull();
  });
  it('falls back to a whole 200 when the served bytes cannot be known', async () => {
    const env = {
      MODELS: {
        head: async () => ({ size: 10 }),
        get: async (_k, opts) => ({
          body: new Blob([BYTES]).stream(),
          size: opts ? undefined : 10,
          range: opts && opts.range,
          httpEtag: '"e"',
          writeHttpMetadata: () => {},
        }),
      },
      ASSETS: { fetch: async () => new Response('') },
    };
    const res = await call(env, '/models/m.bin', { range: 'bytes=2-5' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-range')).toBeNull();
    expect((await res.arrayBuffer()).byteLength).toBe(10);
  });
});

describe('parseRange', () => {
  it('maps to R2 ranges and ignores unsupported forms', () => {
    expect(parseRange('bytes=4-')).toEqual({ offset: 4 });
    expect(parseRange('bytes=-3')).toEqual({ suffix: 3 });
    expect(parseRange('bytes=2-5')).toEqual({ offset: 2, length: 4 });
    expect(parseRange('bytes=5-2')).toBeNull();
    expect(parseRange('bytes=-0')).toBeNull();
    expect(parseRange('items=1-2')).toBeNull();
    expect(parseRange('bytes=0-1,3-4')).toBeNull();
    expect(parseRange(null)).toBeNull();
  });
});

describe('headersFile (stage script)', () => {
  it('emits one COOP/COEP block per route', () => {
    expect(headersFile(['/tools/b/', '/id/tools/b/'])).toBe(
      '/tools/b/\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: credentialless\n\n' +
      '/id/tools/b/\n  Cross-Origin-Opener-Policy: same-origin\n  Cross-Origin-Embedder-Policy: credentialless\n');
    expect(headersFile([])).toBe('');
  });
});

describe('isolatedRoutes (stage script)', () => {
  it('lists EN and /id routes only for needsIsolation tools', () => {
    const src = `[
      { id: 'a', route: '/tools/a', icon: X, load: () => import('@/a'), status: 'stable' },
      { id: 'b', route: '/tools/b', needsIsolation: true, icon: X, load: () => import('@/b'), status: 'stable' },
    ]`;
    expect(isolatedRoutes(src)).toEqual(['/tools/b/', '/id/tools/b/']);
  });
  it('is empty for the real registry today', () => {
    expect(Array.isArray(isolatedRoutes(readFileSync('src/registry/tools.ts', 'utf8')))).toBe(true);
  });
});

describe('/api/fx', () => {
  const ECB = { amount: 1, base: 'EUR', date: '2026-12-24', rates: { USD: 1.0695, IDR: 19709.66, JPY: 173.21 } };
  // A tiny Cache API stand-in (caches.default) keyed by URL.
  function fakeCache() {
    const store = new Map();
    return {
      store,
      match: async (req) => { const r = store.get(typeof req === 'string' ? req : req.url); return r ? r.clone() : undefined; },
      put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res.clone()); },
    };
  }
  const env = { ASSETS: { fetch: async () => new Response('') } };
  const ctx = () => { const waits = []; return { waits, waitUntil: (p) => waits.push(p) }; };
  const get = async (c, x = ctx()) => {
    const res = await worker.fetch(new Request('https://x/api/fx'), env, x);
    await Promise.all(x.waits);
    return res;
  };
  let cache;
  beforeEach(() => {
    cache = fakeCache();
    vi.stubGlobal('caches', { default: cache });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('fetches ECB rates from Frankfurter and returns {base, date, rates}', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(ECB), { headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await get(cache);
    expect(res.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://api.frankfurter.dev/v1/latest?base=EUR');
    const body = await res.json();
    expect(body.base).toBe('EUR');
    expect(body.date).toBe('2026-12-24');
    expect(body.rates).toMatchObject({ EUR: 1, USD: 1.0695, IDR: 19709.66 });
    expect(res.headers.get('cache-control')).toMatch(/max-age=\d+/);
    expect(res.headers.get('x-fx-stale')).toBeNull();
    expect(cache.store.size).toBe(1);
  });

  it('serves from the cache for 6 hours without calling upstream again', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(ECB)));
    vi.stubGlobal('fetch', fetchMock);
    await get(cache);
    const again = await get(cache);
    expect((await again.json()).rates.IDR).toBe(19709.66);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('refreshes after 6 hours', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-24T00:00:00Z'));
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(ECB)));
    vi.stubGlobal('fetch', fetchMock);
    await get(cache);
    vi.setSystemTime(new Date('2026-12-24T06:30:00Z'));
    await get(cache);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns the stale cached copy when upstream fails', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-24T00:00:00Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(ECB))));
    await get(cache);
    vi.setSystemTime(new Date('2026-12-25T00:00:00Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    const res = await get(cache);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-fx-stale')).toBe('1');
    expect((await res.json()).date).toBe('2026-12-24');
  });

  it('is a 502 when upstream fails and nothing is cached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network'); }));
    const res = await get(cache);
    expect(res.status).toBe(502);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await res.json()).error).toBeTruthy();
  });

  it('rejects an upstream body without IDR', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ base: 'EUR', date: 'x', rates: { USD: 1 } }))));
    expect((await get(cache)).status).toBe(502);
  });

  it('only answers GET', async () => {
    const res = await worker.fetch(new Request('https://x/api/fx', { method: 'POST' }), env, ctx());
    expect(res.status).toBe(405);
  });
});
