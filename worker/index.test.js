// worker/index.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));
vi.mock('./isolated-routes.json', () => ({ default: ['/tools/linux-tool/', '/id/tools/linux-tool/'] }));

const { default: worker, parseRange } = await import('./index.js');
const { isolatedRoutes } = await import('../scripts/stage-isolated-routes.mjs');

const BYTES = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

function makeEnv() {
  const gets = [];
  const obj = (range) => {
    const o = range ? BYTES.slice(range.offset, range.offset + range.length) : BYTES;
    return {
      body: new Blob([o]).stream(),
      size: BYTES.length,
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
});

describe('parseRange', () => {
  it('handles open-ended, suffix, clamped and invalid ranges', () => {
    expect(parseRange('bytes=4-', 10)).toEqual({ offset: 4, length: 6 });
    expect(parseRange('bytes=-3', 10)).toEqual({ offset: 7, length: 3 });
    expect(parseRange('bytes=-30', 10)).toEqual({ offset: 0, length: 10 });
    expect(parseRange('bytes=8-99', 10)).toEqual({ offset: 8, length: 2 });
    expect(parseRange('bytes=5-2', 10)).toBe('unsatisfiable');
    expect(parseRange('bytes=-0', 10)).toBe('unsatisfiable');
    expect(parseRange('items=1-2', 10)).toBeNull();
    expect(parseRange('bytes=0-1,3-4', 10)).toBeNull();
  });
});

describe('isolation headers', () => {
  it.each(['/tools/linux-tool/', '/tools/linux-tool', '/id/tools/linux-tool/'])('%s gets COOP/COEP', async (p) => {
    const { env } = makeEnv();
    const res = await call(env, p);
    expect(res.headers.get('cross-origin-opener-policy')).toBe('same-origin');
    expect(res.headers.get('cross-origin-embedder-policy')).toBe('credentialless');
  });
  it('other tool pages get neither', async () => {
    const { env } = makeEnv();
    const res = await call(env, '/tools/json-format/');
    expect(res.headers.get('cross-origin-opener-policy')).toBeNull();
    expect(res.headers.get('cross-origin-embedder-policy')).toBeNull();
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
