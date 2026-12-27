import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test('adds up working-day and rest-day overtime and keeps it after a reload', async ({ page }) => {
  await page.goto('/tools/lembur-calculator/');
  const add = page.getByRole('button', { name: 'Add a day' });
  await waitForHydration(add);
  // Rp5.190.000 / 173 = Rp30.000 an hour; 2 hours = 1.5 + 2 times.
  await expect(page.getByTestId('entry-pay')).toHaveText('Rp105.000');
  await add.click();
  const second = page.getByTestId('entry').nth(1);
  await second.getByLabel('Kind of day').selectOption('rest5');
  await second.getByLabel('Hours').fill('10');
  // 8 x 2 + 3 + 4 = 23 times.
  await expect(second.getByTestId('entry-pay')).toHaveText('Rp690.000');
  await expect(page.getByTestId('total')).toContainText('Rp795.000');
  await page.reload();
  await expect(page.getByTestId('total')).toContainText('Rp795.000');
});

test('warns above 18 hours in a week on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/lembur-calculator/');
  const add = page.getByRole('button', { name: 'Tambah hari' });
  await waitForHydration(add);
  for (let i = 0; i < 4; i++) await add.click();
  for (let i = 0; i < 5; i++) {
    const row = page.getByTestId('entry').nth(i);
    await row.getByLabel('Tanggal (opsional)').fill(`2026-12-${14 + i}`);
    await row.getByLabel('Jam').fill('4');
  }
  await expect(page.getByTestId('week-over')).toContainText('20 jam');
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/lembur-calculator/');
  await waitForHydration(page.getByRole('button', { name: 'Tambah hari' }));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
