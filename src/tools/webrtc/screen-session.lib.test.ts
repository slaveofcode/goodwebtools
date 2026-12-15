import { describe, it, expect } from 'vitest';
import {
  fingerprintsFromSdp, verificationCode, encodeControl, decodeControl, formatElapsed, SESSION_LIMIT_MS,
  makeNonce, commitTo, encodeHandshake, decodeHandshake,
} from './screen-session.lib';

const NS = 'a'.repeat(32);
const NV = 'b'.repeat(32);

const A = 'sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
const B = 'sha-256 11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF';
const sdpWith = (...fps: string[]) => ['v=0', 'm=video 9 UDP/TLS/RTP/SAVPF 96', ...fps.map(f => `a=fingerprint:${f}`)].join('\r\n');

describe('fingerprintsFromSdp', () => {
  it('reads every DTLS fingerprint, normalised and de-duplicated', () => {
    expect(fingerprintsFromSdp(sdpWith(A, A.toLowerCase()))).toEqual([A.toUpperCase()]);
  });
  it('returns nothing for a missing description', () => {
    expect(fingerprintsFromSdp(undefined)).toEqual([]);
    expect(fingerprintsFromSdp('v=0')).toEqual([]);
  });
});

describe('verificationCode', () => {
  it('is the same six digits on both sides', async () => {
    const sharer = await verificationCode(sdpWith(A), sdpWith(B), NS, NV);
    const viewer = await verificationCode(sdpWith(B), sdpWith(A), NS, NV);
    expect(sharer).toMatch(/^\d{3} \d{3}$/);
    expect(viewer).toBe(sharer);
  });
  it('changes when a fingerprint changes (a relay in the middle)', async () => {
    const C = B.replace('11:22', '11:23');
    expect(await verificationCode(sdpWith(A), sdpWith(C), NS, NV)).not.toBe(await verificationCode(sdpWith(A), sdpWith(B), NS, NV));
  });
  it('changes with either nonce, so a relay can’t pick its certificate to match', async () => {
    const base = await verificationCode(sdpWith(A), sdpWith(B), NS, NV);
    expect(await verificationCode(sdpWith(A), sdpWith(B), 'c'.repeat(32), NV)).not.toBe(base);
    expect(await verificationCode(sdpWith(A), sdpWith(B), NS, 'c'.repeat(32))).not.toBe(base);
  });
  it('depends on which nonce is the sharer’s', async () => {
    expect(await verificationCode(sdpWith(A), sdpWith(B), NV, NS)).not.toBe(await verificationCode(sdpWith(A), sdpWith(B), NS, NV));
  });
  it('is null until both descriptions carry a fingerprint', async () => {
    expect(await verificationCode(sdpWith(A), undefined, NS, NV)).toBeNull();
    expect(await verificationCode('v=0', sdpWith(B), NS, NV)).toBeNull();
  });
});

describe('nonce commitment', () => {
  it('makes 128-bit hex nonces', () => {
    expect(makeNonce()).toMatch(/^[0-9a-f]{32}$/);
    expect(makeNonce()).not.toBe(makeNonce());
  });
  it('commits to a nonce with SHA-256', async () => {
    expect(await commitTo(NS)).toMatch(/^[0-9a-f]{64}$/);
    expect(await commitTo(NS)).toBe(await commitTo(NS));
    expect(await commitTo(NV)).not.toBe(await commitTo(NS));
  });
  it('round-trips handshake messages and rejects malformed ones', () => {
    expect(decodeHandshake(encodeHandshake('commit', 'f'.repeat(64)))).toEqual({ step: 'commit', value: 'f'.repeat(64) });
    expect(decodeHandshake(encodeHandshake('nonce', NV))).toEqual({ step: 'nonce', value: NV });
    expect(decodeHandshake(encodeHandshake('reveal', NS))).toEqual({ step: 'reveal', value: NS });
    expect(decodeHandshake(JSON.stringify({ kind: 'handshake', step: 'nonce', value: 'xyz' }))).toBeNull();
    expect(decodeHandshake(JSON.stringify({ kind: 'handshake', step: 'commit', value: NS }))).toBeNull();
    expect(decodeHandshake(JSON.stringify({ kind: 'handshake', step: 'other', value: NS }))).toBeNull();
    expect(decodeHandshake('nope')).toBeNull();
  });
});

describe('control messages', () => {
  it('round-trips allow, deny, bye and control changes', () => {
    for (const kind of ['allow', 'deny', 'bye', 'control-on', 'control-off'] as const) {
      expect(decodeControl(encodeControl(kind))).toBe(kind);
    }
  });
  it('ignores chat and junk', () => {
    expect(decodeControl(JSON.stringify({ kind: 'chat', text: 'hi' }))).toBeNull();
    expect(decodeControl('not json')).toBeNull();
    expect(decodeControl(JSON.stringify({ kind: 'control' }))).toBeNull();
  });
});

describe('formatElapsed', () => {
  it('shows minutes and seconds, and hours when needed', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(65_000)).toBe('1:05');
    expect(formatElapsed(3_725_000)).toBe('1:02:05');
  });
  it('caps a session at two hours', () => {
    expect(SESSION_LIMIT_MS).toBe(2 * 60 * 60 * 1000);
  });
});
