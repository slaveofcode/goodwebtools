import { test, expect, chromium, type BrowserContext, type Page, type Worker, type WebSocketRoute } from '@playwright/test';
import path from 'node:path';

// Remote tab end to end: the Screen Share page waits for a tab, the sharer picks
// one through the extension (the toolbar click is triggered over CDP, which grants
// activeTab like a real click), a viewer joins and, once allowed and given
// control, clicks and types in the shared tab.
const EXT = path.join(__dirname, '..', '..', 'extension');
const TARGET = 'http://remote-target.test/';
const TARGET_HTML = `<!doctype html><html><body style="margin:0;font:20px sans-serif">
  <button id="btn" style="position:absolute;left:100px;top:100px;width:300px;height:120px">Clicked 0</button>
  <input id="inp" style="position:absolute;left:100px;top:320px;width:400px;height:60px;font-size:24px">
  <script>let n=0;btn.onclick=()=>{btn.textContent='Clicked '+(++n)}</script></body></html>`;

function relaySignals(ctx: BrowserContext) {
  const rooms = new Map<string, WebSocketRoute[]>();
  return ctx.routeWebSocket(/\/api\/signal\//, ws => {
    const id = new URL(ws.url()).pathname.split('/').pop()!;
    const peers = rooms.get(id) ?? [];
    rooms.set(id, peers);
    if (peers.length >= 2) { ws.send(JSON.stringify({ type: 'full' })); void ws.close(); return; }
    const role = peers.length === 0 ? 'host' : 'guest';
    peers.push(ws);
    ws.send(JSON.stringify({ type: 'welcome', role }));
    if (role === 'guest') for (const p of peers) if (p !== ws) p.send(JSON.stringify({ type: 'peer-joined' }));
    ws.onMessage(m => { if (m === 'ping') ws.send('pong'); else for (const p of peers) if (p !== ws) p.send(m); });
    ws.onClose(() => {
      peers.splice(peers.indexOf(ws), 1);
      for (const p of peers) p.send(JSON.stringify({ type: 'peer-left' }));
    });
  });
}

async function launch() {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const isExt = (w: Worker) => w.url().startsWith('chrome-extension://');
  const sw = ctx.serviceWorkers().find(isExt) ?? (await ctx.waitForEvent('serviceworker', { predicate: isExt }));
  await relaySignals(ctx);
  await ctx.route(`${TARGET}**`, r => r.fulfill({ contentType: 'text/html', body: TARGET_HTML }));
  return { ctx, sw, extId: new URL(sw.url()).host };
}

/** What a click on the toolbar icon does for activeTab, for the tab showing `url`. */
async function clickToolbarIcon(ctx: BrowserContext, extId: string, url: string) {
  const cdp = await ctx.browser()!.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{}] });
  const tab = targetInfos.find(t => t.type === 'tab' && t.url === url);
  await cdp.send('Extensions.triggerAction' as never, { id: extId, targetId: tab!.targetId } as never);
}

const hydrated = (page: Page, re: RegExp) => page.waitForFunction(
  src => [...document.querySelectorAll('button')].some(b => new RegExp(src, 'i').test(b.textContent ?? '') && Object.keys(b).some(k => k.startsWith('__reactProps'))),
  re.source, { timeout: 60_000 },
);

/** Click the viewer's picture where the target page has `selector`. */
async function clickRemote(viewer: Page, target: Page, selector: string) {
  const at = await target.evaluate(sel => {
    const r = document.querySelector(sel)!.getBoundingClientRect();
    return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight };
  }, selector);
  const pos = await viewer.locator('video[data-remote]').evaluate((v: HTMLVideoElement, p) => {
    const b = v.getBoundingClientRect();
    const scale = Math.min(b.width / v.videoWidth, b.height / v.videoHeight);
    const w = v.videoWidth * scale, h = v.videoHeight * scale;
    return { x: b.left + (b.width - w) / 2 + p.x * w, y: b.top + (b.height - h) / 2 + p.y * h };
  }, at);
  await viewer.mouse.click(pos.x, pos.y);
}

