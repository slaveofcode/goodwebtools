import { test, expect, chromium, type BrowserContext, type Download } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { unzipSync } from 'fflate';

// "Grab video frames": the toolbar click (triggered over CDP, which grants
// activeTab like a real click) and the popup button open a panel on the page
// that saves frames straight from its <video>.
const EXT = path.join(__dirname, '..', '..', 'extension');
const TARGET = 'http://video-frames.test/';
// A 640×360 video drawn live from a canvas, so the test needs no media file.
const TARGET_HTML = `<!doctype html><html><head><title>Demo clip - YouTube</title></head><body style="margin:0">
  <canvas id="c" width="640" height="360" style="display:none"></canvas>
  <video id="v" muted autoplay playsinline style="width:640px;height:360px"></video>
  <script>
    const c = document.getElementById('c'), x = c.getContext('2d'); let f = 0;
    setInterval(() => { x.fillStyle = 'hsl(' + (f++ * 7 % 360) + ',80%,50%)'; x.fillRect(0, 0, 640, 360); }, 33);
    v.srcObject = c.captureStream(30);
  </script></body></html>`;

async function launch() {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.PW_CHROMIUM_PATH || undefined,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'],
    acceptDownloads: true,
  });
  const isExt = (w: { url(): string }) => w.url().startsWith('chrome-extension://');
  const sw = ctx.serviceWorkers().find(isExt) ?? (await ctx.waitForEvent('serviceworker', { predicate: isExt }));
  await ctx.route(`${TARGET}**`, r => r.fulfill({ contentType: 'text/html', body: TARGET_HTML }));
  return { ctx, sw, extId: new URL(sw.url()).host };
}

async function clickToolbarIcon(ctx: BrowserContext, extId: string, url: string) {
  const cdp = await ctx.browser()!.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{}] });
  const tab = targetInfos.find(t => t.type === 'tab' && t.url === url);
  await cdp.send('Extensions.triggerAction' as never, { id: extId, targetId: tab!.targetId } as never);
}

const bytes = async (d: Download) => fs.readFileSync((await d.path())!);

test('grabs a single frame and a zip of frames from the video on the page', async () => {
  test.setTimeout(90_000);
  const { ctx, sw, extId } = await launch();
  try {
    const page = await ctx.newPage();
    await page.goto(TARGET);
    await expect.poll(() => page.evaluate(() => (document.getElementById('v') as HTMLVideoElement).videoWidth)).toBe(640);
    await page.bringToFront();
    await clickToolbarIcon(ctx, extId, TARGET);

    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    await expect(popup.locator('#pgFrames')).toHaveText('Grab video frames');
    const tabId = await sw.evaluate(async url => (await chrome.tabs.query({})).find(t => t.url === url)?.id, TARGET);
    expect(await popup.evaluate(id => chrome.runtime.sendMessage({ type: 'page-frames', tabId: id }), tabId)).toMatchObject({ ok: true });
    await popup.close();

    const panel = page.locator('#gwt-video-frames');
    await expect(panel.getByText(/^640×360 · /)).toBeVisible();

    // One frame, as PNG, at the video's own size and named after the page title.
    const [one] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Save this frame' }).click()]);
    expect(one.suggestedFilename()).toMatch(/^Demo clip \d+-\d\d\.\d{3}\.png$/);
    const png = await bytes(one);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(640);
    expect(png.readUInt32BE(20)).toBe(360);

    // A frame every 0.2 s as JPG, then a zip of them.
    await panel.getByRole('combobox').selectOption('jpg');
    await panel.getByLabel('Every (seconds)').fill('0.2');
    await panel.getByRole('button', { name: 'Start' }).click();
    await expect(panel.getByText(/^([3-9]|\d\d+) frames so far/)).toBeVisible({ timeout: 15_000 });
    const [zip] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Stop and save as zip' }).click()]);
    expect(zip.suggestedFilename()).toBe('Demo clip frames.zip');
    const files = unzipSync(new Uint8Array(await bytes(zip)));
    const names = Object.keys(files);
    expect(names.length).toBeGreaterThanOrEqual(3);
    for (const n of names) {
      expect(n).toMatch(/\.jpg$/);
      expect([...files[n].subarray(0, 2)]).toEqual([0xff, 0xd8]); // JPEG
    }

    // Close removes the panel.
    await panel.getByRole('button', { name: 'Close' }).click();
    await expect(panel).toHaveCount(0);
  } finally {
    await ctx.close();
  }
});

test('says so when the page has no video', async () => {
  const { ctx, sw, extId } = await launch();
  try {
    await ctx.route('http://no-video.test/**', r => r.fulfill({ contentType: 'text/html', body: '<p>No video here</p>' }));
    const page = await ctx.newPage();
    await page.goto('http://no-video.test/');
    await page.bringToFront();
    await clickToolbarIcon(ctx, extId, 'http://no-video.test/');
    const popup = await ctx.newPage();
    await popup.goto(`chrome-extension://${extId}/popup.html`);
    const tabId = await sw.evaluate(async () => (await chrome.tabs.query({})).find(t => t.url === 'http://no-video.test/')?.id);
    await popup.evaluate(id => chrome.runtime.sendMessage({ type: 'page-frames', tabId: id }), tabId);
    const panel = page.locator('#gwt-video-frames');
    await expect(panel.getByText(/No video with a picture/)).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Save this frame' })).toBeDisabled();
  } finally {
    await ctx.close();
  }
});
