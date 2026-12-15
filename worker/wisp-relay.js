// worker/wisp-relay.js
// Allowlisted Wisp v1 relay for the Dockerfile build tool. The in-browser
// engine carries the guest's TCP over a WebSocket speaking Wisp; this is the
// server side. It only ever connects to hostnames on the build allowlist
// (TCP, ports 443 and 80), so it cannot be used as an open proxy.
// The Linux Terminal's opt-in "open web" mode (/api/wisp-web) is the exception: any
// public hostname or public IPv4 address, still TCP on 80/443 only, never local or
// private names, with a smaller per-session byte cap and its own kill switch
// (TERMINAL_WEB=off).

import { isAllowedHost } from './build-allowlist.js';
import { pausedGate, rateLimitGate } from './relay-gates.js';

export const WISP = { CONNECT: 0x01, DATA: 0x02, CONTINUE: 0x03, CLOSE: 0x04 };
export const REASON = { VOLUNTARY: 0x02, NETWORK: 0x03, INVALID: 0x41, FORBIDDEN: 0x48, THROTTLED: 0x49 };

export const LIMITS = {
  // Workers allow about 6 simultaneous outbound connections per invocation; more would
  // just queue inside the runtime.
  maxStreams: 6,
  maxBytes: 2 * 1024 * 1024 * 1024,
  maxMs: 30 * 60 * 1000,
  buffer: 128, // per-stream packet credit advertised to the client
  // A stream with no data either way for this long may be closed to make room
  // for a new one at the stream cap. The SDK's Wisp client never closes a
  // stream on the guest's FIN (Wisp v1 has no half-close), so a guest that
  // drops HTTP keep-alive connections (apk does, one per package) leaves
  // them open until the server's idle timeout.
  idleEvictMs: 500,
};

const ALLOWED_PORTS = new Set([80, 443]);
// Largest DATA payload, both ways. Credit counts packets, not bytes, so an unbounded
// payload would let one packet buffer arbitrary memory; a larger one closes the stream.
const MAX_CHUNK = 64 * 1024;
const dec = new TextDecoder('utf-8', { fatal: true });

/**
 * @param {Uint8Array} bytes
 * @returns {{ type: number; streamId: number; payload: Uint8Array }}
 */
export function parseWispPacket(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 5) throw new Error('short wisp packet');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { type: bytes[0], streamId: dv.getUint32(1, true), payload: bytes.subarray(5) };
}

/**
 * @param {number} type
 * @param {number} streamId
 * @param {Uint8Array} [payload]
 * @returns {Uint8Array}
 */
export function encodeWispPacket(type, streamId, payload = new Uint8Array(0)) {
  const out = new Uint8Array(5 + payload.length);
  out[0] = type;
  new DataView(out.buffer).setUint32(1, streamId >>> 0, true);
  out.set(payload, 5);
  return out;
}

const continuePacket = (streamId, buffer) => {
  const p = new Uint8Array(4);
  new DataView(p.buffer).setUint32(0, buffer >>> 0, true);
  return encodeWispPacket(WISP.CONTINUE, streamId, p);
};
const closePacket = (streamId, reason) =>
  encodeWispPacket(WISP.CLOSE, streamId, Uint8Array.of(reason));

/** Open web: bytes one session may move before it is ended. */
export const WEB_MAX_BYTES = 512 * 1024 * 1024;

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const LOCAL_SUFFIXES = ['localhost', 'local', 'internal', 'lan', 'home', 'corp', 'intranet', 'private', 'home.arpa', 'arpa', 'test', 'invalid', 'example'];

