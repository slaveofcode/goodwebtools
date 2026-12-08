import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Archive Extractor's 7-Zip fallback (unkernel beta) with the DEV-only scripted engine
// (window.__E2E_UNKERNEL__). libarchive runs first and fails on these stand-in files.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; delayMs?: number; files?: Record<string, number[]> };

const bytes = (s: string) => [...Buffer.from(s)];

async function open(page: Page, rules: Rule[], on: boolean) {
  await page.addInitScript(([r, enabled]) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    try { localStorage.setItem('gwt-unkernel', enabled ? '1' : '0'); } catch { /* ignore */ }
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, [rules, on] as const);
  await page.goto('/tools/archive-extract/');
  await waitForHydration(page.locator('input[type=file]'));
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__?: string[] }).__E2E_UNKERNEL_CALLS__ ?? []);
const archive = { name: 'secret.7z', mimeType: 'application/x-7z-compressed', buffer: Buffer.from('not really a 7z') };

test('falls back to 7zz for a .7z and lists nested files', async ({ page }) => {
  await open(page, [{ match: '^7zz x -y -oout secret\\.7z -p$', files: { 'out/a.txt': bytes('A'), 'out/sub/b.txt': bytes('BB') } }], true);
  await page.locator('input[type=file]').setInputFiles(archive);
  await expect(page.getByText('sub/b.txt')).toBeVisible();
  await expect(page.getByText('a.txt', { exact: true })).toBeVisible();
});

test('asks for a password on an encrypted archive and extracts after entering one', async ({ page }) => {
  await open(page, [
    { match: '^7zz x -y -oout secret\\.7z -ps3cret$', files: { 'out/a.txt': bytes('A') } },
    { match: '^7zz x ', exitCode: 2, stderr: 'ERROR: Wrong password : a.txt\n' },
  ], true);
  await page.locator('input[type=file]').setInputFiles(archive);
  const pw = page.getByLabel('Archive password');
  await expect(pw).toBeVisible();
  await pw.fill('nope');
  await page.getByRole('button', { name: 'Open archive' }).click();
  await expect(page.getByRole('alert')).toContainText('Wrong password');
  await expect(pw).toBeVisible();
  await pw.fill('s3cret');
  await page.getByRole('button', { name: 'Open archive' }).click();
  await expect(page.getByText('a.txt', { exact: true })).toBeVisible();
  await expect(pw).toHaveCount(0);
});

test('with the Linux engine off there is no 7z retry', async ({ page }) => {
  await open(page, [{ match: '^7zz ', files: { 'out/a.txt': bytes('A') } }], false);
  await page.locator('input[type=file]').setInputFiles(archive);
  await expect(page.getByRole('alert')).toBeVisible();
  expect(await calls(page)).toEqual([]);
  await expect(page.getByLabel('Archive password')).toHaveCount(0);
});

test('a new archive supersedes a running unlock; the old result never shows', async ({ page }) => {
  await open(page, [
    { match: '^7zz x -y -oout secret\\.7z -ps3cret$', delayMs: 1500, files: { 'out/old.txt': bytes('A') } },
    { match: '^7zz x -y -oout secret\\.7z ', exitCode: 2, stderr: 'ERROR: Wrong password : a.txt\n' },
    { match: '^7zz x -y -oout other\\.7z -p$', delayMs: 4000, files: { 'out/new.txt': bytes('B') } },
  ], true);
  await page.locator('input[type=file]').setInputFiles(archive);
  const pw = page.getByLabel('Archive password');
  await pw.fill('s3cret');
  await page.getByRole('button', { name: 'Open archive' }).click();
  await page.locator('input[type=file]').setInputFiles({ ...archive, name: 'other.7z' });
  // Well past the old run's delay, the new run is still going: nothing from the old one shows.
  await page.waitForTimeout(2500);
  await expect(page.getByText('old.txt')).toHaveCount(0);
  await expect(page.getByText('new.txt')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('old.txt')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
