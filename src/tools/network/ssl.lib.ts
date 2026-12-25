// SSL Certificate Checker: host input, the /api/ssl answer, and what the page says about
// a certificate (which one is in use, days left, warnings).
import { normalizeDomain } from './dns.lib';

export interface CtCert {
  id: number;
  issuer: string;
  commonName: string | null;
  sans: string[];
  notBefore: string;
  notAfter: string;
  /** Empty when the source (Cert Spotter) doesn't give it; then sha256 is set. */
  serial: string;
  sha256?: string;
  loggedAt: string | null;
}
export type LiveResult =
  | { ok: true; status: number; location?: string | null; ms?: number; self?: boolean }
  | { ok: false; error: 'timeout' | 'tls' | 'dns' | 'network'; status?: number; message?: string };
export type CtResult =
  | { status: 'ok'; source?: 'certspotter' | 'crt.sh'; certs: CtCert[]; total: number; truncated: boolean }
  | { status: 'unavailable'; reason: 'timeout' | 'upstream' | 'too-large' };
export interface SslAnswer { host: string; checkedAt: string; live: LiveResult; ct: CtResult }

export type HostInput = { ok: true; host: string } | { ok: false; error: 'empty' | 'invalid' | 'ip' };

const LOCAL_TLDS = new Set(['localhost', 'local', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private', 'test', 'example', 'invalid', 'onion', 'arpa', 'alt']);

export function normalizeHost(input: string): HostInput {
  const n = normalizeDomain(input);
  if (!n.ok) return n;
  if (n.kind === 'ip') return { ok: false, error: 'ip' };
  const labels = n.name.split('.');
  if (labels.length < 2 || n.name.includes('_') || LOCAL_TLDS.has(labels[labels.length - 1])) return { ok: false, error: 'invalid' };
  return { ok: true, host: n.name };
}

/** Split an RFC 4514-ish DN ("C=US, O=\"DigiCert, Inc.\", CN=…") into attributes. */
function dnParts(dn: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /\s*([A-Za-z0-9.]+)=("(?:[^"\\]|\\.)*"|[^,]*)\s*(?:,|$)/g;
  for (const m of dn.matchAll(re)) {
    if (!m[1]) continue;
    out[m[1]] = m[2].startsWith('"') ? m[2].slice(1, -1).replace(/\\(.)/g, '$1') : m[2].trim();
  }
  return out;
}

export function issuerLabel(dn: string): string {
  const p = dnParts(dn);
  if (p.O && p.CN) return `${p.O} (${p.CN})`;
  return p.O || p.CN || dn;
}

export function hostMatches(names: string[], host: string): boolean {
  const h = host.toLowerCase();
  return names.some(raw => {
    const n = raw.toLowerCase();
    if (n === h) return true;
    if (!n.startsWith('*.')) return false;
    const rest = n.slice(1); // ".example.com"
    return h.endsWith(rest) && !h.slice(0, -rest.length).includes('.') && h.length > rest.length;
  });
}

const t = (s: string) => new Date(s).getTime();
const validAt = (c: CtCert, now: Date) => t(c.notBefore) <= now.getTime() && now.getTime() < t(c.notAfter);

/** The newest certificate valid right now that covers the host (else the newest valid one), or null. */
export function currentCert(certs: CtCert[], host: string, now = new Date()): CtCert | null {
  const valid = certs.filter(c => validAt(c, now)).sort((a, b) => t(b.notBefore) - t(a.notBefore));
  return valid.find(c => hostMatches(c.sans, host)) ?? valid[0] ?? null;
}

export function daysLeft(notAfter: string, now = new Date()): number {
  return Math.floor((t(notAfter) - now.getTime()) / 86_400_000);
}

export type CertWarning = 'expired' | 'expires-soon' | 'not-yet-valid' | 'host-mismatch';

export function certWarnings(c: Pick<CtCert, 'notBefore' | 'notAfter' | 'sans'>, host: string | null, now = new Date()): CertWarning[] {
  const w: CertWarning[] = [];
  if (t(c.notAfter) <= now.getTime()) w.push('expired');
  else if (t(c.notBefore) > now.getTime()) w.push('not-yet-valid');
  else if (daysLeft(c.notAfter, now) < 30) w.push('expires-soon');
  if (host && !hostMatches(c.sans, host)) w.push('host-mismatch');
  return w;
}

export function parseSslAnswer(body: unknown): SslAnswer | null {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  const ct = b.ct as Record<string, unknown> | undefined;
  if (typeof b.host !== 'string' || !b.live || typeof b.live !== 'object' || !ct || typeof ct !== 'object') return null;
  if (ct.status === 'ok' && !Array.isArray(ct.certs)) return null;
  if (ct.status !== 'ok' && ct.status !== 'unavailable') return null;
  return { host: b.host, checkedAt: typeof b.checkedAt === 'string' ? b.checkedAt : '', live: b.live as LiveResult, ct: ct as unknown as CtResult };
}
