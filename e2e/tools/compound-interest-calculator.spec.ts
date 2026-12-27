import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { waitForHydration } from '../hydration';

// Compound interest: growth with chart and CSV, goals, deposito with final tax.
async function open(page: Page, path = '/tools/compound-interest-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('plan').locator('input').first());
}

test('grows a balance, reads the chart and saves the table', async ({ page }) => {
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await open(page);
  await page.getByLabel('Currency').selectOption('USD');
  await page.getByLabel('Starting amount').fill('10000');
  await page.getByLabel('Deposit every month').fill('0');
  await page.getByLabel('Return per year').fill('5');
  await expect(page.getByTestId('result')).toHaveText('$16,470.09');
  await expect(page.getByTestId('interest')).toHaveText('$6,470.09');
  await page.getByTestId('chart').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('tip')).toContainText('Yr 1: $10,511.62');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  const text = await readFile((await dl.path())!, 'utf8');
  expect(text.trim().split('\r\n')).toHaveLength(12);
  expect(text).toContain('10,10000,6470.09,16470.09');
  await page.getByLabel('Years', { exact: true }).fill('0');
  await expect(page.getByRole('alert')).toContainText('1 month');
});

test('solves a goal for the deposit and the time', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Reach a goal' }).click();
  await page.getByRole('textbox', { name: /^Goal/ }).fill('12000000');
  await page.getByLabel('Starting amount').fill('0');
  await page.getByLabel('Return per year').fill('0');
  await page.getByLabel('Years', { exact: true }).fill('1');
  await expect(page.getByTestId('result')).toHaveText('Rp1.000.000');
  await page.getByLabel('What do you want to know?').selectOption('years');
  await page.getByLabel('Deposit every month').fill('800000');
  await expect(page.getByTestId('result')).toHaveText('1 year 3 months');
  await page.getByLabel('Deposit every month').fill('');
  await expect(page.getByRole('alert')).toContainText('starting amount');
});

test('the Indonesian page calculates a deposito with 20% tax', async ({ page }) => {
  await open(page, '/id/tools/compound-interest-calculator/');
  await page.getByRole('tab', { name: 'Deposito' }).click();
  await page.getByLabel('Nominal deposito').fill('10000000');
  await page.getByLabel('Berapa kali tenor').fill('1');
  await page.getByRole('combobox', { name: /^Tenor/ }).selectOption('12');
  await expect(page.getByTestId('result')).toHaveText('Rp320.000');
  await expect(page.getByTestId('tax')).toHaveText('Rp80.000');
  await page.getByLabel('Nominal deposito').fill('7500000');
  await expect(page.getByTestId('tax')).toHaveText('Rp0');
  await page.getByLabel('Total tabungan dan deposito').check();
  await expect(page.getByTestId('tax')).toHaveText('Rp60.000');
});
