import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

async function open(page: Page, path = '/tools/attendance-sheet/', label = 'Names, one per line', now = '2027-08-05T03:00:00Z') {
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
  await expect(page.getByTestId('sheet-preview').locator('svg')).toBeVisible();
}
const save = async (page: Page, button: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: dl.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(await dl.path())) };
};

test('a monthly grid as PDF and as Excel with working totals', async ({ page }) => {
  await open(page);
  await expect(page.getByLabel('Month')).toHaveValue('2027-08');
  await page.getByLabel('Names, one per line').fill('1. Student One\n2. Student Two');
  await expect(page.getByTestId('name-count')).toHaveText('2 names');
  await page.getByLabel('Class or department').fill('Class 7A');
  await expect(page.getByTestId('sheet-preview')).toContainText('17: Independence Day');
  const pdf = await save(page, 'Download PDF');
  expect(pdf.name).toBe('attendance-2027-08.pdf');
  const words = (await pdfTextAt(pdf.bytes)).map(r => r.str);
  for (const s of ['Student One', 'Student Two', 'Class 7A', 'August 2027', '31', '17: Independence Day']) expect(words).toContain(s);
  const xlsx = await save(page, 'Download Excel');
  expect(xlsx.name).toBe('attendance-2027-08.xlsx');
  const wb = XLSX.read(xlsx.bytes, { cellFormula: true }), ws = wb.Sheets['August 2027'];
  expect(ws.B6.v).toBe('Student One');
  expect(ws.AH6.f).toBe('COUNTIF($C6:$AG6,"P")');
});

test('says when a year has no official list, and takes own days off', async ({ page }) => {
  await open(page, undefined, undefined, '2031-01-05T03:00:00Z');
  await expect(page.getByTestId('holiday-note')).toContainText('Other days off');
  await page.getByLabel('Weekly days off').selectOption('none');
  const shaded = page.getByTestId('sheet-preview').locator('path[fill="#f6cdcd"]');
  await expect(shaded).toHaveCount(0);
  await page.getByLabel('Other days off').fill('1, 6-8');
  await expect(shaded).toHaveCount(4);
  await page.getByLabel('Month').fill('');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('Choose a month');
});

test('the Indonesian event sheet fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/attendance-sheet/', 'Nama, satu per baris');
  await page.getByRole('button', { name: 'Daftar hadir acara' }).click();
  await page.getByLabel('Tempat').fill('Aula Contoh');
  await page.getByLabel('Jumlah baris (minimal)').fill('40');
  await expect(page.getByTestId('position')).toHaveText('Halaman 1 dari 2');
  const pdf = await save(page, 'Unduh PDF');
  expect(pdf.name).toBe('daftar-hadir-2027-08-05.pdf');
  const words = (await pdfTextAt(pdf.bytes)).map(r => r.str);
  for (const s of ['DAFTAR HADIR ACARA', ': Kamis, 5 Agustus 2027', ': Aula Contoh', 'Tanda tangan']) expect(words).toContain(s);
  expect((await pdfTextAt(pdf.bytes, 2)).map(r => r.str)).toContain('40');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
