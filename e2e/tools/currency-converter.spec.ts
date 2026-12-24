import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Currency converter: /api/fx is the Worker route; here it is mocked with fixed ECB rates.
const ECB = {
  base: 'EUR', date: '2026-12-24',
  rates: { EUR: 1, USD: 1.0695, IDR: 19709.66, SGD: 1.3894, MYR: 4.4481, JPY: 173.21, CNY: 7.1433, AUD: 1.6412, KRW: 1427.52, GBP: 0.83718 },
};

async function open(page: Page, path = '/tools/currency-converter/', fx: 'ok' | 'down' = 'ok') {
  await page.route('**/api/fx', route => fx === 'ok'
    ? route.fulfill({ json: ECB, headers: { 'cache-control': 'no-store' } })
    : route.fulfill({ status: 502, json: { error: 'down' } }));
  await page.goto(path);
  await waitForHydration(page.getByRole('textbox').first());
}

test('converts 1 USD to rupiah with the ECB date and swaps', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('fx-result')).toHaveText(/^Rp\s?18,429$/);
  await expect(page.getByTestId('fx-status')).toContainText('European Central Bank (ECB), 24 December 2026');
  await page.getByLabel('Amount', { exact: true }).fill('250');
  await expect(page.getByTestId('fx-result')).toHaveText(/^Rp\s?4,607,214$/);
  await page.getByRole('button', { name: 'Swap currencies' }).click();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('IDR');
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('USD');
  await expect(page.getByTestId('fx-result')).toHaveText('$0.0136');
});

test('lists the ten common currencies, SAR from the USD peg', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('fx-quick').locator('tbody tr')).toHaveCount(10);
  await expect(page.getByText('official peg of 3.75 riyal per US dollar')).toBeVisible();
  await page.getByRole('button', { name: '1 SGD' }).click();
  await expect(page.getByLabel('From', { exact: true })).toHaveValue('SGD');
  await expect(page.getByTestId('fx-unit')).toContainText('1 SGD = Rp');
});

test('falls back to the rates saved on this device when offline', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('fx-result')).toBeVisible();
  await page.unroute('**/api/fx');
  await page.route('**/api/fx', route => route.abort());
  await page.reload();
  await waitForHydration(page.getByRole('textbox').first());
  await expect(page.getByTestId('fx-status')).toContainText('last rates saved on this device');
  await expect(page.getByTestId('fx-result')).toHaveText(/^Rp\s?18,429$/);
});

test('says so when there are no rates at all', async ({ page }) => {
  await open(page, '/tools/currency-converter/', 'down');
  await expect(page.getByRole('alert')).toContainText('Rates could not be loaded');
});

test('the Indonesian page answers "1 dolar berapa rupiah" in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/currency-converter/');
  await expect(page.getByTestId('fx-result')).toHaveText(/^Rp\s?18\.429$/);
  await expect(page.getByTestId('fx-status')).toContainText('Kurs referensi dari Bank Sentral Eropa (ECB), 24 Desember 2026');
  await expect(page.getByText('1 dolar berapa rupiah hari ini?').first()).toBeVisible();
});
