import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test('turns a token into kWh and back', async ({ page }) => {
  await page.goto('/tools/token-listrik-calculator/');
  const group = page.getByLabel('Power and tariff group');
  await waitForHydration(group);
  await expect(page.getByTestId('kwh')).toContainText('67.6 kWh');
  await expect(page.getByTestId('kwh')).toContainText('Rp102.500');
  await group.selectOption('r1-900');
  await expect(page.getByTestId('kwh')).toContainText('72.23 kWh');
  await page.getByRole('button', { name: 'kWh → Rp' }).click();
  await page.getByLabel('kWh used').fill('100');
  await page.getByLabel('Admin fee').fill('0');
  // 135.200 + 2.4%.
  await expect(page.getByTestId('cost')).toContainText('Rp138.445');
});

test('estimates appliances on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/token-listrik-calculator/');
  const tab = page.getByRole('button', { name: 'Pemakaian peralatan' });
  await waitForHydration(tab);
  await tab.click();
  const before = await page.getByTestId('use').textContent();
  await page.getByRole('button', { name: 'Hapus AC 1 PK' }).click();
  await expect(page.getByTestId('appliance')).toHaveCount(5);
  await expect(page.getByTestId('use')).not.toHaveText(before!);
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/token-listrik-calculator/');
  await waitForHydration(page.getByRole('button', { name: 'Pemakaian peralatan' }));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
