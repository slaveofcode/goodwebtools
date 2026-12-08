import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Camera RAW to JPG/PNG UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real dcraw_emu on the real kernel is covered by scripts/unkernel/check-image.mjs.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/raw-to-image/') {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  // unkernel-info is server-rendered: it shows before React can see a file pick.
  await waitForHydration(page.locator('input[type=file]'));
}

// A 2x1 binary P6 PPM, as dcraw_emu writes it.
const ppm = [...Buffer.concat([Buffer.from('P6\n2 1\n255\n'), Buffer.from([255, 0, 0, 0, 0, 255])])];
const raw = (name: string) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('RAWDATA') });

test('develops a .dng to JPG and downloads it', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu -w shot\\.dng$', files: { 'shot.dng.ppm': ppm } }]);
  await page.locator('input[type=file]').setInputFiles(raw('shot.dng'));
  await expect(page.getByTestId('raw-files')).toContainText('shot.dng');
  await page.getByRole('button', { name: 'Convert photo', exact: true }).click();
  await expect(page.getByTestId('raw-status')).toHaveText('Converted 1 photo.');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download shot.jpg' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('shot.jpg');
  const head = readFileSync(await file.path()).subarray(0, 3);
  expect([...head]).toEqual([0xff, 0xd8, 0xff]);
});

test('PNG output with auto white balance and half size reaches dcraw_emu', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu -a -h a\\.arw$', files: { 'a.arw.ppm': ppm } }]);
  await page.locator('input[type=file]').setInputFiles(raw('a.arw'));
  await page.getByLabel('Output format').selectOption('png');
  await page.getByLabel('White balance').selectOption('auto');
  await page.getByLabel(/Half size/).check();
  await page.getByRole('button', { name: 'Convert photo', exact: true }).click();
  await expect(page.getByTestId('raw-status')).toHaveText('Converted 1 photo.');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a.png' }).click();
  const file = await dl;
  expect([...readFileSync(await file.path()).subarray(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
});

test('several photos download as one ZIP', async ({ page }) => {
  await open(page, [
    { match: '^dcraw_emu -w a\\.dng$', files: { 'a.dng.ppm': ppm } },
    { match: '^dcraw_emu -w b\\.nef$', files: { 'b.nef.ppm': ppm } },
  ]);
  await page.locator('input[type=file]').setInputFiles([raw('a.dng'), raw('b.nef')]);
  await page.getByRole('button', { name: 'Convert 2 photos', exact: true }).click();
  await expect(page.getByTestId('raw-status')).toHaveText('Converted 2 photos.');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all as ZIP' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('raw-to-image.zip');
  const zip = readFileSync(await file.path());
  expect(zip.toString('latin1')).toContain('a.jpg');
  expect(zip.toString('latin1')).toContain('b.jpg');
});

test('shows the stderr tail when LibRaw fails', async ({ page }) => {
  await open(page, [{ match: '^dcraw_emu ', exitCode: 1, stderr: 'dcraw_emu: Unsupported file format or not RAW file\nbad.dng: Cannot decode file\n' }]);
  await page.locator('input[type=file]').setInputFiles(raw('bad.dng'));
  await page.getByRole('button', { name: 'Convert photo', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not convert bad.dng.');
  await expect(page.getByTestId('raw-stderr')).toContainText('Cannot decode file');
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('skips a file that is not a RAW photo, in Indonesian', async ({ page }) => {
  await open(page, [], '/id/tools/raw-to-image/');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'bukan file Camera RAW' })).toBeVisible();
});
