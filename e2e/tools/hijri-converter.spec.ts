import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Hijri converter: both directions, today, invalid Hijri days and the month table.
async function open(page: Page, path = '/tools/hijri-converter/') {
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: /Gregorian → Hijri|Masehi → Hijriah/ }));
  await expect(page.getByTestId('today')).toBeVisible();
}

test('a Gregorian date becomes its Hijri date with weekday and pasaran', async ({ page }) => {
  await open(page);
  await page.getByLabel('Gregorian date').fill('1945-08-17');
  await expect(page.getByTestId('result-main')).toHaveText('8 Ramadan 1364 AH');
  await expect(page.getByTestId('result-weekday')).toHaveText('Friday');
  await expect(page.getByTestId('result-pasaran')).toHaveText('Legi');
  await expect(page.getByTestId('table-title')).toContainText('Ramadan 1364');
  await expect(page.getByTestId('month-table').locator('tbody tr')).toHaveCount(30);
});

test('a Hijri date becomes Gregorian; impossible days are explained', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Hijri → Gregorian' }).click();
  await page.getByLabel('Day', { exact: true }).fill('1');
  await page.getByLabel('Hijri month').selectOption('10');
  await page.getByLabel('Hijri year (AH)').fill('1448');
  await expect(page.getByTestId('result-main')).toHaveText('10 March 2027');
  await expect(page.locator('tr[data-date="2027-03-10"]')).toHaveClass(/font-bold/);
  await page.getByLabel('Hijri month').selectOption('2');
  await page.getByLabel('Day', { exact: true }).fill('30');
  await expect(page.getByRole('alert')).toContainText('Safar has only 29 days');
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByTestId('table-title')).toContainText('Rabi al-Awwal 1448');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/hijri-converter/');
  await page.getByLabel('Tanggal Masehi').fill('2027-03-10');
  await expect(page.getByTestId('result-main')).toHaveText('1 Syawal 1448 H');
  await expect(page.getByTestId('result-weekday')).toHaveText('Rabu');
  await expect(page.getByText('sidang isbat').first()).toBeVisible();
});
