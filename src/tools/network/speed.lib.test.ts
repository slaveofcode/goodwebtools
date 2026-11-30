import { describe, it, expect } from 'vitest';
import { MEASUREMENTS, dataUsedMB, fmtMbps, parseMeta, verdict } from './speed.lib';

describe('measurement plans', () => {
  it('the quick test uses far less data than the full one', () => {
    expect(dataUsedMB(MEASUREMENTS.quick)).toBeLessThan(25);
    expect(dataUsedMB(MEASUREMENTS.full)).toBeGreaterThan(80);
    expect(dataUsedMB(MEASUREMENTS.full)).toBeLessThan(150);
  });
  it('never measures packet loss (needs an outside relay server)', () => {
    expect([...MEASUREMENTS.quick, ...MEASUREMENTS.full].some(m => m.type === 'packetLoss')).toBe(false);
  });
});

describe('fmtMbps', () => {
  it.each([[95_400_000, '95.4'], [1_234_000_000, '1234'], [850_000, '0.85'], [undefined, '—']])('%s bps → %s', (bps, out) => {
    expect(fmtMbps(bps as number | undefined)).toBe(out);
  });
});

describe('parseMeta', () => {
  it('reads the connection details Cloudflare returns', () => {
    const h = new Headers({ 'cf-meta-ip': '203.0.113.7', 'cf-meta-asn': '7713', 'cf-meta-colo': 'CGK', 'cf-meta-city': 'Jakarta', 'cf-meta-country': 'ID' });
    expect(parseMeta(h)).toEqual({ ip: '203.0.113.7', asn: 'AS7713', server: 'CGK', city: 'Jakarta', country: 'ID' });
  });
  it('copes with missing headers', () => {
    expect(parseMeta(new Headers())).toEqual({ ip: '', asn: '', server: '', city: '', country: '' });
  });
});

describe('verdict', () => {
  it('says what the connection is good for', () => {
    expect(verdict({ download: 50e6, upload: 10e6, latency: 20, jitter: 3 })).toEqual({ video4k: true, videoCalls: true, gaming: true });
    expect(verdict({ download: 8e6, upload: 1e6, latency: 120, jitter: 40 })).toEqual({ video4k: false, videoCalls: false, gaming: false });
  });
});
