import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Zip's .7z option (unkernel beta) with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]>; delayMs?: number };

async function open(page: Page, rules: Rule[], on: boolean) {
  await page.addInitScript(([r, enabled]) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    try { localStorage.setItem('gwt-unkernel', enabled ? '1' : '0'); } catch { /* ignore */ }
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, [rules, on] as const);
  await page.goto('/tools/zip/');
  await waitForHydration(page.locator('input[type=file]'));
}

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__?: string[] }).__E2E_UNKERNEL_CALLS__ ?? []);
const note = { name: 'a.md', mimeType: 'text/markdown', buffer: Buffer.from('# hi') };
const sevenZ = [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c];

test('creates a .7z through 7zz and downloads it', async ({ page }) => {
  await open(page, [{ match: '^7zz a -t7z -mx=9 archive\\.7z a\\.md$', files: { 'archive.7z': sevenZ } }], true);
  await page.locator('input[type=file]').setInputFiles(note);
  await page.getByLabel('Format').selectOption('7z');
  await page.getByLabel('Compression').selectOption('9');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Create 7z (1 file)' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('archive.7z');
  expect([...readFileSync(await file.path()).subarray(0, 6)]).toEqual(sevenZ);
});

test('a password adds -p and -mhe=on', async ({ page }) => {
  await open(page, [{ match: '^7zz a -t7z -mx=5 -ppw1 -mhe=on archive\\.7z a\\.md$', files: { 'archive.7z': sevenZ } }], true);
  await page.locator('input[type=file]').setInputFiles(note);
  await page.getByLabel('Format').selectOption('7z');
  await page.getByLabel('Password (optional)').fill('pw1');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Create 7z (1 file)' }).click();
  await dl;
  expect(await calls(page)).toEqual(['7zz a -t7z -mx=5 -ppw1 -mhe=on archive.7z a.md']);
});

test('the .7z option is hidden when the Linux engine is off', async ({ page }) => {
  await open(page, [], false);
  await page.locator('input[type=file]').setInputFiles(note);
  await expect(page.getByRole('button', { name: 'Create ZIP (1 file)' })).toBeVisible();
  await expect(page.getByLabel('Format')).toHaveCount(0);
  await expect(page.getByText('.7z (beta)')).toHaveCount(0);
});

test('Cancel stops a .7z being created; no download', async ({ page }) => {
  await open(page, [{ match: '^7zz a ', files: { 'archive.7z': sevenZ }, delayMs: 60_000 }], true);
  await page.locator('input[type=file]').setInputFiles(note);
  await page.getByLabel('Format').selectOption('7z');
  let downloaded = false;
  page.on('download', () => { downloaded = true; });
  await page.getByRole('button', { name: 'Create 7z (1 file)' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Create 7z (1 file)' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  expect(downloaded).toBe(false);
});
