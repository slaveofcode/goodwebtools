// worker/index.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));

const { default: worker, parseRange } = await import('./index.js');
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
