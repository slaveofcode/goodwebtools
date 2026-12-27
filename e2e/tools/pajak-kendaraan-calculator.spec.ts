import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-27T03:00:00Z')); });

test('adds the fines of a late motorcycle tax and lets you change the rule', async ({ page }) => {
  await page.goto('/tools/pajak-kendaraan-calculator/');
  const due = page.getByLabel(/^First unpaid due date/);
  await waitForHydration(due);
  await expect(page.getByTestId('total')).toContainText('Rp285.000');
  await due.fill('2026-09-20');
  await page.getByLabel('Payment date').fill('2026-12-10');
  // 3 months x 1% of 250.000 = 7.500; SWDKLLJ 81 days late = 25% of 32.000 = 8.000.
  await expect(page.getByTestId('total')).toContainText('Rp300.500');
  await page.getByLabel(/^Late fine on PKB/).selectOption('two');
  await expect(page.getByTestId('total')).toContainText('Rp308.000');
  await page.getByLabel(/^Late fine on PKB/).selectOption('custom');
  await page.getByLabel('First month').fill('0');
  await page.getByLabel('Each next month').fill('0');
  await expect(page.getByTestId('total')).toContainText('Rp293.000');
});

test('works from the vehicle value and shows a row per unpaid year', async ({ page }) => {
  await page.goto('/id/tools/pajak-kendaraan-calculator/');
  const from = page.getByLabel('Angka pajak');
  await waitForHydration(from);
  await from.selectOption('value');
  await page.getByLabel(/^Kendaraan/).selectOption('car');
  // 2% of 150 million + SWDKLLJ 140.000 + card 3.000.
  await expect(page.getByTestId('total')).toContainText('Rp3.143.000');
  await page.getByLabel(/^Jatuh tempo pertama/).fill('2024-12-01');
  await expect(page.getByTestId('year')).toHaveCount(3);
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/pajak-kendaraan-calculator/');
  await waitForHydration(page.getByLabel('Angka pajak'));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
