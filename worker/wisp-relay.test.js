// worker/wisp-relay.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import {
  parseWispPacket, encodeWispPacket, checkConnect, handleWisp, createWispSession, isAllowedOrigin, WISP, LIMITS,
} from './wisp-relay.js';

const enc = new TextEncoder();
const connectPayload = (host, port = 443, type = 1) => {
  const h = enc.encode(host);
  const p = new Uint8Array(3 + h.length);
  p[0] = type;
  new DataView(p.buffer).setUint16(1, port, true);
  p.set(h, 3);
  return p;
};
const connectPkt = (id, host, port, type) => encodeWispPacket(WISP.CONNECT, id, connectPayload(host, port, type));
const dataPkt = (id, s) => encodeWispPacket(WISP.DATA, id, enc.encode(s));
const tick = () => new Promise((r) => setTimeout(r, 5));

/** Fake connect(): echoes written bytes back, records sockets. */
function fakeConnect({ failFor } = {}) {
  const sockets = [];
  const connect = (hostname, port) => {
    if (failFor && failFor(hostname)) throw new Error('proxy request failed, cannot connect to the specified address');
    let ctl;
    const readable = new ReadableStream({ start(c) { ctl = c; } });
    const written = [];
    const writable = new WritableStream({ write(c) { written.push(c); ctl.enqueue(new Uint8Array(c)); } });
    const s = { hostname, port, readable, writable, written, opened: Promise.resolve({}), closed: new Promise(() => {}), closedCalled: false,
      push(bytes) { ctl.enqueue(bytes); },
      close() { s.closedCalled = true; try { ctl.close(); } catch { /* */ } return Promise.resolve(); } };
    sockets.push(s);
    return s;
  };
  return { connect, sockets };
}

function harness(opts = {}) {
  const sent = [];
  const fc = fakeConnect(opts);
  const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: fc.connect, limits: opts.limits, policy: opts.policy });
  return { sent, session, ...fc };
}

describe('packets', () => {
  it('round-trips', () => {
    const p = encodeWispPacket(2, 0x01020304, Uint8Array.of(9, 8, 7));
    expect(Array.from(p)).toEqual([2, 4, 3, 2, 1, 9, 8, 7]);
    const q = parseWispPacket(p);
    expect(q.type).toBe(2);
    expect(q.streamId).toBe(0x01020304);
    expect(Array.from(q.payload)).toEqual([9, 8, 7]);
  });
  it('rejects short packets', () => {
    expect(() => parseWispPacket(Uint8Array.of(1, 2))).toThrow();
  });
});

describe('checkConnect', () => {
  const ok = (hostname, port, streamType = 1) => checkConnect({ streamType, port, hostname });
  it('refuses non-allowlisted hosts, IP literals, odd ports, UDP', () => {
    expect(ok('example.com', 443)).toEqual({ ok: false, reason: 0x48 });
    expect(ok('1.2.3.4', 443)).toEqual({ ok: false, reason: 0x48 });
    expect(ok('deb.debian.org', 25)).toEqual({ ok: false, reason: 0x48 });
    expect(ok('deb.debian.org', 443, 2)).toEqual({ ok: false, reason: 0x48 });
  });
  it('allows allowlisted hosts on 443 and 80', () => {
    expect(ok('deb.debian.org', 443)).toEqual({ ok: true });
    expect(ok('deb.debian.org', 80)).toEqual({ ok: true });
  });
});

