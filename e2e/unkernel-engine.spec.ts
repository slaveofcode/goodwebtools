import { test, expect } from '@playwright/test';
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from 'node:fs';

// The real unkernel engine in the browser, on the Linux Terminal page (the first page
// that sends the isolation headers). The GoodWebTools image lives in R2 and is not
// served by the dev server, so the boot uses the SDK's bundled base system through the
// DEV-only window.__gwtUnkernelSelfTest hook. Needs JSPI (Chromium 137+).
test.describe.configure({ timeout: 120_000 });

type SelfTest = (opts?: { base?: boolean }) => Promise<{ stdout: string; exitCode: number | null; isolated: boolean }>;

test('boots the real kernel and runs a command', async ({ page }) => {
  await page.goto('/tools/linux-terminal/');
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(true);
  // The hook is registered when the island lazily imports the engine module.
  await page.evaluate(() => import('/src/services/unkernel/engine.ts'));
  const r = await page.evaluate(() => (window as unknown as { __gwtUnkernelSelfTest: SelfTest }).__gwtUnkernelSelfTest({ base: true }));
  expect(r).toEqual({ stdout: 'ok\n', exitCode: 0, isolated: true });
});

test('a client-router visit from a normal page ends cross-origin isolated after one reload', async ({ page }) => {
  // Count documents and client-router swaps across the reload in sessionStorage.
  await page.addInitScript(() => {
    if (window !== window.top) return;
    const bump = (k: string) => sessionStorage.setItem(k, String(Number(sessionStorage.getItem(k) ?? 0) + 1));
    bump('e2e-docs');
    document.addEventListener('astro:after-swap', () => bump('e2e-swaps'));
  });
  await page.goto('/');
  expect(await page.evaluate(() => self.crossOriginIsolated)).toBe(false);
  const link = page.locator('a[href="/tools/linux-terminal/"]').first();
  await link.scrollIntoViewIfNeeded();
  await link.click();
  await expect(page).toHaveURL(/\/tools\/linux-terminal\/$/);
  // The island reloads the page to gain isolation, so an evaluate can land in the
  // swapped document just as it is torn down; treat that as "not isolated yet".
  // Only the reloaded document is isolated, so true means the reload happened.
  await expect.poll(() => page.evaluate(() => self.crossOriginIsolated).catch(() => false), { timeout: 30_000 }).toBe(true);
  await page.waitForLoadState('load');
  await expect(page.getByRole('button', { name: 'Start Linux', exact: true })).toBeVisible();
  const seen = await page.evaluate(() => ({
    docs: sessionStorage.getItem('e2e-docs'),
    swaps: sessionStorage.getItem('e2e-swaps'),
    reloaded: sessionStorage.getItem('gwt-iso-reload'),
  }));
  // Home page, then exactly one reload of the tool page after the client-router swap.
  expect(seen).toEqual({ docs: '2', swaps: '1', reloaded: '/tools/linux-terminal/' });
});

// The terminal UI on the real kernel with the GoodWebTools image, when it has been built
// locally (scripts/unkernel/out/gwt-1.erofs, git-ignored). Served with Range support
// the way R2 serves it in production.
const IMAGE = 'scripts/unkernel/out/gwt-1.erofs';
test('the terminal runs a real shell on the local image', async ({ page }) => {
  test.skip(!existsSync(IMAGE), 'local image not built');
  const size = statSync(IMAGE).size;
  await page.route('**/models/unkernel/gwt-1.erofs', async (route) => {
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers()['range'] ?? '');
    if (!range) return route.fulfill({ status: 200, body: readFileSync(IMAGE), headers: { 'accept-ranges': 'bytes' } });
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1);
    const fd = openSync(IMAGE, 'r');
    const body = Buffer.alloc(end - start + 1);
    readSync(fd, body, 0, body.length, start);
    closeSync(fd);
    await route.fulfill({
      status: 206,
      body,
      headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${size}`, 'content-type': 'application/octet-stream' },
    });
  });
  await page.goto('/tools/linux-terminal/');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent === 'Start Linux');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
  const rows = page.locator('.xterm-rows');
  await expect(rows).toContainText('/mnt/io', { timeout: 90_000 });
  await page.keyboard.type('echo hi-$((40+2)); pwd; python3 -c "print(6*7)"');
  await page.keyboard.press('Enter');
  await expect(rows).toContainText('hi-42', { timeout: 30_000 });
  await expect(rows.locator('div').filter({ hasText: /^\s*\/mnt\/io\s*$/ })).toHaveCount(1);
  await expect(rows.locator('div').filter({ hasText: /^\s*42\s*$/ })).toHaveCount(1, { timeout: 30_000 });

  // Upload lands in /mnt/io inside the guest; a file the shell writes there downloads.
  await page.getByTestId('terminal-upload').setInputFiles({ name: 'in.txt', mimeType: 'text/plain', buffer: Buffer.from('shout\n') });
  await page.locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('tr a-z A-Z < in.txt > out.txt && echo done-$?');
  await page.keyboard.press('Enter');
  await expect(rows).toContainText('done-0', { timeout: 30_000 });
  await page.evaluate(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.getByRole('button', { name: 'Download a file from /mnt/io' }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download out.txt' }).click();
  expect(readFileSync(await (await dl).path()).toString()).toBe('SHOUT\n');
});
