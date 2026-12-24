import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Kuitansi: terbilang fills itself, meterai rule, PDF with selectable text, PNG, Indonesian page.
async function open(page: Page, path = '/tools/kuitansi-generator/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="kuitansi-preview"]');
    return !!c && Object.keys(c).some(k => k.startsWith('__reactProps'));
  });
}

async function fill(page: Page) {
  await page.getByLabel('Received from').fill('Budi Santoso');
  await page.getByLabel('Amount (Rp)').fill('7500000');
  await page.getByLabel('For payment of').fill('Sewa rumah bulan Januari 2027');
  await page.getByLabel('City').fill('Jakarta');
  await page.getByLabel('Receiver’s name').fill('Siti Aminah');
}

test('formats the amount and writes it in words', async ({ page }) => {
  await open(page);
  await fill(page);
  await expect(page.getByLabel('Amount (Rp)')).toHaveValue('7.500.000');
  await expect(page.getByLabel('Amount in words')).toHaveValue('Tujuh Juta Lima Ratus Ribu Rupiah');
  // Above Rp5.000.000 the meterai box is switched on with the UU 10/2020 note.
  await expect(page.getByLabel('Add a stamp-duty (meterai 10.000) box')).toBeChecked();
  await expect(page.getByTestId('meterai-note')).toContainText('above Rp5.000.000');
});

test('downloads a PDF with selectable text and a PNG', async ({ page }) => {
  await open(page);
  await fill(page);
  await page.getByLabel('Copies per A4 page').selectOption('3');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/^kuitansi-.+\.pdf$/);
  const bytes = fs.readFileSync(await pdf.path());
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
  const text = (await (await doc.getPage(1)).getTextContent()).items.map(i => ('str' in i ? i.str : '')).join(' ');
  expect(text.match(/KUITANSI/g)).toHaveLength(3);
  expect(text).toContain('Tujuh Juta Lima Ratus Ribu Rupiah');
  expect(text).toContain('Budi Santoso');

  const [png] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG' }).click()]);
  const head = fs.readFileSync(await png.path()).subarray(0, 8);
  expect([...head]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
});

test('remembers the draft and suggests the next receipt number', async ({ page }) => {
  await open(page);
  await page.getByLabel('Receipt no.').fill('KW-009');
  await fill(page);
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  await page.reload();
  await expect(page.getByLabel('Received from')).toHaveValue('Budi Santoso');
  await page.getByRole('button', { name: /Use next number: KW-010/ }).click();
  await expect(page.getByLabel('Receipt no.')).toHaveValue('KW-010');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/kuitansi-generator/');
  await expect(page.getByLabel('Sudah terima dari')).toBeVisible();
  await page.getByLabel('Jumlah (Rp)').fill('250000');
  await expect(page.getByLabel('Terbilang')).toHaveValue('Dua Ratus Lima Puluh Ribu Rupiah');
  await expect(page.getByRole('button', { name: 'Unduh PDF' })).toBeVisible();
});
