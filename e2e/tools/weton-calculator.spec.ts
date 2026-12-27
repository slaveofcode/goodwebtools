import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(new Date('2026-12-27T03:00:00Z')); });

test('finds a weton and compares two people with both tables', async ({ page }) => {
  await page.goto('/tools/weton-calculator/');
  const birth = page.getByLabel('Date of birth');
  await waitForHydration(birth);
  await birth.fill('1945-08-17');
  await expect(page.getByTestId('weton')).toContainText('Friday Legi');
  await expect(page.getByTestId('weton')).toContainText('Neptu 11');
  await expect(page.getByTestId('next').locator('li')).toHaveCount(6);
  await page.getByRole('button', { name: 'Two people' }).click();
  await page.getByLabel('Second person’s date of birth').fill('1945-08-17');
  await expect(page.getByTestId('sum')).toContainText('22');
  await expect(page.getByTestId('by8')).toContainText('Padu');
  await expect(page.getByTestId('culture')).toContainText('not science or advice');
});

test('counts selamatan days on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/weton-calculator/');
  const tab = page.getByRole('button', { name: 'Hari selamatan' });
  await waitForHydration(tab);
  await tab.click();
  await page.getByLabel('Tanggal meninggal').fill('2026-12-01');
  const list = page.getByTestId('selamatan');
  await expect(list).toContainText('3 Desember 2026');
  await expect(list).toContainText('9 Januari 2027');
  await page.getByLabel('Terjadi setelah Magrib').check();
  await expect(list).toContainText('10 Januari 2027');
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/weton-calculator/');
  await waitForHydration(page.getByRole('button', { name: 'Hari selamatan' }));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