describe('checkConnect, open web (Linux Terminal opt-in)', () => {
  const web = (hostname, port, streamType = 1) => checkConnect({ streamType, port, hostname }, 'web');
  it('allows any public hostname and public IPv4 on 80 and 443', () => {
    expect(web('example.com', 443)).toEqual({ ok: true });
    expect(web('news.ycombinator.com', 80)).toEqual({ ok: true });
    expect(web('93.184.215.14', 443)).toEqual({ ok: true });
  });
  it('still refuses other ports and UDP', () => {
    expect(web('example.com', 25)).toEqual({ ok: false, reason: 0x48 });
    expect(web('example.com', 22)).toEqual({ ok: false, reason: 0x48 });
    expect(web('example.com', 443, 2)).toEqual({ ok: false, reason: 0x48 });
  });
  it('refuses local, private and special names and addresses', () => {
    for (const h of ['localhost', 'foo.localhost', 'router', 'printer.local', 'db.internal', 'x.home.arpa', 'host.lan', '',
      '127.0.0.1', '10.0.0.5', '172.16.3.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '255.255.255.255', '224.0.0.1',
      '::1', '[::1]', 'fd00::1', '2001:db8::1', '1.2.3', '01.2.3.4', 'a b.com', 'exa_mple.com/x'])
      expect(web(h, 443), h).toEqual({ ok: false, reason: 0x48 });
  });
  it('the allowlist policy is unchanged by default', () => {
    expect(checkConnect({ streamType: 1, port: 443, hostname: 'example.com' })).toEqual({ ok: false, reason: 0x48 });
  });
});

describe('isAllowedOrigin', () => {
  it('defaults to production only; www and staging are not implied', () => {
    expect(isAllowedOrigin('https://goodwebtools.com', {})).toBe(true);
    for (const o of [null, '', 'https://www.goodwebtools.com', 'https://goodwebtools-staging.evil.workers.dev', 'http://goodwebtools.com', 'https://goodwebtools.com.evil.com', 'http://localhost:4321'])
      expect(isAllowedOrigin(o, {})).toBe(false);
  });
  it('SITE_ORIGINS overrides the default with exact origins', () => {
    const env = { SITE_ORIGINS: 'https://goodwebtools-staging.zeandcode.workers.dev, https://x.test' };
    expect(isAllowedOrigin('https://goodwebtools-staging.zeandcode.workers.dev', env)).toBe(true);
    expect(isAllowedOrigin('https://x.test', env)).toBe(true);
    expect(isAllowedOrigin('https://goodwebtools.com', env)).toBe(false);
    expect(isAllowedOrigin('https://goodwebtools-staging.other.workers.dev', env)).toBe(false);
  });
  it('localhost only with DEV_ORIGINS_LOCALHOST=1', () => {
    expect(isAllowedOrigin('http://localhost:4321', { DEV_ORIGINS_LOCALHOST: '1' })).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:8787', { DEV_ORIGINS_LOCALHOST: '1' })).toBe(true);
    expect(isAllowedOrigin('http://localhost.evil.com', { DEV_ORIGINS_LOCALHOST: '1' })).toBe(false);
    expect(isAllowedOrigin('http://localhost:4321', { DEV_ORIGINS_LOCALHOST: '0' })).toBe(false);
  });
});

describe('handleWisp gating', () => {
  const req = (headers = {}) => new Request('https://goodwebtools.com/api/wisp', { headers });
  const ws = { Upgrade: 'websocket', Origin: 'https://goodwebtools.com' };
  it('426 without upgrade', async () => {
    expect((await handleWisp(req(), {}, {})).status).toBe(426);
  });
  it('403 on bad or missing origin', async () => {
    expect((await handleWisp(req({ Upgrade: 'websocket', Origin: 'https://evil.com' }), {}, {})).status).toBe(403);
    expect((await handleWisp(req({ Upgrade: 'websocket' }), {}, {})).status).toBe(403);
  });
  it('429 when rate limited', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    const res = await handleWisp(req({ ...ws, 'CF-Connecting-IP': '9.9.9.9' }), { BUILD_LIMIT: { limit } }, {});
    expect(res.status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: '9.9.9.9' });
  });
  it('fails closed: 503 unavailable when BUILD_LIMIT is missing or throws', async () => {
    const r1 = await handleWisp(req(ws), {}, {});
    expect(r1.status).toBe(503);
    expect(await r1.json()).toEqual({ error: 'unavailable' });
    const r2 = await handleWisp(req(ws), { BUILD_LIMIT: { limit: () => Promise.reject(new Error('x')) } }, {});
    expect(r2.status).toBe(503);
    expect(await r2.json()).toEqual({ error: 'unavailable' });
  });
  it('open web: paused by TERMINAL_WEB=off (and by BUILD_RELAY=off), package relay unaffected', async () => {
    const r1 = await handleWisp(req(ws), { TERMINAL_WEB: 'off' }, {}, { policy: 'web' });
    expect(r1.status).toBe(503);
    expect(await r1.json()).toEqual({ error: 'paused' });
    const r2 = await handleWisp(req(ws), { BUILD_RELAY: 'off' }, {}, { policy: 'web' });
    expect(r2.status).toBe(503);
    const r3 = await handleWisp(req(ws), { TERMINAL_WEB: 'off' }, {});
    expect(await r3.json()).toEqual({ error: 'unavailable' }); // reached the rate-limit gate, not paused
  });
  it('503 paused when BUILD_RELAY=off', async () => {
    const res = await handleWisp(req(ws), { BUILD_RELAY: 'off' }, {});
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'paused' });
  });
});

