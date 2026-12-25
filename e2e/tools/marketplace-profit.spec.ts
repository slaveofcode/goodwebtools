import { test, expect, type Page } from '@playwright/test';

// Marketplace profit: fees side by side, caps, target price, saved edits, reset, HPP hand-over, Indonesian page.
async function open(page: Page, path = '/tools/marketplace-profit/') {
  await page.goto(path);
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="compare"]');
    return !!c && Object.keys(c).some(k => k.startsWith('__reactProps'));
  });
}
const card = (page: Page, p: string) => page.getByTestId(`result-${p}`);
const fee = (page: Page, p: string, name: string) => page.getByTestId(`fees-${p}`).getByRole('group', { name });

test('compares payout, profit and the price for a margin', async ({ page }) => {
  await open(page);
  // 100.000 − 8,25% − 1.250 = 90.500; − 50.000 goods − 2.000 packaging = 38.500
  await expect(card(page, 'shopee')).toContainText('Rp90.500');
  await expect(card(page, 'shopee')).toContainText('Rp38.500');
  await expect(page.getByTestId('compare')).toContainText('38.5%');
  // 100.000 − 9,25% − 8% − 1.250 − 990 = 80.510
  for (const p of ['tokopedia', 'tiktok']) await expect(card(page, p)).toContainText('Rp80.510');
  // Break even at Shopee: 53.250 / 0.9175 = 58.038,1
  await expect(card(page, 'shopee')).toContainText('Rp58.039');
  await expect(page.getByTestId('fee-warning')).toContainText('not affiliated');
});

test('the needed price really gives the margin, also past a fee cap', async ({ page }) => {
  await open(page);
  await page.getByLabel('Cost per item (HPP)').fill('3000000');
  const row = card(page, 'tiktok').locator('dl').last().locator('div').last();
  const needed = (await row.locator('dd').innerText()).replace(/\D/g, '');
  await page.getByLabel('Selling price per item').fill(needed);
  await expect(page.getByTestId('compare').locator('tr', { hasText: 'TikTok Shop' })).toContainText('20%');
  // The dynamic commission sits at its Rp60.000 cap.
  await expect(card(page, 'tiktok')).toContainText('-Rp60.000');
});

test('fees are editable, saved on the device and can be reset', async ({ page }) => {
  await open(page);
  await fee(page, 'shopee', 'Admin fee').getByLabel('Rate').fill('10,5');
  await expect(card(page, 'shopee')).toContainText('-Rp10.500');
  await fee(page, 'shopee', 'Promo XTRA (optional)').getByRole('checkbox').check();
  await expect(card(page, 'shopee')).toContainText('-Rp4.500');
  await page.reload();
  await expect(card(page, 'shopee')).toContainText('-Rp10.500');
  await page.getByRole('button', { name: 'Reset fees to the examples' }).click();
  await expect(card(page, 'shopee')).toContainText('-Rp8.250');
  await expect(fee(page, 'shopee', 'Admin fee').getByLabel('Rate')).toHaveValue('8.25');
  await expect(fee(page, 'shopee', 'Admin fee').getByRole('link')).toHaveAttribute('href', /^https:\/\/seller\.shopee\.co\.id\//);
});

test('says when no price can reach the margin', async ({ page }) => {
  await open(page);
  await page.getByLabel('Profit margin you want').fill('95');
  await expect(card(page, 'shopee')).toContainText('Not possible');
});

test('takes the cost from the HPP hand-over', async ({ page }) => {
  await open(page, '/tools/marketplace-profit/#hpp=12345');
  await expect(page.getByLabel('Cost per item (HPP)')).toHaveValue('12.345');
  expect(new URL(page.url()).hash).toBe('');
});

test('the Indonesian page reads in Bahasa and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/marketplace-profit/');
  await expect(page.getByLabel('Harga jual per barang')).toBeVisible();
  await expect(card(page, 'tokopedia')).toContainText('Komisi dinamis');
  await expect(page.getByTestId('fee-warning')).toContainText('tidak berafiliasi');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
