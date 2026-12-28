import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Live HTML/CSS/JS preview in a sandboxed frame with a console.
async function open(page: Page, path = '/tools/html-viewer/', run = 'Run') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: run, exact: true }));
}

test.describe('with the plain editor of a phone', () => {
  test.use({ viewport: { width: 375, height: 800 } });

  test('preview, console, error line and sandbox', async ({ page }) => {
    await open(page);
    const frame = page.frameLocator('iframe[title="Preview"]');
    const log = page.getByTestId('console');
    await frame.getByRole('button', { name: 'Click me' }).click();
    await expect(frame.locator('#n')).toHaveText('1');
    await expect(log).toContainText('n = 1');
    await page.getByRole('button', { name: 'CSS', exact: true }).click();
    await page.getByLabel('CSS', { exact: true }).fill('h1 { color: rgb(1, 2, 3) }');
    await expect(frame.locator('h1')).toHaveCSS('color', 'rgb(1, 2, 3)');
    await page.getByRole('button', { name: 'JavaScript', exact: true }).click();
    await page.getByLabel('JavaScript', { exact: true }).fill('try { parent.document.title } catch { console.warn("blocked") }\ntry { localStorage.x } catch { console.warn("no storage") }\n\nnope();');
    await expect(log.locator('[data-level=warn]')).toHaveText(['blocked', 'no storage']);
    await expect(log.locator('[data-level=error]')).toContainText('nope is not defined');
    await expect(log.locator('[data-level=error]')).toContainText('JavaScript:4');
    await expect(page.locator('iframe[title="Preview"]')).toHaveAttribute('sandbox', 'allow-scripts');
    // The code is still there after a reload.
    await page.reload();
    await expect(log).toContainText('nope is not defined');
  });

  test('loads a file, runs on demand and saves one page', async ({ page }) => {
    await open(page);
    await page.locator('input[type=file]').setInputFiles({ name: 'a.html', mimeType: 'text/html', buffer: Buffer.from('<html><head><style>p{color:red}</style></head><body><p>From file</p><script>console.log("hi")</script></body></html>') });
    const frame = page.frameLocator('iframe[title="Preview"]');
    await expect(frame.locator('p')).toHaveText('From file');
    await expect(page.getByTestId('console')).toContainText('hi');
    await page.getByLabel('Run while I type').uncheck();
    await page.getByLabel('HTML', { exact: true }).fill('<p>Later</p>');
    await page.waitForTimeout(800);
    await expect(frame.locator('p')).toHaveText('From file');
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(frame.locator('p')).toHaveText('Later');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
    const text = readFileSync((await dl.path())!, 'utf8');
    expect(text).toContain('p{color:red}');
    expect(text).not.toContain('postMessage');
  });

  test('code that froze the page does not start again by itself', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gwt:html-viewer-running', '1'));
    await open(page);
    await expect(page.getByRole('alert')).toContainText('did not finish');
    await expect(page.locator('iframe[title="Preview"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Run', exact: true }).click();
    await expect(page.frameLocator('iframe[title="Preview"]').locator('h1')).toHaveText('Hello!');
  });
});

test('the Indonesian page reads in Bahasa and shows the full editor on a computer', async ({ page }) => {
  await open(page, '/id/tools/html-viewer/', 'Jalankan');
  await expect(page.frameLocator('iframe[title="Pratinjau"]').locator('h1')).toHaveText('Halo!');
  await expect(page.locator('.monaco-editor').first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Pesan dari console.log')).toBeVisible();
});
