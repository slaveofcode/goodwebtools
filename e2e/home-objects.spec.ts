import { test, expect, devices } from '@playwright/test';
import { waitForHydration } from './hydration';

// Object and task pages: "what do you want to do with your PDF?"
test.describe('object pages', () => {
  test('object page lists plain-word actions', async ({ page }) => {
    await page.goto('/pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What do you want to do with your PDF?');
    await expect(page.getByRole('heading', { name: 'Pages', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Split/ })).toHaveAttribute('href', '/tools/pdf-split/');
  });

  test('object page without a drop shows no banner', async ({ page }) => {
    await page.goto('/pdf/');
    await waitForHydration(page.getByRole('searchbox'));
    await expect(page.getByTestId('drop-banner')).toHaveCount(0);
    await expect(page.locator('[data-testid="object-action"][aria-disabled="true"]')).toHaveCount(0);
  });

  test('filter narrows actions', async ({ page }) => {
    await page.goto('/pdf/');
    const filter = page.getByRole('searchbox');
    await expect(filter).toBeEnabled();
    await filter.fill('sign');
    await expect(page.locator('[data-tool="pdf-sign"]')).toBeVisible();
    await expect(page.locator('[data-tool="pdf-split"]')).toBeHidden();
  });

  test('Indonesian page', async ({ page }) => {
    await page.goto('/id/pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mau diapakan PDF Anda?');
    await expect(page.locator('[data-tool="pdf-split"]')).toHaveAttribute('href', '/id/tools/pdf-split/');
  });

  test('task page', async ({ page }) => {
    await page.goto('/calculate/');
    await expect(page.locator('[data-tool="bmi-calculator"]')).toHaveAttribute('href', '/tools/bmi-calculator/');
  });

  test('category page links to its object', async ({ page }) => {
    await page.goto('/category/pdf/');
    await expect(page.locator('main a[href="/pdf/"]').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText('::');
  });
});

// The full catalog that used to be the homepage.
test.describe('all tools page', () => {
  test('/tools lists every tool', async ({ page, request }) => {
    const index = (await (await request.get('/tools-index.json')).json()) as { id: string }[];
    await page.goto('/tools/');
    const grid = page.getByTestId('all-tools');
    await expect(grid).toBeVisible();
    const hrefs = new Set(await grid.locator('a[href^="/tools/"]').evaluateAll(els => els.map(e => e.getAttribute('href'))));
    const missing = index.filter(t => !hrefs.has(`/tools/${t.id}/`)).map(t => t.id);
    expect(missing).toEqual([]);
  });

  test('/id/tools works', async ({ page }) => {
    await page.goto('/id/tools/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semua tool');
    await expect(page.getByTestId('all-tools').locator('a[href="/id/tools/pdf-split/"]')).toHaveCount(1);
  });

  test('header links to All tools', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pdf/');
    await expect(page.locator('header').first().getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/tools/');
  });
});

// The homepage: "what do you have?"
const tinyPdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 72 72]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');

