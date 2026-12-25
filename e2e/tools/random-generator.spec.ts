import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Random generator: numbers (unique, sorted), dice totals, coin counts and history.
async function open(page: Page, path = '/tools/random-generator/') {
  await page.goto(path);
  await waitForHydration(page.getByRole('tab').first());
}

test('draws unique sorted numbers inside the range', async ({ page }) => {
  await open(page);
  await page.getByLabel('From', { exact: true }).fill('1');
  await page.getByLabel('To', { exact: true }).fill('10');
  await page.getByLabel('How many').fill('10');
  await page.getByLabel('Sort from low to high').check();
  await page.getByRole('button', { name: 'Generate' }).click();
  await expect(page.getByTestId('numbers')).toHaveText('12345678910');
  await page.getByLabel('How many').fill('11');
  await page.getByRole('button', { name: 'Generate' }).click();
  await expect(page.getByRole('alert')).toContainText('not enough different numbers');
});

test('rolls dice and totals them, flips coins and keeps a history', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Dice' }).click();
  await page.getByLabel('Number of dice').selectOption('3');
  await page.getByLabel('Kind of die').selectOption('20');
  await page.getByRole('button', { name: 'Roll' }).click();
  const faces = (await page.getByTestId('dice').locator('span').allTextContents()).map(Number);
  expect(faces).toHaveLength(3);
  expect(faces.every(n => n >= 1 && n <= 20)).toBe(true);
  await expect(page.getByTestId('dice-total')).toHaveText(String(faces.reduce((a, b) => a + b, 0)));

  await page.getByRole('tab', { name: 'Coin flip' }).click();
  await page.getByLabel('Number of coins').fill('50');
  await page.getByRole('button', { name: 'Flip' }).click();
  const heads = Number(await page.getByTestId('heads').textContent());
  const tails = Number(await page.getByTestId('tails').textContent());
  expect(heads + tails).toBe(50);
  await expect(page.getByTestId('history').locator('li')).toHaveCount(2);
  await page.reload();
  await waitForHydration(page.getByRole('tab').first());
  await expect(page.getByTestId('history').locator('li')).toHaveCount(2);
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/random-generator/');
  await page.getByRole('tab', { name: 'Lempar koin' }).click();
  await page.getByRole('button', { name: 'Lempar' }).click();
  await expect(page.getByText('Gambar', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Hasil terakhir', { exact: true })).toBeVisible();
});
