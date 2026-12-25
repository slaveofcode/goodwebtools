import { test, expect, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Compare PDFs: word-level text diff per page, visual pixel diff, text report.
test.describe.configure({ timeout: 90_000 });

async function makePdf(path: string, pages: { text: string; box?: boolean }[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const p of pages) {
    const page = doc.addPage([400, 500]);
    page.drawText(p.text, { x: 40, y: 440, size: 14, font });
    if (p.box) page.drawRectangle({ x: 100, y: 100, width: 150, height: 150, color: rgb(0, 0, 0) });
  }
  writeFileSync(path, await doc.save());
  return path;
}

async function open(page: Page, a: string, b: string, url = '/tools/pdf-compare/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  const inputs = page.locator('input[type=file]');
  await waitForHydration(inputs.first());
  await inputs.nth(0).setInputFiles(a);
  await expect(page.getByText('1 page(s)').or(page.getByText(/\d+ (page\(s\)|halaman)/)).first()).toBeVisible({ timeout: 30_000 });
  await inputs.nth(1).setInputFiles(b);
  await expect(page.getByTestId('compare-summary')).toBeVisible({ timeout: 30_000 });
}

test('shows word-level changes, extra pages and downloads a report', async ({ page }, info) => {
  const a = await makePdf(info.outputPath('v1.pdf'), [{ text: 'The price is 100 dollars' }, { text: 'Same text here' }]);
  const b = await makePdf(info.outputPath('v2.pdf'), [{ text: 'The price is 120 dollars' }, { text: 'Same text here' }, { text: 'Appendix added' }]);
  await open(page, a, b);
  await expect(page.getByTestId('compare-summary')).toContainText('2 of 3 page(s) differ: 1, 3');
  await expect(page.getByTestId('compare-summary')).toContainText('The first PDF has 2 page(s), the second 3.');
  const p1 = page.locator('[data-page="1"]');
  await expect(p1.locator('del')).toHaveText('100');
  await expect(p1.locator('ins')).toHaveText('120');
  await expect(page.locator('[data-page="3"]')).toContainText('Only in second');
  await expect(page.locator('[data-page="2"]')).toHaveCount(0);
  await page.getByLabel('Show unchanged pages').check();
  await expect(page.locator('[data-page="2"]')).toContainText('Same');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download report (.txt)' }).click()]);
  expect(dl.suggestedFilename()).toBe('v1-vs-v2.txt');
  const txt = readFileSync(await dl.path(), 'utf8');
  expect(txt).toContain('- 100');
  expect(txt).toContain('+ 120');
  expect(txt).toContain('Page 3: only in the second PDF');
});

test('visual mode paints the changed area and offers slider and onion skin', async ({ page }, info) => {
  const a = await makePdf(info.outputPath('v1.pdf'), [{ text: 'Logo page' }]);
  const b = await makePdf(info.outputPath('v2.pdf'), [{ text: 'Logo page', box: true }]);
  await open(page, a, b);
  await expect(page.getByTestId('compare-summary')).toContainText('No text differences.');
  await page.getByRole('button', { name: 'Visual differences' }).click();
  // 150×150 of 400×500 pt = 11.25% of the page
  await expect(page.getByTestId('pixel-diff')).toContainText(/1[01]\.\d\d% of the page differs/, { timeout: 30_000 });
  const red = await page.getByTestId('diff-image').evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const [r, g, b] = ctx.getImageData(Math.round(c.width * 175 / 400), Math.round(c.height * (500 - 175) / 500), 1, 1).data;
    return [r, g, b];
  });
  expect(red).toEqual([230, 0, 0]);
  await page.getByRole('button', { name: 'Slider' }).click();
  await expect(page.getByLabel('Slider position')).toBeVisible();
  await page.getByRole('button', { name: 'Onion skin' }).click();
  await expect(page.getByLabel('Second PDF opacity')).toBeVisible();
});

test('Indonesian page reads in Bahasa', async ({ page }, info) => {
  const a = await makePdf(info.outputPath('v1.pdf'), [{ text: 'Harga 100' }]);
  const b = await makePdf(info.outputPath('v2.pdf'), [{ text: 'Harga 200' }]);
  await open(page, a, b, '/id/tools/pdf-compare/');
  await expect(page.getByTestId('compare-summary')).toContainText('1 dari 1 halaman berbeda: 1');
  await expect(page.getByRole('button', { name: 'Perbedaan visual' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Bandingkan PDF');
});
