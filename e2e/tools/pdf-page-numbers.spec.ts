import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Add Page Numbers shows a live preview of the first pages as options change;
// the button still builds the whole numbered file for download.
test.describe.configure({ timeout: 90_000 });

async function pages(n: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < n; i++) doc.addPage([300, 400]);
  return { name: 'five.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/pdf-page-numbers/');
  await waitForHydration(page.locator('input[type=file]'));
}

test('previews the first pages live and builds the full file on request', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').setInputFiles(await pages(5));

  // Live preview of the first 3 of 5 pages, with no button pressed.
  await expect(page.getByText('Live preview — first 3 of 5 pages')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByAltText('Page 3', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByAltText('Page 4', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Download / })).toHaveCount(0);

  // Changing an option refreshes the preview, keeping the old one up meanwhile.
  await page.getByLabel('Position').selectOption('top-right');
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('Updating…');
  await expect(page.getByAltText('Page 1', { exact: true })).toBeVisible();
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('', { timeout: 30_000 });

  // The button builds every page.
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  const btn = page.getByRole('button', { name: 'Download five-numbered.pdf' });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const dl = page.waitForEvent('download');
  await btn.click();
  const doc = await PDFDocument.load(readFileSync(await (await dl).path()));
  expect(doc.getPageCount()).toBe(5);

  // A full build for older options is withdrawn once an option changes.
  await page.getByLabel('Format').selectOption('Page {n} of {total}');
  await expect(btn).toHaveCount(0);
});
