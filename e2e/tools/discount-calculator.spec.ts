import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Discount calculator: stacked discounts, buy X get Y, voucher and PPN.
async function open(page: Page, path = '/tools/discount-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('price'));
}

test('50% + 20% stacked is 60% off', async ({ page }) => {
  await open(page);
  await page.getByTestId('price').fill('100000');
  await expect(page.getByTestId('price')).toHaveValue('100.000');
  await expect(page.getByTestId('final')).toHaveText('Rp50.000');
  await page.getByRole('button', { name: 'Add another discount' }).click();
  await page.getByLabel('Discount 2 (%)').fill('20');
  await expect(page.getByTestId('final')).toHaveText('Rp40.000');
  await expect(page.getByTestId('savings')).toHaveText('Rp60.000');
  await expect(page.getByTestId('effective')).toHaveText('60%');
});

test('buy 2 get 1, a voucher and PPN 11%', async ({ page }) => {
  await open(page);
  await page.getByTestId('price').fill('30.000');
  await page.getByLabel('Discount 1 (%)').fill('0');
  await page.getByLabel('Quantity').fill('3');
  await page.getByLabel('Buy X get Y free').check();
  await expect(page.getByTestId('final')).toHaveText('Rp60.000');
  await expect(page.getByTestId('effective')).toHaveText('33.33%');
  await page.getByTestId('fixed').fill('10000');
  await expect(page.getByTestId('final')).toHaveText('Rp50.000');
  await page.getByLabel('PPN', { exact: true }).selectOption('11');
  await expect(page.getByTestId('final')).toHaveText('Rp55.500');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/discount-calculator/');
  await expect(page.getByText('Harga yang dibayar', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tambah diskon lagi' })).toBeVisible();
  await expect(page.getByText('Beli X gratis Y').first()).toBeVisible();
});