test.describe('homepage', () => {
  test('homepage shows objects, tasks and All tools', async ({ page, request }) => {
    const index = (await (await request.get('/tools-index.json')).json()) as unknown[];
    await page.goto('/');
    const tiles = page.getByTestId('object-tile');
    await expect(tiles).toHaveCount(10);
    await expect(tiles.first()).toHaveAttribute('href', '/pdf/');
    await expect(page.getByTestId('task-tile')).toHaveCount(8);
    await expect(page.getByRole('link', { name: /^See all \d+ tools/ })).toHaveAttribute('href', '/tools/');
    expect(index.length).toBeGreaterThan(200);
  });

  test('the tool count matches what the All tools page shows', async ({ page }) => {
    await page.goto('/tools/');
    const visible = await page.getByTestId('all-tools').locator('a[href^="/tools/"]:not([data-desktop-only])').evaluateAll(
      els => new Set(els.map(e => e.getAttribute('href'))).size);
    await page.goto('/');
    await expect(page.getByRole('link', { name: `See all ${visible} tools` })).toBeVisible();
  });

  test('the unknown-file message has a live region waiting before any drop', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('drop-unknown')).toHaveCount(1);
    await expect(page.getByTestId('drop-unknown')).toHaveAttribute('role', 'status');
    await expect(page.getByTestId('drop-unknown')).toHaveText('');
  });

  test('the page still opens when the browser refuses to store the file', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { get() { throw new Error('blocked'); } });
    });
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: tinyPdf });
    await page.waitForURL(/\/pdf\/$/);
  });

  test('dropping a PDF opens the PDF page and the tool gets the file', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: tinyPdf });
    await page.waitForURL(/\/pdf\/$/);
    await expect(page.getByTestId('drop-banner')).toContainText('report.pdf');
    await page.locator('[data-tool="pdf-compress"]').click();
    await page.waitForURL(/\/tools\/pdf-compress\/$/);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
    await expect.poll(() => page.locator('input[type=file]').first().evaluate(i => (i as HTMLInputElement).files?.[0]?.name ?? ''), { timeout: 20000 }).toBe('report.pdf');
  });

  test('"Make a PDF from" actions are dimmed after a drop', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: tinyPdf });
    await page.waitForURL(/\/pdf\/$/);
    const other = page.locator('section', { has: page.getByRole('heading', { name: 'These start from a different file' }) });
    await expect(other.locator('[data-tool="images-to-pdf"]')).toBeVisible();
    // Dimmed by colour, not transparency, so the text keeps its contrast.
    expect(await other.locator('[data-tool="images-to-pdf"]').evaluate(e => getComputedStyle(e).opacity)).toBe('1');
  });

  test('a file chosen as soon as the page loads is not lost on a slow phone', async ({ page }) => {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.goto('/', { waitUntil: 'load' });
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'thing.xyz', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.getByTestId('drop-unknown')).toContainText('thing.xyz', { timeout: 10_000 });
  });

  test('unknown file stays on the homepage', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'thing.xyz', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
    await expect(page.getByTestId('drop-unknown')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/');
  });

  test('a dropped text file lands in a tool that only has a text box', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('one two three') });
    await page.waitForURL(/\/text\/$/);
    await page.locator('[data-tool="word-counter"]').click();
    await page.waitForURL(/\/tools\/word-counter\/$/);
    await expect(page.locator('textarea').first()).toHaveValue('one two three', { timeout: 20000 });
  });

  test('a tool tapped before the object page is ready still gets the file', async ({ page }) => {
    await page.route(/ObjectActions/, r => r.abort()); // the page's own script never arrives
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('one two three') });
    await page.waitForURL(/\/text\/$/);
    await page.locator('[data-tool="word-counter"]').click();
    await page.waitForURL(/\/tools\/word-counter\/$/);
    await expect(page.locator('textarea').first()).toHaveValue('one two three', { timeout: 20000 });
    // Used once: the next visit starts empty.
    await page.goto('/text/');
    await page.locator('[data-tool="word-counter"]').click();
    await page.waitForURL(/\/tools\/word-counter\/$/);
    await waitForHydration(page.locator('textarea').first());
    await expect(page.locator('textarea').first()).toHaveValue('');
  });

  test('going back after using the file shows no stale banner', async ({ page }) => {
    await page.goto('/');
    await waitForHydration(page.getByTestId('file-drop-input'));
    await page.getByTestId('file-drop-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: tinyPdf });
    await page.waitForURL(/\/pdf\/$/);
    await expect(page.getByTestId('drop-banner')).toBeVisible();
    await page.locator('[data-tool="pdf-compress"]').click();
    await page.waitForURL(/\/tools\/pdf-compress\/$/);
    await expect.poll(() => page.locator('input[type=file]').first().evaluate(i => (i as HTMLInputElement).files?.length ?? 0), { timeout: 20000 }).toBe(1);
    await page.goBack();
    await page.waitForURL(/\/pdf\/$/);
    await expect(page.getByTestId('drop-banner')).toHaveCount(0);
    await expect(page.locator('[data-tool="pdf-split"]')).toHaveAttribute('href', '/tools/pdf-split/');
  });

  test('Indonesian homepage', async ({ page }) => {
    await page.goto('/id/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mau mengerjakan apa?');
    await expect(page.getByTestId('object-tile').first()).toHaveAttribute('href', '/id/pdf/');
  });
});

test.describe('homepage on a phone', () => {
  // Pixel 7 without defaultBrowserType, which can't change inside a describe.
  const { defaultBrowserType: _ignored, ...pixel7 } = devices['Pixel 7'];
  test.use(pixel7);

  test('two taps on a phone', async ({ page }) => {
    await page.goto('/');
    const tiles = page.getByTestId('object-tile');
    const ys = await Promise.all([0, 1, 2, 3].map(async i => (await tiles.nth(i).boundingBox())!.y));
    expect(ys[0]).toBe(ys[1]);
    expect(ys[0]).toBe(ys[2]);
    expect(ys[3]).toBeGreaterThan(ys[0]);
    await tiles.first().tap();
    await page.waitForURL(/\/pdf\/$/);
    await page.locator('[data-tool="pdf-compress"]').tap();
    await page.waitForURL(/\/tools\/pdf-compress\/$/);
  });
});
