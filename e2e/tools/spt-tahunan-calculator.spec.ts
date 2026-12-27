import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test('one employer is at zero, a second one leaves tax to pay', async ({ page }) => {
  await page.goto('/tools/spt-tahunan-calculator/');
  const add = page.getByRole('button', { name: 'Add an employer' });
  await waitForHydration(add);
  // 120 million - 6 million - PTKP 54 million = 60 million at 5%.
  await expect(page.getByTestId('balance')).toContainText('Nothing to pay');
  await add.click();
  await page.getByTestId('job').nth(1).getByLabel('Gross income for the year').fill('20.000.000');
  // 19 million more, at 15% above the 60 million layer.
  await expect(page.getByTestId('balance')).toContainText('Still to pay');
  await expect(page.getByTestId('balance')).toContainText('Rp2.850.000');
  await page.getByLabel('PTKP status').selectOption('K/3');
  await expect(page.getByTestId('steps')).toContainText('Rp72.000.000');
});

test('small business tax on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/spt-tahunan-calculator/');
  const tab = page.getByRole('button', { name: 'UMKM (0,5%)' });
  await waitForHydration(tab);
  await tab.click();
  await page.getByRole('button', { name: 'Isi semua bulan' }).click();
  // 720 million - 500 million free = 220 million at 0.5%.
  await expect(page.getByTestId('umkm')).toContainText('Rp1.100.000');
  await page.getByLabel('Siapa pemilik usahanya?').selectOption('company');
  await expect(page.getByTestId('umkm')).toContainText('Rp3.600.000');
  await page.getByRole('textbox', { name: /^Jan/ }).fill('5000000000');
  await expect(page.getByTestId('over-limit')).toBeVisible();
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/spt-tahunan-calculator/');
  await waitForHydration(page.getByRole('button', { name: 'UMKM (0,5%)' }));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
