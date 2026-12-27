import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-27T03:00:00Z')); });

test('works out severance from dates, with the article and tax', async ({ page }) => {
  await page.goto('/tools/pesangon-calculator/');
  const wage = page.getByLabel(/^Monthly wage/);
  await waitForHydration(wage);
  await expect(page.getByTestId('need-dates')).toBeVisible();
  await wage.fill('10.000.000');
  await page.getByLabel('First day of work').fill('2016-12-01');
  // 10 years: 9 + 4 months of wage, 1x each.
  await expect(page.getByTestId('total')).toContainText('Rp130.000.000');
  await expect(page.getByTestId('total')).toContainText('UU 27/2026');
  await page.getByTestId('reason').selectOption('retirement');
  await expect(page.getByTestId('total')).toContainText('Rp220.000.000');
});

test('uses PP 35/2021 for an earlier date and warns about efficiency under the new law', async ({ page }) => {
  await page.goto('/tools/pesangon-calculator/');
  const start = page.getByLabel('First day of work');
  await waitForHydration(start);
  await start.fill('2016-12-01');
  await page.getByTestId('reason').selectOption('efficiency');
  await expect(page.getByTestId('unclear')).toBeVisible();
  await page.getByLabel('Last day of work').fill('2026-10-01');
  await expect(page.getByTestId('law')).toHaveValue('pp35');
  await expect(page.getByTestId('unclear')).toHaveCount(0);
});

test('contract compensation on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/pesangon-calculator/');
  const pkwt = page.getByRole('button', { name: 'Karyawan kontrak (PKWT)' });
  await waitForHydration(pkwt);
  await pkwt.click();
  await page.getByLabel('Masa kerja').selectOption('years');
  await page.getByRole('textbox', { name: 'Lama kontrak (bulan)' }).fill('6');
  await expect(page.getByTestId('pkwt')).toContainText('Rp3.000.000');
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/pesangon-calculator/');
  await waitForHydration(page.getByTestId('law'));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
