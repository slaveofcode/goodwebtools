import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Username ideas from words and from a name, and random person names.
async function open(page: Page, path = '/tools/username-generator/', label = 'How many') {
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('makes usernames that follow the settings', async ({ page }) => {
  await open(page);
  const names = page.getByTestId('name');
  await expect(names).toHaveCount(12);
  await page.getByLabel('Between words').selectOption('_');
  await page.getByLabel('Digits at the end').selectOption('3');
  await page.getByLabel('Must contain (optional)').fill('Kopi');
  await expect.poll(async () => (await names.allTextContents()).every(n => /kopi/.test(n) && /_[a-z]+\d{3}$/.test(n) && n.length <= 20)).toBe(true);
  const before = await names.allTextContents();
  await page.getByRole('button', { name: 'Make new ones' }).click();
  await expect.poll(() => names.allTextContents()).not.toEqual(before);
  await page.getByLabel('Longest length').selectOption('10');
  await expect(page.getByText('Only a few names fit')).toBeVisible();
});

test('turns a name into usernames and shows where they fit', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'From my name' }).click();
  await expect(page.getByText('Type a name with at least one letter.')).toBeVisible();
  await page.getByLabel('Your name').fill('Citra Lestari');
  const dotted = page.getByTestId('names').locator('li', { hasText: 'citra.lestari' }).first();
  await expect(dotted).toContainText('Fits: Instagram, TikTok, YouTube, Discord');
});

test('the Indonesian page makes Indonesian person names', async ({ page }) => {
  await open(page, '/id/tools/username-generator/', 'Jumlah');
  await page.getByRole('button', { name: 'Nama orang acak' }).click();
  await page.getByLabel('Jumlah').selectOption('50');
  await expect(page.getByTestId('name')).toHaveCount(50);
  await expect(page.getByTestId('name').first()).toHaveText(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  await expect(page.getByText('hanyalah kebetulan').first()).toBeVisible();
});
