import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Time calculator: the list, clock times, the timesheet with pay and CSV, decimal hours.
async function open(page: Page, path = '/tools/time-calculator/') {
  // Playwright cannot answer the native save dialog; use the plain download.
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByTestId('rows').locator('input').first());
}

test('adds and subtracts times', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('sum')).toContainText('4:15:30');
  await page.getByRole('button', { name: 'Row 2 is added' }).click();
  await expect(page.getByTestId('sum')).toContainText('1:15:30');
  await page.getByLabel('Hours, row 2').fill('50');
  await expect(page.getByTestId('sum')).toContainText('−47:44:30');
  await expect(page.getByTestId('sum')).toContainText('−1 d 23 h 44 min 30 s');
  await page.getByLabel('Minutes, row 2').fill('x');
  await expect(page.getByRole('alert')).toContainText('whole numbers');
  await page.getByRole('button', { name: 'Remove row 2' }).click();
  await page.getByRole('button', { name: 'Add a time' }).click();
  await page.getByLabel('Minutes, row 2').fill('90');
  await expect(page.getByTestId('sum-units')).toContainText('15,330');
});

test('time between two clock times, also overnight', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Time between' }).click();
  await expect(page.getByTestId('between')).toContainText('8:30');
  await page.getByLabel('Start').fill('22:00');
  await page.getByLabel('End', { exact: true }).fill('06:00');
  await page.getByLabel('Break (minutes)').fill('30');
  await expect(page.getByTestId('between')).toContainText('7:30');
  await expect(page.getByTestId('between')).toContainText('next day');
  await page.getByLabel('Break (minutes)').fill('900');
  await expect(page.getByRole('alert')).toContainText('longer than the time worked');
});

test('timesheet with overtime pay, CSV and a kept draft', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Work hours' }).click();
  await expect(page.getByTestId('week-total')).toContainText('40:00');
  await page.getByLabel('Monday, End').fill('18:00');
  await page.getByRole('button', { name: 'Copy Monday to weekdays' }).click();
  await expect(page.getByTestId('week-total')).toContainText('45:00');
  await page.getByLabel('Pay per hour').fill('10');
  await page.getByRole('combobox', { name: 'Overtime' }).selectOption('week');
  await expect(page.getByTestId('pay')).toContainText('475.00');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(readFileSync((await file.path())!, 'utf8')).toContain('Monday,08:00,18:00,60,9:00,9\r\n');
  await page.reload();
  await waitForHydration(page.getByTestId('rows').locator('input').first());
  await page.getByRole('button', { name: 'Work hours' }).click();
  await expect(page.getByTestId('pay')).toContainText('475.00');
});

test('halaman Indonesia: upah dan jam desimal', async ({ page }) => {
  await open(page, '/id/tools/time-calculator/');
  await page.getByRole('button', { name: 'Jam kerja' }).click();
  await page.getByLabel('Upah per jam').fill('25000');
  await expect(page.getByTestId('pay')).toContainText('Rp1.000.000');
  await page.getByRole('button', { name: 'Jam desimal' }).click();
  await expect(page.getByTestId('as-clock')).toContainText('7:45');
  await page.getByLabel('Jam yang mau diubah').fill('2:20');
  await expect(page.getByTestId('as-decimal')).toContainText('2,33');
});
