import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Loan instalments: flat vs annuity, schedule, comparison and the KPR link.
async function open(page: Page, path = '/tools/loan-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('amount'));
}

test('flat 1% a month on Rp20 jt over 12 months', async ({ page }) => {
  await open(page);
  await page.getByTestId('amount').fill('20000000');
  await expect(page.getByTestId('amount')).toHaveValue('20.000.000');
  await expect(page.getByTestId('monthly')).toHaveText('Rp1.866.667');
  await expect(page.getByTestId('total-interest')).toHaveText('Rp2.400.000');
  await expect(page.getByTestId('compare')).toContainText('21.46% a year');
});

test('annuity uses the PMT instalment and shows the schedule', async ({ page }) => {
  await open(page);
  await page.getByLabel('Annuity (effective)').check();
  await expect(page.getByTestId('monthly')).toHaveText('Rp1.776.976');
  await page.getByRole('button', { name: 'Show instalment schedule' }).click();
  const rows = page.getByTestId('schedule').locator('tbody tr');
  await expect(rows).toHaveCount(12);
  await expect(rows.last().locator('td').last()).toHaveText('Rp0');
});

test('down payment, admin fee and yearly rate', async ({ page }) => {
  await open(page);
  await page.getByTestId('amount').fill('100.000.000');
  await page.getByLabel('Down payment % (optional)').fill('20');
  await page.getByLabel('Admin / provision fee (optional)').fill('500000');
  await page.getByLabel('Tenor (months)').fill('24');
  await page.getByLabel('Interest rate %').fill('12');
  await page.getByLabel('Rate is per').selectOption('year');
  // Flat: 80 jt / 24 + 80 jt × 1% = 4.133.333.
  await expect(page.getByTestId('monthly')).toHaveText('Rp4.133.333');
  await expect(page.getByTestId('total-cost')).toHaveText('Rp119.700.000');
  await expect(page.getByRole('link', { name: 'KPR / Mortgage Calculator' })).toHaveAttribute('href', /\/tools\/kpr-calculator/);
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/loan-calculator/');
  await expect(page.getByText('Cicilan per bulan', { exact: true })).toBeVisible();
  await expect(page.getByTestId('compare')).toContainText('per tahun');
  await expect(page.getByRole('link', { name: 'Kalkulator KPR' })).toHaveAttribute('href', /^\/id\/tools\/kpr-calculator/);
});
