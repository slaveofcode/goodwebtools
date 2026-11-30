import { test, expect } from '@playwright/test';
import * as XLSX from 'xlsx';
import { PDFDocument } from 'pdf-lib';
import fs from 'node:fs';

// Excel to PDF: a generated two-sheet workbook → a PDF with real pages.
function workbook(): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Barang', 'Jumlah', 'Harga'], ...Array.from({ length: 120 }, (_, i) => [`Barang ${i + 1}`, i + 1, (i + 1) * 1500])]), 'Stok');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Catatan'], ['价格']]), 'Catatan');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

test('converts the chosen sheets to a PDF and reports characters it can’t draw', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/excel-to-pdf/');
  await page.waitForFunction(() => {
    const i = document.querySelector('input[type="file"]');
    return !!i && Object.keys(i).some(k => k.startsWith('__reactProps'));
  });
  await page.locator('input[type="file"]').setInputFiles({ name: 'stok.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: workbook() });
  await expect(page.getByText('121 rows × 3 columns')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await expect(page.getByRole('status')).toContainText('PDF ready');
  await expect(page.getByText('can’t be shown in the PDF font', { exact: false })).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(dl.suggestedFilename()).toBe('stok.pdf');
  const pdf = await PDFDocument.load(fs.readFileSync(await dl.path()));
  expect(pdf.getPageCount()).toBeGreaterThanOrEqual(3); // 121 rows over 2+ pages, plus the second sheet

  // Untick the second sheet: no warning, fewer pages.
  await page.getByLabel('Catatan').uncheck();
  await page.getByRole('button', { name: 'Convert to PDF' }).click();
  await expect(page.getByText('can’t be shown in the PDF font', { exact: false })).toBeHidden();
});
