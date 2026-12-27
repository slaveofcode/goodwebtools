import { test, expect } from '@playwright/test';
import { makeEpub } from '../epub';
import { pdfTextAt } from '../pdf-text';
import { fitsPhone, openTool, saved } from '../images';

const drop = (bytes: Uint8Array, name = 'buku.epub') => ({ name, mimeType: 'application/epub+zip', buffer: Buffer.from(bytes) });

test('a book becomes a PDF with text you can select', async ({ page }) => {
  await openTool(page, '/tools/epub-to-pdf/');
  await page.locator('#file-input').setInputFiles(drop(makeEpub()));
  await expect(page.getByTestId('epub-title')).toHaveText('Buku & Uji by Penulis Satu');
  await page.getByLabel('Page size').selectOption('a4');
  await page.getByRole('button', { name: 'Make the PDF' }).click();
  await expect(page.getByTestId('epub-done')).toContainText(/Done: \d+ pages/, { timeout: 60_000 });
  const a = await saved(page, /^Download buku\.pdf/);
  expect(a.data.subarray(0, 5).toString()).toBe('%PDF-');
  expect((await pdfTextAt(new Uint8Array(a.data), 1)).map(r => r.str).join(' ')).toContain('Bab Satu');
  // Another setting clears the old result; bigger letters need more pages.
  const pages = Number(/(\d+) page/.exec((await page.getByTestId('epub-done').textContent())!)![1]);
  await page.getByLabel('Letter size').selectOption('20');
  await expect(page.getByTestId('epub-done')).toBeHidden();
  await page.getByRole('button', { name: 'Make the PDF' }).click();
  await expect(page.getByTestId('epub-done')).toBeVisible({ timeout: 60_000 });
  expect(Number(/(\d+) page/.exec((await page.getByTestId('epub-done').textContent())!)![1])).toBeGreaterThan(pages);
});

test('a locked book, letters that are missing, and a wrong file are explained', async ({ page }) => {
  await openTool(page, '/tools/epub-to-pdf/');
  await page.locator('#file-input').setInputFiles(drop(makeEpub({ 'META-INF/rights.xml': '<rights/>' })));
  await expect(page.getByRole('alert')).toContainText('copy lock (DRM)');
  await expect(page.getByRole('button', { name: 'Make the PDF' })).toBeHidden();
  await page.getByRole('button', { name: 'Another book' }).click();
  await page.locator('#file-input').setInputFiles(drop(makeEpub({ 'O/a.xhtml': '<html><body><p>السلام عليكم</p></body></html>' })));
  await expect(page.getByText('This book contains Arabic.')).toBeVisible();
  await page.getByRole('button', { name: 'Another book' }).click();
  await page.locator('#file-input').setInputFiles(drop(new Uint8Array([1, 2, 3])));
  await expect(page.getByRole('alert')).toContainText('not an EPUB');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/epub-to-pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('EPUB ke PDF');
    await page.locator('#file-input').setInputFiles(drop(makeEpub()));
    await page.getByRole('button', { name: 'Buat PDF' }).click();
    await expect(page.getByTestId('epub-done')).toContainText('Selesai:', { timeout: 60_000 });
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/epub.png`, fullPage: true });
  });
});
