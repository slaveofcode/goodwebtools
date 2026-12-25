import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Gold calculator: value by karat, karat ⇄ purity, buyback gain, nisab and the remembered price.
async function open(page: Page, path = '/tools/gold-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('price'));
}

test('values 10 g of 18K from the 24K price and remembers the price', async ({ page }) => {
  await open(page);
  await page.getByTestId('price').fill('1200000');
  await page.getByLabel('Karat', { exact: true }).selectOption('18');
  await expect(page.getByTestId('per-gram')).toHaveText('Rp900.000');
  await expect(page.getByTestId('value')).toHaveText('Rp9.000.000');
  await expect(page.getByTestId('pure')).toHaveText('7.5 g');
  await page.reload();
  await waitForHydration(page.getByTestId('price'));
  await expect(page.getByTestId('price')).toHaveValue('1.200.000');
});

test('converts karat to purity and back', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Karat ⇄ purity' }).click();
  await page.getByLabel('Karat (K)').fill('22');
  await expect(page.getByLabel('Purity (%)')).toHaveValue('91.67');
  await page.getByLabel('Purity (%)').fill('58.5');
  await expect(page.getByLabel('Karat (K)')).toHaveValue('14.04');
  await expect(page.getByTestId('karat-table').locator('tbody tr')).toHaveCount(13);
});

test('buyback gain, return and yearly rate', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Buyback profit' }).click();
  await page.getByTestId('buy-price').fill('1000000');
  await page.getByLabel('Bought on').fill('2024-01-01');
  await page.getByTestId('sell-price').fill('1210000');
  await page.getByLabel('Sold on').fill('2026-01-01');
  await expect(page.getByTestId('gain')).toHaveText('+Rp2.100.000');
  await expect(page.getByTestId('gain-pct')).toHaveText('+21%');
  await expect(page.getByTestId('yearly')).toHaveText('+9.99%');
});

test('the zakat tab shows the 85 g nisab and links to the zakat calculator', async ({ page }) => {
  await open(page);
  await page.getByTestId('price').fill('1500000');
  await page.getByRole('tab', { name: 'Zakat' }).click();
  await expect(page.getByTestId('nisab')).toHaveText('Rp127.500.000');
  await expect(page.getByTestId('zakat')).toHaveText('Rp3.750.000');
  await expect(page.getByRole('link', { name: 'Open the zakat calculator' })).toHaveAttribute('href', '/tools/zakat-calculator/');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/gold-calculator/');
  await expect(page.getByText('Harga emas 24K per gram hari ini', { exact: true })).toBeVisible();
  await page.getByTestId('price').fill('1000000');
  await page.getByLabel('Berat (gram)').fill('2,5');
  await expect(page.getByTestId('value')).toHaveText('Rp2.500.000');
  await expect(page.getByRole('tab', { name: 'Untung buyback' })).toBeVisible();
});