describe('session policy', () => {
  it('the web policy connects to a public host the allowlist refuses; local names stay refused', async () => {
    const h = harness({ policy: 'web' });
    h.session.onMessage(connectPkt(1, 'example.com', 443));
    h.session.onMessage(connectPkt(2, 'localhost', 443));
    await tick();
    expect(h.sockets.map((s) => s.hostname)).toEqual(['example.com']);
    const d = harness();
    d.session.onMessage(connectPkt(1, 'example.com', 443));
    await tick();
    expect(d.sockets).toHaveLength(0);
  });
});

describe('session', () => {
  it('sends CONTINUE 128 for stream 0 on start', () => {
    const { sent, session } = harness();
    expect(sent[0].type).toBe(WISP.CONTINUE);
    expect(sent[0].streamId).toBe(0);
    expect(new DataView(sent[0].payload.buffer, sent[0].payload.byteOffset).getUint32(0, true)).toBe(128);
    session.close();
  });

  it('relays data both ways and returns CONTINUE credit', async () => {
    const { sent, session, sockets } = harness();
    session.onMessage(connectPkt(1, 'deb.debian.org', 80));
    session.onMessage(dataPkt(1, 'hello'));
    await tick();
    expect(sockets[0].hostname).toBe('deb.debian.org');
    expect(new TextDecoder().decode(sockets[0].written[0])).toBe('hello');
    expect(sent.some((p) => p.type === WISP.DATA && p.streamId === 1 && new TextDecoder().decode(p.payload) === 'hello')).toBe(true);
    expect(sent.some((p) => p.type === WISP.CONTINUE && p.streamId === 1)).toBe(true);
    session.close();
  });

  it('refused CONNECT closes only that stream with 0x48 and the session keeps working', async () => {
    const { sent, session, sockets } = harness();
    session.onMessage(connectPkt(1, 'example.com', 443));
    session.onMessage(connectPkt(2, '1.2.3.4', 443));
    session.onMessage(connectPkt(3, 'deb.debian.org', 25));
    session.onMessage(connectPkt(4, 'deb.debian.org', 443, 2));
    session.onMessage(connectPkt(5, 'pypi.org', 443));
    session.onMessage(dataPkt(5, 'x'));
    await tick();
    for (const id of [1, 2, 3, 4]) {
      const c = sent.find((p) => p.type === WISP.CLOSE && p.streamId === id);
      expect(c.payload[0]).toBe(0x48);
    }
    expect(sockets).toHaveLength(1);
    expect(sent.some((p) => p.type === WISP.DATA && p.streamId === 5)).toBe(true);
    session.close();
  });

  it('caps a session at 6 concurrent streams (the Workers outbound connection limit)', () => {
    expect(LIMITS.maxStreams).toBe(6);
  });

  it('7th concurrent stream is closed with 0x49 (throttled) while others keep flowing', async () => {
    const { sent, session, sockets } = harness();
    for (let i = 1; i <= 7; i++) session.onMessage(connectPkt(i, 'pypi.org', 443));
    await tick();
    expect(sockets).toHaveLength(6);
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 7).payload[0]).toBe(0x49);
    session.onMessage(dataPkt(3, 'still ok'));
    await tick();
    expect(sent.some((p) => p.type === WISP.DATA && p.streamId === 3)).toBe(true);
    session.close();
  });

  it('at the cap, a new stream replaces the longest-idle stream (idle >= idleEvictMs, 500 ms)', async () => {
    const sent = [];
    let t = 0;
    const fc = fakeConnect();
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: fc.connect, now: () => t });
    for (let i = 1; i <= 6; i++) { session.onMessage(connectPkt(i, 'dl-cdn.alpinelinux.org', 80)); t += 100; }
    await tick();
    t = 5000;
    session.onMessage(dataPkt(1, 'busy')); // stream 1 is active again; 2 is now the longest idle
    session.onMessage(connectPkt(7, 'dl-cdn.alpinelinux.org', 80));
    await tick();
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 2).payload[0]).toBe(0x02);
    expect(sent.some((p) => p.type === WISP.CLOSE && p.streamId === 7)).toBe(false);
    expect(fc.sockets).toHaveLength(7);
    expect(fc.sockets[1].closedCalled).toBe(true);
    expect(session.streamCount).toBe(6);
    session.close();
  });

  it('at the cap, a stream still connecting is not evicted (oldest ready one is)', async () => {
    const sent = [];
    let t = 0;
    const fc = fakeConnect();
    const hang = (h, p) => {
      const s = fc.connect(h, p);
      if (h === 'github.com') s.opened = new Promise(() => {}); // never connects
      return s;
    };
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: hang, now: () => t });
    session.onMessage(connectPkt(1, 'github.com', 443)); // pending connect
    for (let i = 2; i <= 6; i++) session.onMessage(connectPkt(i, 'pypi.org', 443));
    await tick();
    t = 10_000;
    session.onMessage(connectPkt(7, 'pypi.org', 443));
    await tick();
    // Stream 1 (connect pending) is the oldest but skipped; 2 is the oldest ready one.
    const closed = sent.filter((p) => p.type === WISP.CLOSE).map((p) => p.streamId);
    expect(closed).toEqual([2]);
    session.close();
  });

  it('a stream whose writes are still queued is never the one evicted', async () => {
    const sent = [];
    let t = 0;
    const fc = fakeConnect();
    const slow = (h, p) => {
      const s = fc.connect(h, p);
      if (h === 'github.com') s.writable = new WritableStream({ write: () => new Promise(() => {}) });
      return s;
    };
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: slow, now: () => t });
    session.onMessage(connectPkt(1, 'github.com', 443));
    await tick();
    session.onMessage(dataPkt(1, 'stuck')); // queued = 1 forever, last = 0
    t = 100;
    for (let i = 2; i <= 6; i++) session.onMessage(connectPkt(i, 'pypi.org', 443));
    await tick();
    t = 10_000;
    session.onMessage(connectPkt(7, 'pypi.org', 443));
    await tick();
    const closed = sent.filter((p) => p.type === WISP.CLOSE).map((p) => p.streamId);
    expect(closed).toEqual([2]);
    session.close();
  });

  it('upstream data refreshes a stream\'s idle time', async () => {
    const sent = [];
    let t = 0;
    const fc = fakeConnect();
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: fc.connect, now: () => t });
    for (let i = 1; i <= 6; i++) session.onMessage(connectPkt(i, 'pypi.org', 443));
    await tick();
    t = 5000;
    // Server sends on stream 1 only (no client data): pipeDown sets last.
    const ctlSock = fc.sockets[0];
    ctlSock.push(new TextEncoder().encode('from upstream'));
    await tick();
    session.onMessage(connectPkt(7, 'pypi.org', 443));
    await tick();
    const closed = sent.filter((p) => p.type === WISP.CLOSE).map((p) => p.streamId);
    expect(closed).toEqual([2]);
    session.close();
  });

  it('at the cap with every stream recently active, the new stream is refused', async () => {
    const sent = [];
    let t = 0;
    const fc = fakeConnect();
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: fc.connect, now: () => t });
    for (let i = 1; i <= 6; i++) session.onMessage(connectPkt(i, 'pypi.org', 443));
    t = 499;
    session.onMessage(connectPkt(7, 'pypi.org', 443));
    await tick();
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 7).payload[0]).toBe(0x49);
    expect(session.streamCount).toBe(6);
    session.close();
  });

  it('a DATA payload over 64 KiB closes that stream with 0x41 only', async () => {
    const { sent, session, sockets } = harness();
    session.onMessage(connectPkt(1, 'pypi.org', 443));
    session.onMessage(connectPkt(2, 'pypi.org', 443));
    await tick();
    session.onMessage(encodeWispPacket(WISP.DATA, 1, new Uint8Array(64 * 1024)));
    session.onMessage(encodeWispPacket(WISP.DATA, 2, new Uint8Array(64 * 1024 + 1)));
    session.onMessage(dataPkt(1, 'next'));
    await tick();
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 2).payload[0]).toBe(0x41);
    expect(sent.some((p) => p.type === WISP.CLOSE && p.streamId === 1)).toBe(false);
    expect(sockets[1].written).toHaveLength(0);
    expect(sockets[0].written).toHaveLength(2);
    expect(session.streamCount).toBe(1);
    session.close();
  });

  it('connect() failure closes that stream with 0x41 only', async () => {
    const { sent, session } = harness({ failFor: (h) => h === 'github.com' });
    session.onMessage(connectPkt(1, 'github.com', 443));
    session.onMessage(connectPkt(2, 'pypi.org', 443));
    session.onMessage(dataPkt(2, 'y'));
    await tick();
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 1).payload[0]).toBe(0x41);
    expect(sent.some((p) => p.type === WISP.DATA && p.streamId === 2)).toBe(true);
    session.close();
  });

  it('client CLOSE closes the upstream socket without echoing a CLOSE', async () => {
    const { sent, session, sockets } = harness();
    session.onMessage(connectPkt(1, 'pypi.org', 443));
    await tick();
    session.onMessage(encodeWispPacket(WISP.CLOSE, 1, Uint8Array.of(2)));
    await tick();
    expect(sockets[0].closedCalled).toBe(true);
    expect(sent.some((p) => p.type === WISP.CLOSE && p.streamId === 1)).toBe(false);
    session.close();
  });

  it('client ignoring credit: stream closed with 0x48, others unaffected', async () => {
    const sent = [];
    const fc = fakeConnect();
    const hang = (h, p) => {
      const s = fc.connect(h, p);
      if (h === 'github.com') s.opened = new Promise(() => {});
      return s;
    };
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: hang });
    session.onMessage(connectPkt(1, 'github.com', 443));
    session.onMessage(connectPkt(2, 'pypi.org', 443));
    for (let i = 0; i < 200; i++) session.onMessage(dataPkt(1, 'x'));
    session.onMessage(dataPkt(2, 'ok'));
    await tick();
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 1).payload[0]).toBe(0x48);
    expect(sent.some((p) => p.type === WISP.DATA && p.streamId === 2)).toBe(true);
    session.close();
  });

  it('duplicate CONNECT on a live id closes the existing stream and frees the slot', async () => {
    const { sent, session, sockets } = harness();
    session.onMessage(connectPkt(1, 'pypi.org', 443));
    await tick();
    session.onMessage(connectPkt(1, 'pypi.org', 443));
    await tick();
    expect(sockets[0].closedCalled).toBe(true);
    expect(session.streamCount).toBe(0);
    expect(sent.find((p) => p.type === WISP.CLOSE && p.streamId === 1).payload[0]).toBe(0x41);
    session.close();
  });

  it('byte cap counts both directions and ends the session', async () => {
    const onEnd = vi.fn();
    const sent = [];
    const fc = fakeConnect();
    const session = createWispSession({ send: (b) => sent.push(parseWispPacket(b)), connect: fc.connect, limits: { maxBytes: 10 }, onEnd });
    session.onMessage(connectPkt(1, 'pypi.org', 443));
    await tick();
    session.onMessage(dataPkt(1, '123456')); // 6 up + 6 echoed down = 12 > 10
    await tick();
    expect(onEnd).toHaveBeenCalled();
  });

  it('time cap ends the session', async () => {
    const onEnd = vi.fn();
    createWispSession({ send() {}, connect: fakeConnect().connect, limits: { maxMs: 10 }, onEnd });
    await new Promise((r) => setTimeout(r, 30));
    expect(onEnd).toHaveBeenCalled();
  });
});
