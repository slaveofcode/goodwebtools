import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test('works out a trip, both ways and per person', async ({ page }) => {
  await page.goto('/tools/bbm-calculator/');
  const back = page.getByLabel('There and back');
  await waitForHydration(back);
  await expect(page.getByTestId('total')).toContainText('Rp125.000');
  await back.check();
  await page.getByLabel(/^Toll one way/).fill('50000');
  await page.getByLabel(/^People who share/).fill('4');
  await expect(page.getByTestId('total')).toContainText('Rp350.000');
  await expect(page.getByTestId('total')).toContainText('Rp87.500');
});

test('changes the unit without changing the cost, on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/bbm-calculator/');
  const use = page.getByLabel(/^Konsumsi BBM/);
  await waitForHydration(use);
  await use.fill('12,5');
  await expect(page.getByTestId('total')).toContainText('Rp120.000');
  await page.getByLabel('Satuan').selectOption('l100');
  await expect(use).toHaveValue('8');
  await expect(page.getByTestId('total')).toContainText('Rp120.000');
  await use.fill('0');
  await expect(page.getByTestId('empty')).toBeVisible();
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/bbm-calculator/');
  await waitForHydration(page.getByLabel('Pulang-pergi'));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
