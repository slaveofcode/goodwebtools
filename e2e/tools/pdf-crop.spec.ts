import { test, expect, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Crop PDF Pages: margins (drag box or mm inputs) become the CropBox; auto-crop
// trims white margins; "really cut" also sets the MediaBox.
test.describe.configure({ timeout: 90_000 });

/** Three 400×600 pt pages, each with a black block at x 100–300, y 200–400 and some text. */
async function fixture(path: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) {
    const p = doc.addPage([400, 600]);
    p.drawRectangle({ x: 100, y: 200, width: 200, height: 200, color: rgb(0, 0, 0) });
    p.drawText(`Page ${i}`, { x: 150, y: 420, size: 20, font });
  }
  writeFileSync(path, await doc.save());
  return path;
}

async function open(page: Page, file: string, url = '/tools/pdf-crop/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  await waitForHydration(page.locator('input[type=file]'));
  await page.locator('input[type=file]').setInputFiles(file);
  await expect(page.getByTestId('thumbs').locator('button')).toHaveCount(3, { timeout: 30_000 });
  await expect(page.getByTestId('crop-box')).toBeVisible();
}

async function download(page: Page) {
  const btn = page.getByRole('button', { name: /Download .*-cropped\.pdf/ });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  return PDFDocument.load(readFileSync(await dl.path()));
}

test('margins typed in mm crop every page', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('three.pdf')));
  await page.getByLabel('Top (mm)').fill('25.4'); // 72 pt
  await page.getByLabel('Left (mm)').fill('12.7'); // 36 pt
  await page.getByRole('button', { name: 'All pages' }).click();
  await page.getByRole('button', { name: 'Apply crop' }).click();
  await expect(page.getByTestId('crop-note')).toContainText('3 page');
  await page.getByRole('button', { name: 'Crop PDF' }).click();
  await expect(page.getByAltText('Page 1', { exact: true }).last()).toBeVisible({ timeout: 30_000 });
  const doc = await download(page);
  for (const p of doc.getPages()) {
    const b = p.getCropBox();
    expect(b.x).toBeCloseTo(36, 0);
    expect(b.y).toBeCloseTo(0, 0);
    expect(b.width).toBeCloseTo(364, 0);
    expect(b.height).toBeCloseTo(528, 0);
    expect(p.getMediaBox().width).toBe(400); // only hidden, not cut
  }
});

test('auto-crop trims the white margins of odd pages and really cuts them', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('three.pdf')));
  await page.getByRole('button', { name: 'Odd pages' }).click();
  await page.getByRole('button', { name: 'Auto-crop white margins' }).click();
  await expect(page.getByTestId('crop-note')).toContainText('2 page', { timeout: 30_000 });
  await page.getByLabel('Really cut the pages').check();
  await page.getByRole('button', { name: 'Crop PDF' }).click();
  const doc = await download(page);
  const [p1, p2, p3] = doc.getPages();
  for (const p of [p1, p3]) {
    const b = p.getMediaBox();
    // black block 100–300 × 200–400 plus the text above it, with ~6 pt of air
    expect(b.x).toBeGreaterThan(85); expect(b.x).toBeLessThan(100);
    expect(b.y).toBeGreaterThan(185); expect(b.y).toBeLessThan(200);
    expect(b.x + b.width).toBeGreaterThan(300); expect(b.x + b.width).toBeLessThan(315);
    expect(b.y + b.height).toBeGreaterThan(420); expect(b.y + b.height).toBeLessThan(460);
  }
  expect(p2.getCropBox()).toEqual({ x: 0, y: 0, width: 400, height: 600 });
});

test('dragging a handle moves the margin', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('three.pdf')));
  const handle = page.locator('[data-handle="w"]');
  await handle.scrollIntoViewIfNeeded();
  const box = (await handle.boundingBox())!;
  const stage = (await page.getByTestId('crop-stage').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + stage.width / 4, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  // a quarter of a 400 pt page ≈ 100 pt ≈ 35 mm
  const left = Number(await page.getByLabel('Left (mm)').inputValue());
  expect(left).toBeGreaterThan(30);
  expect(left).toBeLessThan(40);
});

test('Indonesian page reads in Bahasa', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('three.pdf')), '/id/tools/pdf-crop/');
  await expect(page.getByRole('button', { name: 'Terapkan potongan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Halaman ganjil' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Potong Halaman PDF');
});
