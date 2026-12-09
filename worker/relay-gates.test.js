// worker/relay-gates.test.js
// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { rateLimitKey, rateLimitGate, pausedGate } from './relay-gates.js';

describe('rateLimitKey', () => {
  it('keeps IPv4 addresses unchanged', () => {
    expect(rateLimitKey('203.0.113.7')).toBe('203.0.113.7');
    expect(rateLimitKey(null)).toBe('unknown');
  });
  it('keys IPv6 addresses by their /64', () => {
    const a = rateLimitKey('2001:db8:1:2:aaaa:bbbb:cccc:dddd');
    expect(a).toBe('2001:db8:1:2::/64');
    expect(rateLimitKey('2001:db8:1:2::1')).toBe(a);
    expect(rateLimitKey('2001:0DB8:0001:0002:0:0:0:ffff')).toBe(a);
    expect(rateLimitKey('2001:db8:1:3::1')).not.toBe(a);
  });
  it('expands :: compression correctly', () => {
    expect(rateLimitKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(rateLimitKey('::1')).toBe('0:0:0:0::/64');
    expect(rateLimitKey('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(rateLimitKey('::ffff:192.0.2.1')).toBe('0:0:0:0::/64');
  });
  it('passes through something it cannot parse', () => {
    expect(rateLimitKey('1::2::3')).toBe('1::2::3');
    expect(rateLimitKey('zz:1::')).toBe('zz:1::');
  });
});

describe('rateLimitGate', () => {
  it('limits a rotating IPv6 client under one key', async () => {
    const limit = vi.fn(async () => ({ success: true }));
    const call = (ip) => rateLimitGate({ L: { limit } }, 'L', new Request('https://x/', { headers: { 'CF-Connecting-IP': ip } }));
    await call('2001:db8:1:2::a');
    await call('2001:db8:1:2::b');
    await call('198.51.100.1');
    expect(limit.mock.calls.map(([o]) => o.key)).toEqual(['2001:db8:1:2::/64', '2001:db8:1:2::/64', '198.51.100.1']);
  });
});

describe('pausedGate', () => {
  it('reads BUILD_RELAY from env (a var or a secret)', async () => {
    const r = pausedGate({ BUILD_RELAY: 'off' });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: 'paused' });
    expect(pausedGate({})).toBeNull();
  });
});
