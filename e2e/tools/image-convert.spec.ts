import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Image Converter with RAW support (hybrid), DEV-only scripted engine (window.__E2E_UNKERNEL__).
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]>; delayMs?: number };

async function open(page: Page, rules: Rule[], on: boolean, path = '/tools/image-convert/') {
  await page.addInitScript(([r, enabled]) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    try { localStorage.setItem('gwt-unkernel', enabled ? '1' : '0'); } catch { /* ignore */ }
  }, [rules, on] as const);
  await page.goto(path);
  // The dropzone is server-rendered; a file set before hydration is never seen.
  await waitForHydration(page.locator('input[type=file]'));
}

const ppm = [...Buffer.concat([Buffer.from('P6\n2 1\n255\n'), Buffer.from([255, 0, 0, 0, 0, 255])])];
const dng = { name: 'shot.dng', mimeType: 'application/octet-stream', buffer: Buffer.from('RAWDATA') };

test('with the Linux engine on, a .dng converts to JPEG', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu -w shot\\.dng$', files: { 'shot.dng.ppm': ppm } }], true);
  await expect(page.getByTestId('unkernel-toggle')).toBeVisible({ timeout: 60_000 }); // cold dev server
  await page.locator('input[type=file]').setInputFiles(dng);
  await page.getByRole('button', { name: 'JPEG', exact: true }).click();
  await page.getByRole('button', { name: 'Convert to JPEG', exact: true }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /download/i }).first().click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('shot.jpg');
  expect([...readFileSync(await file.path()).subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});

test('with the engine off, a .dng gets the RAW message linking to the RAW tool', async ({ page }) => {
  await open(page, [], false);
  await page.locator('input[type=file]').setInputFiles(dng);
  await page.getByRole('button', { name: 'Convert to PNG', exact: true }).click();
  const alert = page.getByRole('alert').filter({ hasText: 'Camera RAW files' });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole('link', { name: 'Camera RAW to JPG/PNG tool' })).toHaveAttribute('href', '/tools/raw-to-image/');
});

test('Indonesian RAW message links to the Indonesian tool page', async ({ page }) => {
  await open(page, [], false, '/id/tools/image-convert/');
  await page.locator('input[type=file]').setInputFiles(dng);
  await page.getByRole('button', { name: /^Konversi ke/ }).click();
  await expect(page.getByRole('link', { name: 'tool Camera RAW ke JPG/PNG' })).toHaveAttribute('href', '/id/tools/raw-to-image/');
});

test('a failing LibRaw run shows its stderr tail', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu ', exitCode: 1, stderr: 'shot.dng: Cannot decode file\n' }], true);
  await page.locator('input[type=file]').setInputFiles(dng);
  await page.getByRole('button', { name: 'Convert to PNG', exact: true }).click();
  await expect(page.getByTestId('imgconv-stderr')).toContainText('Cannot decode file');
});

test('an image dropped while a RAW develops never gets the RAW result', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu -w shot\\.dng$', files: { 'shot.dng.ppm': ppm }, delayMs: 1_500 }], true);
  await page.locator('input[type=file]').setInputFiles(dng);
  await page.getByRole('button', { name: 'Convert to PNG', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c80000000049454e44ae426082', 'hex');
  await page.locator('input[type=file]').setInputFiles({ name: 'other.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  await expect(page.getByText('other.png')).toBeVisible();
  // Long enough for the old run to have finished had it not been superseded.
  await page.waitForTimeout(2_500);
  await expect(page.getByRole('button', { name: /download/i })).toHaveCount(0);
  await expect(page.getByTestId('imgconv-status')).toHaveCount(0);
});