/** True for a dotted-quad IPv4 in a public range (no leading zeros). */
function isPublicIPv4(host) {
  const parts = host.split('.');
  if (parts.length !== 4 || !parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return false;
  const [a, b] = parts.map(Number);
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}

/**
 * Open-web host check: a public DNS name with at least two labels and no local or
 * reserved suffix, or a public IPv4 literal. IPv6 literals are refused.
 * @param {string} name
 */
export function isPublicWebHost(name) {
  if (typeof name !== 'string') return false;
  let host = name.toLowerCase();
  if (host.endsWith('.')) host = host.slice(0, -1);
  if (!host || host.length > 253 || host.includes(':') || host.includes('[')) return false;
  if (/^[\d.]+$/.test(host)) return isPublicIPv4(host);
  const labels = host.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return false;
  if (/^\d+$/.test(labels[labels.length - 1])) return false;
  return !LOCAL_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
}

/**
 * Policy for a CONNECT request: the build allowlist, or (policy 'web') any public host.
 * @param {{ streamType: number; port: number; hostname: string }} req
 * @param {'allowlist' | 'web'} [policy]
 * @returns {{ ok: true } | { ok: false; reason: number }}
 */
export function checkConnect({ streamType, port, hostname }, policy = 'allowlist') {
  if (streamType !== 1) return { ok: false, reason: REASON.FORBIDDEN };
  if (!ALLOWED_PORTS.has(port)) return { ok: false, reason: REASON.FORBIDDEN };
  const allowed = policy === 'web' ? isPublicWebHost(hostname) : isAllowedHost(hostname);
  if (!allowed) return { ok: false, reason: REASON.FORBIDDEN };
  return { ok: true };
}

/**
 * Wisp session logic, independent of the WebSocket so it can be driven by tests.
 * @param {{
 *   send: (bytes: Uint8Array) => void,
 *   connect: (hostname: string, port: number) => any,
 *   limits?: Partial<typeof LIMITS>,
 *   onEnd?: () => void,
 *   now?: () => number,
 *   policy?: 'allowlist' | 'web',
 * }} opts
 */
export function createWispSession({ send, connect, limits = {}, onEnd = () => {}, now = Date.now, policy = 'allowlist' }) {
  const lim = { ...LIMITS, ...limits };
  /** @type {Map<number, any>} */
  const streams = new Map();
  let bytes = 0;
  let ended = false;

  const safeSend = (pkt) => {
    if (ended) return;
    try { send(pkt); } catch { /* socket gone */ }
  };

  function end() {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    for (const st of streams.values()) killStream(st);
    streams.clear();
    onEnd();
  }

  function killStream(st) {
    if (st.dead) return;
    st.dead = true;
    try { st.writer?.releaseLock?.(); } catch { /* ignore */ }
    try { st.reader?.cancel?.().catch(() => {}); } catch { /* ignore */ }
    try { st.socket?.close?.()?.catch?.(() => {}); } catch { /* ignore */ }
  }

  function closeStream(id, reason, notify = true, only) {
    const st = streams.get(id);
    if (!st || (only && st !== only)) return;
    streams.delete(id);
    killStream(st);
    if (notify) safeSend(closePacket(id, reason));
  }

  function count(n) {
    bytes += n;
    if (bytes > lim.maxBytes) end();
  }

  async function pipeDown(id, st) {
    try {
      st.reader = st.socket.readable.getReader();
      for (;;) {
        const { value, done } = await st.reader.read();
        if (done || st.dead) break;
        for (let o = 0; o < value.length; o += MAX_CHUNK) {
          const part = value.subarray(o, o + MAX_CHUNK);
          count(part.length);
          st.last = now();
          safeSend(encodeWispPacket(WISP.DATA, id, part));
        }
      }
      if (!st.dead) closeStream(id, REASON.VOLUNTARY, true, st);
    } catch {
      if (!st.dead) closeStream(id, REASON.NETWORK, true, st);
    }
  }

  async function open(id, hostname, port) {
    const st = { socket: null, writer: null, reader: null, dead: false, queued: 0, drained: 0, chain: Promise.resolve(), pending: [], last: now() };
    streams.set(id, st);
    try {
      st.socket = connect(hostname, port);
      await st.socket.opened;
      if (st.dead) { killStream(st); return; }
      st.writer = st.socket.writable.getWriter();
      st.ready = true;
      for (const chunk of st.pending.splice(0)) writeUp(id, st, chunk);
      pipeDown(id, st);
    } catch {
      // Includes Cloudflare-address refusals: only this stream dies.
      closeStream(id, REASON.INVALID, true, st);
    }
  }

  function writeUp(id, st, chunk) {
    st.chain = st.chain.then(async () => {
      if (st.dead) return;
      await st.writer.write(chunk);
      st.queued--;
      st.drained++;
      if (st.drained >= 16 || st.queued === 0) {
        st.drained = 0;
        safeSend(continuePacket(id, Math.max(0, lim.buffer - st.queued)));
      }
    }).catch(() => closeStream(id, REASON.NETWORK, true, st));
  }

  /**
   * Close the longest-idle stream if it has been idle for idleEvictMs. Streams
   * still connecting, or with client data not yet written upstream, are busy.
   */
  function evictIdle() {
    let oldId = null;
    let oldest = now() - lim.idleEvictMs;
    for (const [id, st] of streams) {
      if (!st.ready || st.queued > 0) continue;
      if (st.last < oldest || (oldId === null && st.last === oldest)) { oldest = st.last; oldId = id; }
    }
    if (oldId === null) return false;
    closeStream(oldId, REASON.VOLUNTARY);
    return true;
  }

  function onConnect(id, payload) {
    if (id === 0) return;
    if (streams.has(id)) { closeStream(id, REASON.INVALID); return; }
    if (payload.length < 4) { safeSend(closePacket(id, REASON.INVALID)); return; }
    const dv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
    const streamType = payload[0];
    const port = dv.getUint16(1, true);
    let hostname;
    try { hostname = dec.decode(payload.subarray(3)); } catch { safeSend(closePacket(id, REASON.INVALID)); return; }
    const verdict = checkConnect({ streamType, port, hostname }, policy);
    if (!verdict.ok) { safeSend(closePacket(id, verdict.reason)); return; }
    if (streams.size >= lim.maxStreams && !evictIdle()) { safeSend(closePacket(id, REASON.THROTTLED)); return; }
    open(id, hostname.toLowerCase().replace(/\.$/, ''), port);
  }

  function onData(id, payload) {
    const st = streams.get(id);
    if (!st || st.dead) return;
    if (payload.length > MAX_CHUNK) { st.pending.length = 0; closeStream(id, REASON.INVALID); return; }
    count(payload.length);
    st.last = now();
    if (st.queued >= lim.buffer + 16) { st.pending.length = 0; closeStream(id, REASON.FORBIDDEN); return; }
    st.queued++;
    const chunk = payload.slice();
    if (st.ready) writeUp(id, st, chunk); else st.pending.push(chunk);
  }

  const timer = setTimeout(end, lim.maxMs);

  safeSend(continuePacket(0, lim.buffer));

  return {
    /** @param {Uint8Array} raw */
    onMessage(raw) {
      if (ended) return;
      let pkt;
      try { pkt = parseWispPacket(raw); } catch { return; }
      switch (pkt.type) {
        case WISP.CONNECT: onConnect(pkt.streamId, pkt.payload); break;
        case WISP.DATA: onData(pkt.streamId, pkt.payload); break;
        case WISP.CLOSE: closeStream(pkt.streamId, REASON.VOLUNTARY, false); break;
        default: break; // CONTINUE from the client carries no meaning for us
      }
    },
    close: end,
    get streamCount() { return streams.size; },
    get bytes() { return bytes; },
  };
}

const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const DEFAULT_ORIGINS = ['https://goodwebtools.com'];

/**
 * Allowed origins come from `env.SITE_ORIGINS` (comma-separated exact origins;
 * set under env.staging in wrangler.jsonc), defaulting to production.
 * localhost origins are accepted only when `env.DEV_ORIGINS_LOCALHOST === '1'`;
 * for local dev pass it with `wrangler dev --var DEV_ORIGINS_LOCALHOST:1`.
 * @param {string | null} origin
 * @param {any} [env]
 */
export function isAllowedOrigin(origin, env = {}) {
  if (!origin) return false;
  const list = env?.SITE_ORIGINS
    ? String(env.SITE_ORIGINS).split(',').map((o) => o.trim()).filter(Boolean)
    : DEFAULT_ORIGINS;
  if (list.includes(origin)) return true;
  return env?.DEV_ORIGINS_LOCALHOST === '1' && LOCAL_ORIGIN.test(origin);
}

async function defaultConnect() {
  const { connect } = await import(/* @vite-ignore */ 'cloudflare:sockets');
  return (hostname, port) => connect({ hostname, port }, { secureTransport: 'off', allowHalfOpen: false });
}

/**
 * @param {Request} request
 * @param {any} env
 * @param {any} _ctx
 * @param {{ connect?: (hostname: string, port: number) => any, limits?: Partial<typeof LIMITS>, policy?: 'allowlist' | 'web' }} [opts]
 */
export async function handleWisp(request, env, _ctx, opts = {}) {
  const web = opts.policy === 'web';
  const paused = pausedGate(env) ?? (web && env?.TERMINAL_WEB === 'off' ? pausedGate({ BUILD_RELAY: 'off' }) : null);
  if (paused) return paused;
  if (request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected WebSocket', { status: 426 });
  }
  if (!isAllowedOrigin(request.headers.get('Origin'), env)) {
    return new Response('Forbidden origin', { status: 403 });
  }
  // Fail closed: no binding, or a limiter error, means no relay.
  const refused = await rateLimitGate(env, 'BUILD_LIMIT', request,
    () => new Response('Too many sessions', { status: 429, headers: { 'retry-after': '60' } }));
  if (refused) return refused;

  const connect = opts.connect ?? (await defaultConnect());
  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  server.accept();
  server.binaryType = 'arraybuffer';
  const session = createWispSession({
    send: (b) => server.send(b),
    connect,
    limits: web ? { maxBytes: WEB_MAX_BYTES, ...opts.limits } : opts.limits,
    policy: web ? 'web' : 'allowlist',
    onEnd: () => { try { server.close(1000, 'done'); } catch { /* already closed */ } },
  });
  server.addEventListener('message', (e) => {
    if (typeof e.data === 'string') return;
    session.onMessage(new Uint8Array(e.data));
  });
  server.addEventListener('close', () => session.close());
  server.addEventListener('error', () => session.close());
  return new Response(null, { status: 101, webSocket: client });
}

