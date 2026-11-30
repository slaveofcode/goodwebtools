// Internet speed test helpers. The measuring is done by Cloudflare's open
// speed-test library against speed.cloudflare.com; nothing here talks to the
// network. Results are never logged anywhere (both log URLs are turned off).

export type Measurement =
  | { type: 'latency'; numPackets: number }
  | { type: 'download' | 'upload'; bytes: number; count: number; bypassMinDuration?: boolean }
  | { type: 'packetLoss' };

/** Steps for each test size. Quick suits mobile data; full measures fast lines (up to ~1 Gbps) accurately. */
export const MEASUREMENTS: Record<'quick' | 'full', Measurement[]> = {
  quick: [
    { type: 'latency', numPackets: 1 },
    { type: 'download', bytes: 1e5, count: 1, bypassMinDuration: true },
    { type: 'latency', numPackets: 20 },
    { type: 'download', bytes: 1e5, count: 8 },
    { type: 'download', bytes: 1e6, count: 6 },
    { type: 'upload', bytes: 1e5, count: 8 },
    { type: 'upload', bytes: 1e6, count: 4 },
  ],
  full: [
    { type: 'latency', numPackets: 1 },
    { type: 'download', bytes: 1e5, count: 1, bypassMinDuration: true },
    { type: 'latency', numPackets: 20 },
    { type: 'download', bytes: 1e5, count: 9 },
    { type: 'download', bytes: 1e6, count: 8 },
    { type: 'upload', bytes: 1e5, count: 8 },
    { type: 'upload', bytes: 1e6, count: 6 },
    { type: 'download', bytes: 1e7, count: 6 },
    { type: 'upload', bytes: 1e7, count: 4 },
  ],
};

/** Roughly how much data a plan transfers, in megabytes. */
export function dataUsedMB(plan: Measurement[]): number {
  return plan.reduce((s, m) => s + ('bytes' in m ? m.bytes * m.count : 0), 0) / 1e6;
}

/** Bits per second → Mbps text: 1 decimal under 1000, 2 under 1, "—" when unknown. */
export function fmtMbps(bps: number | undefined): string {
  if (bps === undefined || !Number.isFinite(bps)) return '—';
  const m = bps / 1e6;
  return m >= 1000 ? String(Math.round(m)) : m >= 1 ? (Math.round(m * 10) / 10).toString() : (Math.round(m * 100) / 100).toString();
}

export interface ConnMeta { ip: string; asn: string; server: string; city: string; country: string }

/** Connection details from the cf-meta-* headers of a test response. */
export function parseMeta(h: Headers): ConnMeta {
  const asn = h.get('cf-meta-asn') ?? '';
  return { ip: h.get('cf-meta-ip') ?? '', asn: asn ? `AS${asn}` : '', server: h.get('cf-meta-colo') ?? '', city: h.get('cf-meta-city') ?? '', country: h.get('cf-meta-country') ?? '' };
}

/** What the connection is good enough for (common rule-of-thumb thresholds). */
export function verdict(s: { download?: number; upload?: number; latency?: number; jitter?: number }): { video4k: boolean; videoCalls: boolean; gaming: boolean } {
  const down = (s.download ?? 0) / 1e6, up = (s.upload ?? 0) / 1e6, lat = s.latency ?? Infinity, jit = s.jitter ?? Infinity;
  return {
    video4k: down >= 25,
    videoCalls: down >= 3 && up >= 3 && lat <= 100 && jit <= 30,
    gaming: down >= 5 && lat <= 50 && jit <= 15,
  };
}