test('a viewer controls the shared tab only while the sharer allows it', async ({ baseURL }) => {
  test.setTimeout(150_000);
  const { ctx, sw, extId } = await launch();
  try {
    const sharer = await ctx.newPage();
    await sharer.goto(`${baseURL}/tools/screen-share`);
    await hydrated(sharer, /share my screen/);
    await sharer.getByLabel('A browser tab the viewer can control').check();
    await sharer.getByRole('button', { name: /pick a tab to share/i }).click();
    await expect(sharer.getByText('Now pick the tab')).toBeVisible();

    const target = await ctx.newPage();
    await target.goto(TARGET);
    await target.bringToFront();
    await clickToolbarIcon(ctx, extId, TARGET);
    // The popup's button: share the active tab.
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    const targetId = await sw.evaluate(async url => (await chrome.tabs.query({})).find(t => t.url === url)?.id, TARGET);
    expect(await popup.evaluate(id => chrome.runtime.sendMessage({ type: 'remote-share-tab', tabId: id }), targetId)).toMatchObject({ ok: true });
    await popup.close();

    await expect(sharer.getByText(/waiting for a viewer/i)).toBeVisible({ timeout: 30_000 });
    const link = (await sharer.getByTestId('share-link').textContent())!.trim();

    const viewer = await ctx.newPage();
    await viewer.goto(link);
    await hydrated(viewer, /view screen/);
    await viewer.getByRole('button', { name: /view screen/i }).click();
    await expect(sharer.getByTestId('verification-code')).toHaveText(/^\d{3} \d{3}$/, { timeout: 30_000 });
    await sharer.getByRole('alertdialog').getByRole('button', { name: /allow viewing/i }).click();
    await expect.poll(() => viewer.locator('video[data-remote]').evaluate((v: HTMLVideoElement) => v.videoWidth), { timeout: 30_000 }).toBeGreaterThan(0);

    // Without control, a click on the picture does nothing.
    await expect(viewer.getByTestId('control-surface')).toHaveCount(0);
    await clickRemote(viewer, target, '#btn');
    await viewer.waitForTimeout(500);
    await expect(target.locator('#btn')).toHaveText('Clicked 0');

    await sharer.getByRole('button', { name: /let the viewer control this tab/i }).click();
    await expect(viewer.getByText(/you can control the shared tab/i)).toBeVisible();
    // The in-tab banner lives in a closed shadow root; its host is attached on control.
    await expect(target.locator('gwt-remote')).toHaveCount(1);

    await clickRemote(viewer, target, '#btn');
    await expect(target.locator('#btn')).toHaveText('Clicked 1');
    await clickRemote(viewer, target, '#inp');
    await viewer.keyboard.type('hi there');
    await viewer.keyboard.press('Backspace');
    await expect(target.locator('#inp')).toHaveValue('hi ther');

    // The sharer presses Esc twice in the shared tab: control ends everywhere.
    await target.bringToFront();
    await target.keyboard.press('Escape');
    await target.keyboard.press('Escape');
    await expect(sharer.getByText('You took back control.')).toBeVisible();
    await expect(viewer.getByText(/the sharer took back control/i)).toBeVisible();
    await clickRemote(viewer, target, '#btn');
    await viewer.waitForTimeout(500);
    await expect(target.locator('#btn')).toHaveText('Clicked 1');

    // Granted again, then stopped from the extension's popup (same path as the Alt+Shift+X hotkey).
    await sharer.getByRole('button', { name: /let the viewer control this tab/i }).click();
    await expect(viewer.getByText(/you can control the shared tab/i)).toBeVisible();
    const popup2 = await ctx.newPage();
    await popup2.goto(`chrome-extension://${extId}/popup.html`);
    expect(await popup2.evaluate(() => chrome.runtime.sendMessage({ type: 'remote-status' }))).toMatchObject({ active: true });
    await popup2.evaluate(() => chrome.runtime.sendMessage({ type: 'remote-stop' }));
    await expect(sharer.getByText('You took back control.')).toBeVisible();
    await expect(viewer.getByText(/the sharer took back control/i)).toBeVisible();

    // Stopping the share releases the tab in the extension.
    await sharer.getByRole('button', { name: /stop sharing/i }).click();
    await expect.poll(() => sw.evaluate(async () => (await chrome.storage.session.get('remoteSession')).remoteSession ?? null)).toBeNull();
  } finally {
    await ctx.close();
  }
});

test('a page that isn’t GoodWebTools can’t start a Remote tab session, even where the bridge runs', async () => {
  const { ctx, sw, extId } = await launch();
  try {
    // content.js also runs on *.workers.dev previews, which anyone can register.
    await ctx.route('https://lookalike.workers.dev/**', r => r.fulfill({ contentType: 'text/html', body: '<h1>not us</h1>' }));
    const evil = await ctx.newPage();
    await evil.goto('https://lookalike.workers.dev/');
    await expect.poll(() => evil.evaluate(() => new Promise(res => {
      addEventListener('message', e => { if (e.data?.source === 'gwt-ext' && e.data.type === 'remote-wait-result') res(e.data.ok); });
      postMessage({ source: 'gwt-page', type: 'remote-wait', id: 'x' }, location.origin);
    })), { timeout: 15_000 }).toBe(false);
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    expect(await popup.evaluate(() => chrome.runtime.sendMessage({ type: 'remote-status' }))).toMatchObject({ waiting: false, active: false });
    expect(await sw.evaluate(async () => (await chrome.storage.session.get('remoteSession')).remoteSession ?? null)).toBeNull();
  } finally {
    await ctx.close();
  }
});
