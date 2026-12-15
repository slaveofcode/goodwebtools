/**
 * Screen Share session helpers: the verification code both people compare, the
 * tiny control messages on the data channel, and the session clock.
 */

/** A sharing session ends on its own after two hours. */
export const SESSION_LIMIT_MS = 2 * 60 * 60 * 1000;

/** The DTLS certificate fingerprints in a session description, upper-cased and unique. */
export function fingerprintsFromSdp(sdp: string | undefined | null): string[] {
  if (!sdp) return [];
  const out = new Set<string>();
  for (const line of sdp.split(/\r?\n/)) {
    if (line.startsWith('a=fingerprint:')) out.add(line.slice('a=fingerprint:'.length).trim().toUpperCase());
  }
  return [...out];
}

/**
 * Six digits ("123 456") derived from both sides' DTLS fingerprints. Each
 * browser computes it from its own and the other side's certificate, so the two
 * codes match only when nothing sits between them — not even our signaling
 * server. Order-independent, so sharer and viewer get the same code.
 */
export async function verificationCode(localSdp: string | undefined | null, remoteSdp: string | undefined | null): Promise<string | null> {
  const local = fingerprintsFromSdp(localSdp);
  const remote = fingerprintsFromSdp(remoteSdp);
  if (!local.length || !remote.length) return null;
  const material = [...local, ...remote].sort().join('|');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(material)));
  const n = ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  const digits = String(n % 1_000_000).padStart(6, '0');
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export type ControlKind = 'allow' | 'deny' | 'bye';
const CONTROL_KINDS: readonly ControlKind[] = ['allow', 'deny', 'bye'];

export function encodeControl(kind: ControlKind): string {
  return JSON.stringify({ kind: 'control', control: kind });
}

/** The control message in a data-channel frame, or null for chat and anything else. */
export function decodeControl(raw: string): ControlKind | null {
  let obj: unknown;
  try { obj = JSON.parse(raw); } catch { return null; }
  if (!obj || typeof obj !== 'object') return null;
  const m = obj as Record<string, unknown>;
  if (m.kind !== 'control') return null;
  return CONTROL_KINDS.includes(m.control as ControlKind) ? (m.control as ControlKind) : null;
}

/** "m:ss", or "h:mm:ss" from an hour on. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
