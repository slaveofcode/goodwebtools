import { describe, it, expect } from 'vitest';
import {
  fingerprintsFromSdp, verificationCode, encodeControl, decodeControl, formatElapsed, SESSION_LIMIT_MS,
} from './screen-session.lib';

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
    const sharer = await verificationCode(sdpWith(A), sdpWith(B));
    const viewer = await verificationCode(sdpWith(B), sdpWith(A));
    expect(sharer).toMatch(/^\d{3} \d{3}$/);
    expect(viewer).toBe(sharer);
  });
  it('changes when a fingerprint changes (a relay in the middle)', async () => {
    const C = B.replace('11:22', '11:23');
    expect(await verificationCode(sdpWith(A), sdpWith(C))).not.toBe(await verificationCode(sdpWith(A), sdpWith(B)));
  });
  it('is null until both descriptions carry a fingerprint', async () => {
    expect(await verificationCode(sdpWith(A), undefined)).toBeNull();
    expect(await verificationCode('v=0', sdpWith(B))).toBeNull();
  });
});

describe('control messages', () => {
  it('round-trips allow, deny and bye', () => {
    for (const kind of ['allow', 'deny', 'bye'] as const) {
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
