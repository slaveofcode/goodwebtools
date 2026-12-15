import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Organize PDF rebuilds the output after every reorder, delete or option change
// (debounced); there is no Apply button for normal-sized files.
test.describe.configure({ timeout: 90_000 });

// Three pages told apart by their widths: 200, 300, 400 pt.
async function threePages() {
  const doc = await PDFDocument.create();
  for (const w of [200, 300, 400]) doc.addPage([w, 500]);
  return { name: 'three.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

async function open(page: Page) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/pdf-organize/');
  await waitForHydration(page.locator('input[type=file]'));
}

async function settled(page: Page) {
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('', { timeout: 30_000 });
}

async function downloadedWidths(page: Page) {
  const btn = page.getByRole('button', { name: 'Download organized.pdf' });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const dl = page.waitForEvent('download');
  await btn.click();
  const doc = await PDFDocument.load(readFileSync(await (await dl).path()));
  return doc.getPages().map(p => Math.round(p.getWidth()));
}

test('the output follows deletes, drags and page-number options without a button', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').setInputFiles(await threePages());
  await expect(page.getByAltText('page 3', { exact: true })).toBeVisible({ timeout: 30_000 });

  await expect(page.getByRole('button', { name: 'Apply & download' })).toHaveCount(0);
  await expect(page.getByAltText('Page 3', { exact: true })).toBeVisible({ timeout: 30_000 });
  expect(await downloadedWidths(page)).toEqual([200, 300, 400]);

  // Delete the first page: the preview updates in place.
  await page.getByTitle('Remove').first().click();
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('Updating…');
  await settled(page);
  await expect(page.getByAltText('Page 3', { exact: true })).toHaveCount(0);
  expect(await downloadedWidths(page)).toEqual([300, 400]);

  // Drag the last thumbnail onto the first.
  await page.getByAltText('page 3', { exact: true }).dragTo(page.getByAltText('page 2', { exact: true }));
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('Updating…');
  await settled(page);
  expect(await downloadedWidths(page)).toEqual([400, 300]);

  // Turning page numbers on rebuilds too.
  await page.getByLabel('Add page numbers').check();
  await expect(page.getByTestId('pdf-preview-status')).toHaveText('Updating…');
  await settled(page);
  expect(await downloadedWidths(page)).toEqual([400, 300]);
});

test('removing every page warns, clears the result, and Restore all pages brings them back', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').setInputFiles(await threePages());
  await expect(page.getByAltText('page 3', { exact: true })).toBeVisible({ timeout: 30_000 });
  for (let i = 0; i < 3; i++) await page.getByTitle('Remove').first().click();

  await expect(page.getByRole('alert')).toHaveText('All pages removed. Restore them to start again.');
  await expect(page.getByRole('button', { name: 'Download organized.pdf' })).toHaveCount(0);
  await expect(page.getByTitle('Remove')).toHaveCount(0);

  await page.getByRole('button', { name: 'Restore all pages' }).click();
  await expect(page.getByTitle('Remove')).toHaveCount(3);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await settled(page);
  expect(await downloadedWidths(page)).toEqual([200, 300, 400]);
});
