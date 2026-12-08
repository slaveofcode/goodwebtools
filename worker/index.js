/**
 * GoodWebTools edge Worker.
 *
 * Serves ML model files from an R2 bucket at /models/* (no 25 MB asset limit,
 * same-origin so the privacy promise holds), and delegates every other request
 * to the static Astro build via the ASSETS binding. Cloudflare only invokes
 * this Worker for requests that don't match a prebuilt static asset, so static
 * pages are still served directly.
 *
 * It also hosts a tiny WebRTC signaling rendezvous at /api/signal/<roomId> (a
 * Durable Object), used by the P2P tools to exchange the ~2KB SDP/ICE handshake.
 * Media and file bytes travel peer-to-peer and never reach this Worker.
 */
export { SignalRoom } from './signal-room.js';
import { handleReport } from './report.js';
import isolatedRoutes from './isolated-routes.json';

const ISOLATED = new Set(isolatedRoutes);

/** Parse a single `Range: bytes=…` header against `size`. Returns null (no/ignored range),
 *  'unsatisfiable', or `{ offset, length }`. */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec((header || '').trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start;
  let end;
  if (m[1] === '') {
    const n = Number(m[2]);
    if (n === 0) return 'unsatisfiable';
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return 'unsatisfiable';
  return { offset: start, length: end - start + 1 };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/signal/')) {
      if (request.headers.get('Upgrade') !== 'websocket') {
        return new Response('Expected WebSocket', { status: 426 });
      }
      const roomId = url.pathname.slice('/api/signal/'.length);
      if (!/^[a-z0-9]{6,32}$/.test(roomId)) {
        return new Response('Bad room id', { status: 400 });
      }
      return env.SIGNAL.getByName(roomId).fetch(request);
    }

    if (url.pathname === '/api/report') {
      return handleReport(request, env, ctx);
    }

    // Short-lived TURN credentials from Cloudflare Realtime TURN, so the P2P
    // tools can traverse strict NATs (e.g. a phone on mobile data). Returns
    // `{ iceServers: [] }` when TURN isn't configured, so callers fall back to
    // STUN-only cleanly. Requires the secrets TURN_KEY_ID and TURN_KEY_API_TOKEN.
    if (url.pathname === '/api/turn') {
      const empty = () => new Response(JSON.stringify({ iceServers: [] }), {
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
      if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return empty();
      try {
        const res = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: { 'authorization': `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
            body: JSON.stringify({ ttl: 86400 }),
          },
        );
        if (!res.ok) return empty();
        const data = await res.json();
        return new Response(JSON.stringify(data), {
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      } catch {
        return empty();
      }
    }

    // Same-origin proxy for the Ask-Agent cloud LLM providers that don't send
    // CORS headers (OpenCode Go/Zen preflight-404 in the browser). The client
    // POSTs here with the real endpoint in `x-llm-target` plus its auth headers;
    // we forward server-side and return the JSON. Host-allowlisted so it can't be
    // used as an open relay. The user's key + prompt pass through this edge but
    // are never stored or logged (opt-in, clearly labeled in the UI).
    if (url.pathname === '/api/llm-proxy') {
      if (request.method !== 'POST') {
        return new Response('Method not allowed', { status: 405 });
      }
      const jsonErr = (message, status) => new Response(
        JSON.stringify({ error: { message } }),
        { status, headers: { 'content-type': 'application/json' } },
      );
      const target = request.headers.get('x-llm-target') || '';
      let host;
      try {
        const u = new URL(target);
        if (u.protocol !== 'https:') return jsonErr('Target must be https', 400);
        host = u.hostname;
      } catch {
        return jsonErr('Bad x-llm-target URL', 400);
      }
      const ALLOWED_LLM_HOSTS = new Set([
        'api.openai.com', 'api.deepseek.com', 'openrouter.ai', 'opencode.ai',
        'generativelanguage.googleapis.com', 'api.groq.com', 'api.anthropic.com',
      ]);
      if (!ALLOWED_LLM_HOSTS.has(host)) {
        return jsonErr('Provider host not allowed: ' + host, 403);
      }
      const fwd = new Headers();
      for (const h of ['content-type', 'authorization', 'x-api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access']) {
        const v = request.headers.get(h);
        if (v) fwd.set(h, v);
      }
      let upstream;
      try {
        upstream = await fetch(target, { method: 'POST', headers: fwd, body: await request.text() });
      } catch (e) {
        return jsonErr('Proxy fetch failed: ' + ((e && e.message) || e), 502);
      }
      const headers = new Headers(upstream.headers);
      headers.set('access-control-allow-origin', '*');
      headers.delete('set-cookie');
      return new Response(upstream.body, { status: upstream.status, headers });
    }

    // Same-origin proxy for Hugging Face model files. transformers.js fetches
    // Whisper weights from huggingface.co, which 302-redirects large files to a
    // CDN — the browser/Workbox can't reliably cache those redirected responses,
    // so the model re-downloaded on every refresh. Proxying resolves the redirect
    // server-side and returns the bytes same-origin with an immutable cache header,
    // so the browser HTTP-caches them and they survive refreshes.
    if (url.pathname.startsWith('/hf/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405 });
      }
      const upstream = 'https://huggingface.co/' + url.pathname.slice('/hf/'.length) + url.search;
      const res = await fetch(upstream, {
        headers: { 'user-agent': 'goodwebtools-proxy' },
        cf: { cacheEverything: true, cacheTtl: 31536000 },
      });
      if (!res.ok && res.status !== 206) {
        return new Response('Upstream model fetch failed', { status: res.status || 502 });
      }
      const headers = new Headers(res.headers);
      headers.set('cache-control', 'public, max-age=31536000, immutable');
      headers.set('access-control-allow-origin', '*');
      headers.delete('set-cookie');
      return new Response(res.body, { status: res.status, headers });
    }

    // Same-origin proxy for OpenFreeMap tile/style/glyph requests. The OFM CDN
    // (Cloudflare Singapore edge) sometimes returns corrupt responses to users in
    // Southeast Asia — both style JSON and vector PBF tiles. Proxying server-side
    // through our Worker fetches from OFM's origin over CF's backbone, bypassing
    // the broken edge node entirely. Tiles are versioned by timestamp in the URL
    // so they're safe to cache long-term; style/TileJSON use a short TTL.
    if (url.pathname.startsWith('/ofm/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405 });
      }
      const upstream = 'https://tiles.openfreemap.org/' + url.pathname.slice('/ofm/'.length) + url.search;
      // Fetch WITHOUT cf.cacheEverything so we bypass Cloudflare's edge cache.
      // The Singapore edge had corrupted cached responses for OFM PBF tile URLs
      // (HTTP 200 with wrong body), which were being served by the edge cache
      // when cacheEverything:true was set. Going directly to OFM's origin via
      // CF backbone avoids those stale entries. The browser's own HTTP cache
      // (driven by the cache-control header we set below) handles client-side
      // caching without touching the broken edge entries.
      const res = await fetch(upstream, {
        headers: { 'user-agent': 'goodwebtools-ofm-proxy' },
      });
      if (!res.ok) {
        return new Response('Upstream OFM fetch failed', { status: res.status || 502 });
      }
      const headers = new Headers(res.headers);
      headers.set('access-control-allow-origin', '*');
      headers.delete('set-cookie');
      const isPbf = url.pathname.endsWith('.pbf');
      headers.set('cache-control', isPbf ? 'public, max-age=2592000, immutable' : 'public, max-age=3600');
      return new Response(res.body, { status: res.status, headers });
    }

    if (url.pathname.startsWith('/models/')) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405 });
      }
      const key = decodeURIComponent(url.pathname.slice('/models/'.length));
      const rangeHeader = request.headers.get('range');
      let range = null;
      if (rangeHeader) {
        // Size is needed to resolve open-ended/suffix ranges and to reject bad ones.
        const meta = await env.MODELS.head(key);
        if (!meta) return new Response('Model not found', { status: 404 });
        range = parseRange(rangeHeader, meta.size);
        if (range === 'unsatisfiable') {
          return new Response(null, { status: 416, headers: { 'content-range': `bytes */${meta.size}` } });
        }
      }
      const object = await env.MODELS.get(key, range ? { range } : undefined);
      if (!object || !object.body) return new Response('Model not found', { status: 404 });

      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set('etag', object.httpEtag);
      headers.set('accept-ranges', 'bytes');
      // Models are immutable and versioned by filename — cache hard.
      headers.set('cache-control', 'public, max-age=31536000, immutable');
      if (range) {
        headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${object.size}`);
        headers.set('content-length', String(range.length));
        return new Response(object.body, { status: 206, headers });
      }
      return new Response(object.body, { headers });
    }

    // Geo language hint: send first-time Indonesian visitors to the Bahasa (/id/)
    // version of localized public pages. Humans only — crawlers must see both trees,
    // and a manual choice (gwt.lang cookie, set by the header switcher) always wins.
    if (request.method === 'GET') {
      const accept = request.headers.get('accept') || '';
      const p = url.pathname;
      const isLocalized = p === '/' || p.startsWith('/tools/') || p.startsWith('/category/') || p === '/about' || p.startsWith('/about/') || p === '/privacy' || p.startsWith('/privacy/');
      const alreadyId = p === '/id' || p.startsWith('/id/');
      const cookie = request.headers.get('cookie') || '';
      const hasChoice = /(?:^|;\s*)gwt\.lang=/.test(cookie);
      const ua = request.headers.get('user-agent') || '';
      const isBot = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|preview|whatsapp|telegram|discord/i.test(ua);
      const country = request.cf && request.cf.country;
      if (accept.includes('text/html') && isLocalized && !alreadyId && !hasChoice && !isBot && country === 'ID') {
        const to = '/id' + (p === '/' ? '' : p);
        return Response.redirect(url.origin + to + url.search, 302);
      }
    }

    const res = await env.ASSETS.fetch(request);
    // Tools that run a Linux engine need SharedArrayBuffer → cross-origin isolation.
    // `credentialless` COEP keeps third-party embeds (maps, analytics) working.
    const page = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
    if (ISOLATED.has(page) && (res.headers.get('content-type') || '').includes('text/html')) {
      const headers = new Headers(res.headers);
      headers.set('cross-origin-opener-policy', 'same-origin');
      headers.set('cross-origin-embedder-policy', 'credentialless');
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }
    return res;
  },
};
