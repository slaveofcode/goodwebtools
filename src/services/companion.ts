// Bridge to the optional GoodWebTools Companion browser extension. Everything here
// is progressive enhancement: if the extension isn't installed, detection simply
// resolves false and tools fall back to their pure-web flow. Communication is via
// window.postMessage (see extension/content.js) so it works regardless of the
// extension's id (unpacked / self-hosted builds included).

const PAGE = 'gwt-page';
const EXT = 'gwt-ext';

export interface CompanionCapture {
  dataUrl: string;
  width: number;
  height: number;
}

let nextId = 1;

/** Resolves true if the companion extension answers a ping within `timeout` ms. */
export function detectCompanion(timeout = 600): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const id = `ping-${nextId++}`;
    let done = false;
    const finish = (v: boolean) => {
      if (done) return;
      done = true;
      window.removeEventListener('message', onMsg);
      resolve(v);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window) return;
      const d = e.data;
      // Accept a direct pong, or the content script's unsolicited "hello" pong.
      if (d && d.source === EXT && d.type === 'pong' && (d.id === id || d.id === 'hello')) {
        finish(true);
      }
    };
    window.addEventListener('message', onMsg);
    window.postMessage({ source: PAGE, type: 'ping', id }, window.location.origin);
    setTimeout(() => finish(false), timeout);
  });
}

/** Ask the extension to capture the screen; resolves the full-frame PNG. */
export function companionCapture(timeout = 120000): Promise<CompanionCapture> {
  return new Promise((resolve, reject) => {
    const id = `cap-${nextId++}`;
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      fn();
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window) return;
      const d = e.data;
      if (!d || d.source !== EXT || d.type !== 'capture-result' || d.id !== id) return;
      if (d.ok && d.dataUrl) finish(() => resolve({ dataUrl: d.dataUrl, width: d.width, height: d.height }));
      else finish(() => reject(new Error(d.error || 'capture-failed')));
    };
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), timeout);
    window.addEventListener('message', onMsg);
    window.postMessage({ source: PAGE, type: 'capture', id }, window.location.origin);
  });
}

/** Data the extension hands to a tool page (right-click menu / launcher). */
export type HandoffPayload =
  /** Text for the tool's first text box — or box number `field` (0-based) when the first box is something else. */
  | { kind: 'text'; text: string; field?: number }
  /** Several texts, one per text box in order (e.g. both sides of Text Diff). */
  | { kind: 'texts'; texts: string[] }
  | { kind: 'file'; name: string; type: string; base64: string };

/** Fetch a handoff payload from the extension by id; null if it's gone, expired or there's no extension. */
export function requestHandoff(id: string, timeout = 5000): Promise<HandoffPayload | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const reqId = `handoff-${nextId++}`;
    let done = false;
    const finish = (v: HandoffPayload | null) => {
      if (done) return;
      done = true;
      window.removeEventListener('message', onMsg);
      clearTimeout(timer);
      resolve(v);
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window) return;
      const d = e.data;
      if (!d || d.source !== EXT || d.type !== 'handoff-result' || d.id !== reqId) return;
      finish(d.ok && d.payload ? (d.payload as HandoffPayload) : null);
    };
    const timer = setTimeout(() => finish(null), timeout);
    window.addEventListener('message', onMsg);
    window.postMessage({ source: PAGE, type: 'handoff-get', id: reqId, handoffId: id }, window.location.origin);
  });
}

// --- Remote tab (Screen Share) ---------------------------------------------------
// The sharer's page asks the extension to wait for a tab; the sharer then picks
// the tab from the extension's popup. See extension/lib/remote.js.

export type RemoteEvent =
  | { type: 'remote-stream'; streamId: string; title: string }
  | { type: 'remote-revoked'; reason?: string }
  | { type: 'remote-ended'; reason?: string };

/** Listen for Remote tab events from the extension; returns the unsubscribe function. */
export function onRemoteEvents(cb: (e: RemoteEvent) => void): () => void {
  const onMsg = (e: MessageEvent) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.source !== EXT) return;
    if (d.type === 'remote-stream' && typeof d.streamId === 'string') cb({ type: 'remote-stream', streamId: d.streamId, title: String(d.title ?? '') });
    else if (d.type === 'remote-revoked' || d.type === 'remote-ended') cb({ type: d.type, reason: typeof d.reason === 'string' ? d.reason : undefined });
  };
  window.addEventListener('message', onMsg);
  return () => window.removeEventListener('message', onMsg);
}

/** Send a Remote tab message to the extension (fire and forget). */
export function remotePost(type: 'remote-wait' | 'remote-control' | 'remote-input' | 'remote-end', extra: Record<string, unknown> = {}): void {
  if (typeof window === 'undefined') return;
  window.postMessage({ source: PAGE, type, ...extra }, window.location.origin);
}

/** Open the tab the extension captured for this page. */
export function tabStream(streamId: string): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } } as unknown as MediaTrackConstraints,
  });
}
