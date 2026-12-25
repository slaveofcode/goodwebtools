import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Labels: exact PDF size with selectable text, pasted tables, A4 start position, warnings, print, draft, Indonesian page.
async function open(page: Page, path = '/tools/label-maker/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await expect(page.getByTestId('label-preview')).toBeVisible();
}
const form = (page: Page) => page.getByTestId('label-form');

async function pdfPages(page: Page, button = 'Download PDF') {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(await dl.path())) }).promise;
  const pages: { w: number; h: number; text: string }[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i), [, , w, h] = p.view;
    pages.push({ w: (w / 72) * 25.4, h: (h / 72) * 25.4, text: (await p.getTextContent()).items.map(x => ('str' in x ? x.str : '')).join(' ') });
  }
  return { name: dl.suggestedFilename(), pages };
}

test('makes a 100 × 150 mm shipping label with selectable text', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('not-waybill')).toContainText('not an official courier waybill');
  await page.getByTestId('sender').getByLabel('Name').fill('Toko Contoh');
  await form(page).getByLabel('Recipient').fill('Penerima Satu');
  await form(page).getByLabel('COD amount').fill('150000');
  await expect(page.getByTestId('label-preview')).toContainText('COD Rp150.000');
  const { name, pages } = await pdfPages(page);
  expect(name).toBe('label-shipping-100x150.pdf');
  expect(pages).toHaveLength(1);
  expect(pages[0].w).toBeCloseTo(100, 1);
  expect(pages[0].h).toBeCloseTo(150, 1);
  for (const s of ['Penerima Satu', 'Toko Contoh', 'COD Rp150.000', '0812-0000-0000']) expect(pages[0].text).toContain(s);
});

test('pasted rows become labels on an A4 sheet from the chosen sticker', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Price tag' }).click();
  await page.getByLabel('Label size').selectOption('a4-3x8');
  await page.getByLabel('Start at label').fill('24');
  await page.getByText('Paste many from a spreadsheet').click();
  await page.getByLabel('Pasted table').fill('Produk\tHarga\tHarga coret\tJumlah\nKopi\t15000\t20000\t2\nTeh\t9.500\t\t1');
  await expect(page.getByTestId('paste').getByLabel('Old price (struck out)')).toHaveValue('2');
  await page.getByRole('button', { name: 'Replace labels with 2 rows' }).click();
  await expect(page.getByTestId('page-count')).toHaveText('Page 1 of 2');
  const { pages } = await pdfPages(page);
  expect(pages.map(p => [Math.round(p.w), Math.round(p.h)])).toEqual([[210, 297], [210, 297]]);
  expect(pages[0].text.match(/Kopi/g)).toHaveLength(1);
  for (const s of ['Kopi', 'Rp15.000', 'Rp20.000', 'Teh', 'Rp9.500']) expect(pages[1].text).toContain(s);
});

test('warns about cut text, bad barcodes and characters the PDF cannot draw, and still makes the PDF', async ({ page }) => {
  await open(page);
  await page.getByLabel('Label size').selectOption('33x15');
  await form(page).getByLabel('Address').fill('Jalan Raya Perumahan Contoh Indah Blok AB Nomor 123 '.repeat(8));
  await form(page).getByLabel('Recipient').fill('王小明');
  await page.getByLabel('Barcode or QR').selectOption('ean13');
  await form(page).getByLabel('Barcode / QR text').fill('123');
  const warnings = page.getByTestId('label-warnings');
  await expect(warnings).toContainText('Too much text');
  await expect(warnings).toContainText('EAN-13 needs');
  await expect(warnings).toContainText('3 characters');
  const { pages } = await pdfPages(page);
  expect(pages[0].w).toBeCloseTo(33, 1);
  expect(pages[0].h).toBeCloseTo(15, 1);
});

test('the QR on the label can be read back', async ({ page }) => {
  await open(page);
  await page.getByLabel('Label size').selectOption('100x100');
  await page.getByLabel('Barcode or QR').selectOption('qr');
  await form(page).getByLabel('Barcode / QR text').fill('RESI-CONTOH-0001');
  await expect(page.getByTestId('label-preview')).toContainText('RESI-CONTOH-0001');
  const shot = await page.getByTestId('label-preview').screenshot();
  const pixels = await page.evaluate(async b64 => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return { w: c.width, h: c.height, data: Array.from(ctx.getImageData(0, 0, c.width, c.height).data) };
  }, shot.toString('base64'));
  const { default: jsQR } = await import('jsqr');
  const read = (jsQR as unknown as { default?: typeof jsQR }).default ?? jsQR;
  expect(read(new Uint8ClampedArray(pixels.data), pixels.w, pixels.h)?.data).toBe('RESI-CONTOH-0001');
});

test('prints pages at the label size and remembers the draft', async ({ page, context }) => {
  await context.addInitScript(() => { window.print = () => { document.documentElement.dataset.printed = '1'; }; });
  await open(page);
  await form(page).getByLabel('Recipient').fill('Cetak <b>Aman</b>');
  await expect(page.getByTestId('label-preview')).toContainText('<b>Aman</b>');
  await form(page).getByLabel('Copies').fill('2');
  const [popup] = await Promise.all([page.waitForEvent('popup'), page.getByRole('button', { name: 'Print', exact: true }).click()]);
  await expect(popup.locator('html')).toHaveAttribute('data-printed', '1');
  await expect(popup.locator('svg')).toHaveCount(2);
  await expect(popup.locator('b')).toHaveCount(0);
  const printed = await popup.pdf({ preferCSSPageSize: true });
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(printed) }).promise;
  expect(doc.numPages).toBe(2);
  const [, , w, h] = (await doc.getPage(1)).view;
  expect(Math.abs((w / 72) * 25.4 - 100)).toBeLessThan(0.5);
  expect(Math.abs((h / 72) * 25.4 - 150)).toBeLessThan(0.5);
  await popup.close();
  await page.waitForTimeout(500); // the draft is saved shortly after typing stops
  await page.reload();
  await expect(form(page).getByLabel('Recipient')).toHaveValue('Cetak <b>Aman</b>');
});

test('the Indonesian page reads in Bahasa and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/label-maker/');
  await expect(page.getByTestId('not-waybill')).toContainText('bukan resi resmi kurir');
  await expect(form(page).getByLabel('Penerima')).toHaveValue('Nama Penerima');
  await page.getByLabel('Ukuran label').selectOption('grid');
  await page.getByLabel('Margin samping (mm)').fill('120');
  await expect(page.getByRole('alert')).toContainText('tidak menyisakan ruang');
  await page.getByLabel('Margin samping (mm)').fill('7,25');
  const { pages } = await pdfPages(page, 'Unduh PDF');
  expect(pages[0].text).toContain('Penerima');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
