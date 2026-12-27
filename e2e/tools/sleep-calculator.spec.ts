import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Sleep cycles: bedtime, wake time, "now" on a fixed clock, ages and an empty time.
async function open(page: Page, path = '/tools/sleep-calculator/') {
  await page.goto(path);
  await waitForHydration(page.locator('input[type="time"]').first());
}

test('gives bedtimes for a wake-up time', async ({ page }) => {
  await open(page);
  await page.getByLabel('Wake-up time').fill('06:00');
  const five = page.locator('[data-cycles="5"]');
  await expect(five).toContainText('10:15 PM the day before');
  await expect(five).toContainText('7.5 hours asleep');
  await expect(five).toContainText('Recommended');
  await expect(page.locator('[data-cycles="4"]')).toContainText('Too short');
  await page.getByRole('combobox', { name: 'Age', exact: true }).selectOption('teen');
  await expect(five).toContainText('Too short');
  await page.getByRole('combobox', { name: 'Age', exact: true }).selectOption('toddler');
  await expect(page.getByTestId('young')).toContainText('11 to 14 hours in 24 hours');
  await page.getByRole('combobox', { name: 'Age', exact: true }).selectOption('adult');
  await page.getByLabel('Wake-up time').fill('');
  await expect(page.getByRole('alert')).toContainText('Choose a time');
});

test('counts forward from now', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 5, 1, 23, 30));
  await open(page);
  await page.getByRole('button', { name: 'I go to bed now' }).click();
  await expect(page.getByTestId('now')).toHaveText('It is 11:30 PM now.');
  await expect(page.locator('[data-cycles="5"]')).toContainText('7:15 AM next day');
});

test('halaman Indonesia', async ({ page }) => {
  await open(page, '/id/tools/sleep-calculator/');
  await page.getByRole('button', { name: 'Tidur jam' }).click();
  await page.getByLabel('Jam tidur', { exact: true }).fill('22:00');
  await expect(page.locator('[data-cycles="6"]')).toContainText('07.15 besok');
  await expect(page.locator('[data-cycles="5"]')).toContainText('Tidur 7,5 jam · 5 siklus');
  await page.getByText('Lanjutan', { exact: true }).click();
  await page.getByLabel('Menit sampai tertidur').selectOption('30');
  await expect(page.locator('[data-cycles="5"]')).toContainText('06.00');
  await expect(page.getByTestId('note')).toContainText('bukan nasihat medis');
});
