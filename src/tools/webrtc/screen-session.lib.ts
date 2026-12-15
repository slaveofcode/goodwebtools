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

const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** A fresh 128-bit nonce, as 32 hex digits. */
export function makeNonce(): string {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

/** The SHA-256 commitment to a nonce, as 64 hex digits. */
export async function commitTo(nonce: string): Promise<string> {
  return hex(await sha256(`gwt-screen-share-commit|${nonce}`));
}

/**
 * Six digits ("123 456") from both sides' DTLS fingerprints and two nonces.
 *
 * The nonces are exchanged commit-then-reveal over the encrypted data channel:
 * the sharer sends commitTo(sharerNonce), the viewer answers with its nonce, the
 * sharer reveals its nonce and the viewer checks it. A relay in the middle (even
 * our signaling server) would run two separate connections, and in each it must
 * fix its own nonce before learning the other side's, so it can't steer the two
 * codes to match: they agree by chance one time in a million.
 * The result doesn't depend on which side computes it.
 */
export async function verificationCode(
  localSdp: string | undefined | null, remoteSdp: string | undefined | null,
  sharerNonce: string, viewerNonce: string,
): Promise<string | null> {
  const local = fingerprintsFromSdp(localSdp);
  const remote = fingerprintsFromSdp(remoteSdp);
  if (!local.length || !remote.length) return null;
  const material = `${[...local, ...remote].sort().join('|')}|S:${sharerNonce}|V:${viewerNonce}`;
  const digest = await sha256(material);
  const n = ((digest[0] << 24) | (digest[1] << 16) | (digest[2] << 8) | digest[3]) >>> 0;
  const digits = String(n % 1_000_000).padStart(6, '0');
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export type HandshakeStep = 'commit' | 'nonce' | 'reveal';

export function encodeHandshake(step: HandshakeStep, value: string): string {
  return JSON.stringify({ kind: 'handshake', step, value });
}

/** A handshake frame with a well-formed value, or null. */
export function decodeHandshake(raw: string): { step: HandshakeStep; value: string } | null {
  let obj: unknown;
  try { obj = JSON.parse(raw); } catch { return null; }
  if (!obj || typeof obj !== 'object') return null;
  const m = obj as Record<string, unknown>;
  if (m.kind !== 'handshake' || typeof m.value !== 'string') return null;
  if (m.step === 'commit') return /^[0-9a-f]{64}$/.test(m.value) ? { step: 'commit', value: m.value } : null;
  if (m.step === 'nonce' || m.step === 'reveal') return /^[0-9a-f]{32}$/.test(m.value) ? { step: m.step, value: m.value } : null;
  return null;
}

export type ControlKind = 'allow' | 'deny' | 'bye' | 'control-on' | 'control-off';
const CONTROL_KINDS: readonly ControlKind[] = ['allow', 'deny', 'bye', 'control-on', 'control-off'];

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
