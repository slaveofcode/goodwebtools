import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Rotate PDF rebuilds the rotated file as soon as a turn is picked (debounced);
// there is no Rotate button for normal-sized files.
test.describe.configure({ timeout: 90_000 });

const SAMPLE = path.join(__dirname, '../fixtures/sample-page.pdf');

async function open(page: Page) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/pdf-rotate/');
  await waitForHydration(page.locator('input[type=file]'));
}

async function downloadedRotation(page: Page) {
  const btn = page.getByRole('button', { name: 'Download rotated.pdf' });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const dl = page.waitForEvent('download');
  await btn.click();
  const doc = await PDFDocument.load(readFileSync(await (await dl).path()));
  return doc.getPages().map(p => p.getRotation().angle);
}

test('rotates live when a file is dropped and when the turn changes', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').setInputFiles(SAMPLE);

  // No button press: the preview and download appear on their own (default 90°).
  await expect(page.getByRole('button', { name: 'Rotate PDF', exact: true })).toHaveCount(0);
  await expect(page.getByAltText('Page 1', { exact: true })).toBeVisible({ timeout: 30_000 });
  expect(await downloadedRotation(page)).toEqual([90]);

  // Picking another turn re-rotates: the old preview stays up, marked as updating.
  await page.getByRole('button', { name: '180°' }).click();
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('Updating…');
  await expect(page.getByAltText('Page 1', { exact: true })).toBeVisible();
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('', { timeout: 30_000 });
  expect(await downloadedRotation(page)).toEqual([180]);
});
