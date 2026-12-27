import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// GCD/LCM calculator: results, the four methods, prime check and the size limit.
async function open(page: Page, path = '/tools/gcd-lcm-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('numbers'));
}

test('finds GCD and LCM of several numbers with every method', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('gcd')).toHaveText('6');
  await expect(page.getByTestId('lcm')).toHaveText('72');
  await expect(page.getByTestId('method')).toContainText('LCM = 2^3 × 3^2 = 72');
  await page.getByRole('tab', { name: 'Division table' }).click();
  await expect(page.getByTestId('method').locator('tbody tr')).toHaveCount(5);
  await page.getByRole('tab', { name: 'Factor tree' }).click();
  await expect(page.getByRole('img', { name: 'Factor tree of 24: 2^3 × 3' })).toBeVisible();
  await page.getByRole('tab', { name: 'Euclid' }).click();
  await expect(page.getByTestId('method')).toContainText('18 = 1 × 12 + 6');
});

test('checks a big prime and refuses what it cannot do', async ({ page }) => {
  await open(page);
  await page.getByTestId('numbers').fill('18446744073709551557');
  await expect(page.getByTestId('factors')).toContainText('Prime number');
  await page.getByTestId('numbers').fill('1000000016000000063');
  await expect(page.getByTestId('factors')).toContainText('1000000007 × 1000000009');
  await page.getByTestId('numbers').fill('0, -5, 2.5');
  await expect(page.getByRole('alert')).toContainText('0, -5, 2.5');
  await expect(page.getByTestId('gcd')).toHaveCount(0);
  await page.getByTestId('numbers').fill('');
  await expect(page.getByRole('alert')).toContainText('at least one whole number');
});

test('the Indonesian page says FPB and KPK', async ({ page }) => {
  await open(page, '/id/tools/gcd-lcm-calculator/');
  await page.getByTestId('numbers').fill('1.000 dan 750');
  await expect(page.getByTestId('gcd')).toHaveText('250');
  await expect(page.getByTestId('lcm')).toHaveText('3.000');
  await expect(page.getByTestId('method')).toContainText('KPK = 2^3 × 3 × 5^3 = 3000');
  await expect(page.getByRole('tab', { name: 'Pohon faktor' })).toBeVisible();
});
