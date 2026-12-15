import { test, expect, type Browser, type BrowserContext, type Page, type WebSocketRoute } from '@playwright/test';

// An auto-picked fake "screen" so sharing runs headless.
test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--auto-select-desktop-capture-source=Entire screen'],
  },
});

/**
 * The dev server has no signaling Durable Object, so each test relays
 * /api/signal/<room> itself, with the same protocol as worker/signal-room.js.
 */
function signalRelay() {
  const rooms = new Map<string, WebSocketRoute[]>();
  return async (ctx: BrowserContext) => {
    await ctx.routeWebSocket(/\/api\/signal\//, ws => {
      const id = new URL(ws.url()).pathname.split('/').pop()!;
      const peers = rooms.get(id) ?? [];
      rooms.set(id, peers);
      if (peers.length >= 2) { ws.send(JSON.stringify({ type: 'full' })); void ws.close(); return; }
      const role = peers.length === 0 ? 'host' : 'guest';
      peers.push(ws);
      ws.send(JSON.stringify({ type: 'welcome', role }));
      if (role === 'guest') for (const p of peers) if (p !== ws) p.send(JSON.stringify({ type: 'peer-joined' }));
      ws.onMessage(m => {
        if (m === 'ping') { ws.send('pong'); return; }
        for (const p of peers) if (p !== ws) p.send(m);
      });
      ws.onClose(() => {
        const i = peers.indexOf(ws);
        if (i >= 0) peers.splice(i, 1);
        for (const p of peers) p.send(JSON.stringify({ type: 'peer-left' }));
      });
    });
  };
}

async function openPage(browser: Browser, relay: (c: BrowserContext) => Promise<void>, url: string): Promise<Page> {
  const ctx = await browser.newContext();
  await relay(ctx);
  const page = await ctx.newPage();
  await page.goto(url);
  return page;
}

const hydrated = (page: Page, name: RegExp) => page.waitForFunction(
  (src) => [...document.querySelectorAll('button')].some(b => new RegExp(src, 'i').test(b.textContent ?? '') && Object.keys(b).some(k => k.startsWith('__reactProps'))),
  name.source,
  { timeout: 60_000 },
);

const videoWidth = (page: Page) => page.evaluate(() => document.querySelector<HTMLVideoElement>('video[data-remote]')?.videoWidth ?? 0);

async function startSession(browser: Browser) {
  const relay = signalRelay();
  const sharer = await openPage(browser, relay, '/tools/screen-share');
  await hydrated(sharer, /share my screen/);
  await expect(sharer.getByText('Only share your screen with someone you know')).toBeVisible();
  await sharer.getByRole('button', { name: /share my screen/i }).click();
  await expect(sharer.getByText(/waiting for a viewer/i)).toBeVisible({ timeout: 30_000 });
  const link = (await sharer.getByTestId('share-link').textContent())!.trim();
  expect(link).toMatch(/\/tools\/screen-share#[a-z0-9]{10}$/);

  const viewer = await openPage(browser, relay, link);
  await hydrated(viewer, /view screen/);
  await viewer.getByRole('button', { name: /view screen/i }).click();

  // Both sides show the same verification code before anything is shown.
  const sharerCode = sharer.getByTestId('verification-code');
  const viewerCode = viewer.getByTestId('verification-code');
  await expect(sharerCode).toHaveText(/^\d{3} \d{3}$/, { timeout: 30_000 });
  await expect(viewerCode).toHaveText(await sharerCode.textContent() ?? '');
  await expect(viewer.getByText(/waiting for the sharer to allow/i)).toBeVisible();
  expect(await videoWidth(viewer)).toBe(0);
  return { sharer, viewer };
}

test('a viewer sees the screen only after the sharer allows it, can chat, and is told when sharing stops', async ({ browser }) => {
  test.setTimeout(120_000);
  const { sharer, viewer } = await startSession(browser);

  await sharer.getByRole('alertdialog').getByRole('button', { name: /allow viewing/i }).click();
  await expect(sharer.getByText(/sharing with 1 viewer/i)).toBeVisible();
  await expect.poll(() => videoWidth(viewer), { timeout: 30_000 }).toBeGreaterThan(0);
  expect(await videoWidth(viewer)).toBeLessThanOrEqual(1920);

  await viewer.getByPlaceholder(/type a message/i).fill('hello from the viewer');
  await viewer.getByPlaceholder(/type a message/i).press('Enter');
  await expect(sharer.getByText('hello from the viewer')).toBeVisible();

  await sharer.getByRole('button', { name: /stop sharing/i }).click();
  await expect(viewer.getByText(/the sharer stopped sharing/i)).toBeVisible({ timeout: 15_000 });
  await expect(sharer.getByText(/sharing stopped/i)).toBeVisible();
});

test('a declined viewer never receives the screen', async ({ browser }) => {
  test.setTimeout(120_000);
  const { sharer, viewer } = await startSession(browser);
  await sharer.getByRole('alertdialog').getByRole('button', { name: /decline/i }).click();
  await expect(viewer.getByText(/the sharer declined/i)).toBeVisible({ timeout: 15_000 });
  expect(await videoWidth(viewer)).toBe(0);
  await expect(sharer.getByText(/waiting for a viewer/i)).toBeVisible();
});

test('Indonesian page shows the warning in Indonesian', async ({ page }) => {
  await page.goto('/id/tools/screen-share');
  await expect(page.getByText('Hanya bagikan layar Anda kepada orang yang Anda kenal')).toBeVisible({ timeout: 60_000 });
});
