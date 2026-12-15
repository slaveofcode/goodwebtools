// Bridge between the GoodWebTools web app and the extension.
//
// The web page can't call chrome.* APIs and doesn't know our extension id, so it
// talks to us with window.postMessage and we relay to the service worker. This
// keeps the bridge working for unpacked / self-hosted builds where the id varies.
//
// Page → us:   { source: 'gwt-page', type: 'ping' | 'capture' | 'handoff-get', id }
// Us → page:   { source: 'gwt-ext',  type: 'pong' | 'capture-result' | 'handoff-result', id, ... }
//
// Remote tab (Screen Share): the page sends remote-wait / remote-control /
// remote-input / remote-end; the worker answers with remote-stream /
// remote-revoked / remote-ended, which we pass on to the page.

const PAGE = 'gwt-page';
const EXT = 'gwt-ext';

function post(msg) {
  window.postMessage({ source: EXT, ...msg }, window.location.origin);
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const data = event.data;
  if (!data || data.source !== PAGE) return;

  if (data.type === 'ping') {
    post({ type: 'pong', id: data.id, version: chrome.runtime.getManifest().version });
    return;
  }

  if (data.type === 'handoff-get') {
    chrome.runtime.sendMessage({ type: 'handoff-get', handoffId: String(data.handoffId || '') }, (res) => {
      const ok = !chrome.runtime.lastError && !!res?.ok;
      post({ type: 'handoff-result', id: data.id, ok, payload: ok ? res.payload : undefined });
    });
    return;
  }

  if (data.type === 'remote-wait' || data.type === 'remote-control' || data.type === 'remote-input' || data.type === 'remote-end') {
    const msg = { type: data.type };
    if (data.type === 'remote-control') msg.on = !!data.on;
    if (data.type === 'remote-input') msg.input = data.input;
    chrome.runtime.sendMessage(msg, (res) => {
      const ok = !chrome.runtime.lastError && !!res?.ok;
      if (data.id) post({ type: `${data.type}-result`, id: data.id, ok });
    });
    return;
  }

  if (data.type === 'capture') {
    chrome.runtime.sendMessage({ type: 'capture' }, (res) => {
      if (chrome.runtime.lastError) {
        post({ type: 'capture-result', id: data.id, ok: false, error: chrome.runtime.lastError.message });
        return;
      }
      post({ type: 'capture-result', id: data.id, ...res });
    });
  }
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.target !== 'gwt-page-bridge') return;
  if (msg.type === 'remote-stream') post({ type: 'remote-stream', streamId: String(msg.streamId), title: String(msg.title || '') });
  else if (msg.type === 'remote-revoked' || msg.type === 'remote-ended') post({ type: msg.type, reason: msg.reason ? String(msg.reason) : undefined });
});

// Announce presence so a tool mounted after us can detect the extension without polling.
post({ type: 'pong', id: 'hello', version: chrome.runtime.getManifest().version });
