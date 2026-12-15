// Remote tab: lets a GoodWebTools Screen Share viewer control ONE tab.
//
// 1. The Screen Share page (sharer) asks to wait for a tab:   remote-wait
// 2. The sharer opens our popup on the tab to share and clicks the button,
//    which grants activeTab for that tab:                       remote-share-tab
//    We capture it for the Screen Share tab (tabCapture), inject the agent, and
//    hand the stream id to the page:                            → remote-stream
// 3. Only while the sharer has granted control does the page relay the viewer's
//    input:                                                     remote-control / remote-input
// 4. Either side can end it: the page (remote-end), the sharer in the shared tab
//    (Esc twice / Stop → remote-revoke), our "stop remote control" hotkey or
//    popup button, closing either tab, or the Screen Share page navigating away.
//
// Only GoodWebTools itself (see trustedPageOrigin) can be the Screen Share page.
// The session lives in storage.session so a restarted service worker keeps it,
// and every change runs in one queue so concurrent messages can't undo each other.

import { trustedPageOrigin, cleanInput } from './remote-guard.js';

const KEY = 'remoteSession';

const getSession = async () => (await chrome.storage.session.get(KEY))[KEY] || null;
const setSession = (s) => (s ? chrome.storage.session.set({ [KEY]: s }) : chrome.storage.session.remove(KEY));

let queue = Promise.resolve();
/** Run state changes one at a time. */
function serial(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

const unpacked = () => !('update_url' in chrome.runtime.getManifest());
const toPage = (tabId, msg) => chrome.tabs.sendMessage(tabId, { ...msg, target: 'gwt-page-bridge' }).catch(() => {});
const toAgent = (tabId, msg) => chrome.tabs.sendMessage(tabId, { type: 'gwt-remote', ...msg });

async function injectAgent(tabId) {
  await chrome.scripting.executeScript({ target: { tabId }, files: ['inject/remote-agent.js'] });
}

function originOf(url) {
  try { return new URL(url).origin; } catch { return ''; }
}

async function endSession(reason) {
  const s = await getSession();
  if (!s) return;
  await setSession(null);
  if (s.targetTabId) toAgent(s.targetTabId, { op: 'end' }).catch(() => {});
  if (reason !== 'page') toPage(s.pageTabId, { type: 'remote-ended', reason });
}

/** Handle a remote-* message. Returns a response object. */
export function handleRemote(msg, sender) {
  return serial(() => handle(msg, sender));
}

async function handle(msg, sender) {
  const fromTab = sender.tab?.id;
  // Our own pages (popup); a content script's sender.url is the web page instead.
  const fromExtensionPage = sender.id === chrome.runtime.id && !!sender.url?.startsWith(chrome.runtime.getURL(''));

  if (fromExtensionPage) {
    switch (msg?.type) {
      case 'remote-status': {
        const s = await getSession();
        return { ok: true, waiting: !!s && !s.targetTabId, active: !!s?.targetTabId, pageOrigin: s?.pageOrigin || '' };
      }
      case 'remote-share-tab': {
        const s = await getSession();
        if (!s || s.targetTabId) return { ok: false, error: 'no-page' };
        const tabId = Number(msg.tabId);
        if (!Number.isInteger(tabId) || tabId === s.pageTabId) return { ok: false, error: 'bad-tab' };
        try {
          const tab = await chrome.tabs.get(tabId);
          const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId, consumerTabId: s.pageTabId });
          await injectAgent(tabId);
          await setSession({ ...s, targetTabId: tabId, origin: originOf(tab.url) });
          toPage(s.pageTabId, { type: 'remote-stream', streamId, title: tab.title || '' });
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e?.message || 'capture-failed' };
        }
      }
      case 'remote-stop': {
        await revokeControl();
        return { ok: true };
      }
    }
    return { ok: false };
  }

  // Everything else must come from a GoodWebTools page (via content.js).
  if (fromTab == null || sender.frameId !== 0 || !trustedPageOrigin(sender.origin, unpacked())) return { ok: false, error: 'not-allowed' };

  if (msg?.type === 'remote-wait') {
    await endSession('replaced');
    await setSession({ pageTabId: fromTab, pageOrigin: sender.origin, targetTabId: null, control: false });
    return { ok: true };
  }

  const s = await getSession();
  if (!s || fromTab !== s.pageTabId) return { ok: false };

  switch (msg?.type) {
    case 'remote-control': {
      if (!s.targetTabId) return { ok: false };
      const on = msg.on === true;
      await setSession({ ...s, control: on });
      try { await toAgent(s.targetTabId, { op: 'control', on }); } catch {
        // The page navigated and the agent is gone: put it back.
        try { await injectAgent(s.targetTabId); await toAgent(s.targetTabId, { op: 'control', on }); } catch {
          if (on) { await setSession({ ...s, control: false }); toPage(s.pageTabId, { type: 'remote-revoked', reason: 'navigated' }); }
          return { ok: false };
        }
      }
      return { ok: true };
    }
    case 'remote-input': {
      const input = cleanInput(msg.input);
      if (!s.control || !s.targetTabId || !input) return { ok: false };
      toAgent(s.targetTabId, { op: 'input', input }).catch(() => {});
      return { ok: true };
    }
    case 'remote-end': {
      await endSession('page');
      return { ok: true };
    }
  }
  return { ok: false };
}

/** Take control back (hotkey, popup, or the agent in the shared tab). */
async function revokeControl() {
  const s = await getSession();
  if (!s?.control) return;
  await setSession({ ...s, control: false });
  if (s.targetTabId) toAgent(s.targetTabId, { op: 'control', on: false }).catch(() => {});
  toPage(s.pageTabId, { type: 'remote-revoked' });
}

/** The shared tab's own agent: the sharer pressed Esc twice or Stop there. */
export function handleRevoke(sender) {
  return serial(async () => {
    const s = await getSession();
    if (s && sender.tab?.id === s.targetTabId) await revokeControl();
  });
}

/** The "stop remote control" hotkey: browser-level, so no page can block it. */
export function stopRemoteControl() {
  return serial(revokeControl);
}

export function registerRemoteListeners() {
  chrome.tabs.onRemoved.addListener((tabId) => serial(async () => {
    const s = await getSession();
    if (!s) return;
    if (tabId === s.pageTabId) await endSession('page');
    else if (tabId === s.targetTabId) await endSession('tab-closed');
  }));
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => serial(async () => {
    const s = await getSession();
    if (!s) return;
    // The Screen Share page reloaded or went elsewhere: whatever loads next in
    // that tab must not inherit the session.
    if (tabId === s.pageTabId && (info.status === 'loading' || info.url)) { await endSession('page'); return; }
    // A navigation in the shared tab removes the agent. Put it back on the same
    // site (activeTab still covers it); on another site control stops and the
    // sharer can grant it again.
    if (tabId !== s.targetTabId || info.status !== 'complete') return;
    try {
      await injectAgent(tabId);
      if (s.control) {
        if (originOf(tab.url) !== s.origin) throw new Error('other-site');
        await toAgent(tabId, { op: 'control', on: true });
      }
    } catch {
      if (s.control) {
        await setSession({ ...s, control: false });
        toPage(s.pageTabId, { type: 'remote-revoked', reason: 'navigated' });
      }
    }
  }));
}
