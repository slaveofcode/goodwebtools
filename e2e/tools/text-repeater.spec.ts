import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Text repeater and the blank characters.
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function open(page: Page, path = '/tools/text-repeater/', label = 'How many times') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('repeats with separators and numbers, and downloads', async ({ page }) => {
  await open(page);
  await page.getByLabel('Text or emoji to repeat').fill('hey');
  await page.getByLabel('How many times').fill('3');
  await page.getByLabel('Between copies').selectOption('comma');
  await expect(page.getByTestId('result')).toHaveText('hey, hey, hey');
  await page.getByLabel('Number each copy').check();
  await page.getByLabel('Between copies').selectOption('line');
  await expect(page.getByTestId('count')).toHaveText('20 characters');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  expect(readFileSync((await dl.path())!, 'utf8')).toBe('1. hey\n2. hey\n3. hey');
});

test('refuses too much and bad counts', async ({ page }) => {
  await open(page);
  await page.getByLabel('How many times').fill('99999999999');
  await expect(page.getByRole('alert')).toContainText('The limit is 1,000,000');
  for (const v of ['0', '', '-5', 'abc']) {
    await page.getByLabel('How many times').fill(v);
    await expect(page.getByRole('alert')).toContainText('from 1 up');
  }
});

test('copies a blank character and finds it again', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Blank characters' }).click();
  await page.getByLabel('How many to copy').selectOption('5');
  await page.locator('[data-code="U+3164"]').getByRole('button').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('\u3164'.repeat(5));
  await page.getByLabel('Find hidden characters').fill('a\u3164b\u200Bc');
  await expect(page.getByTestId('hidden')).toHaveText('Found: Hangul Filler U+3164 × 1, Zero Width Space U+200B × 1');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/text-repeater/', 'Berapa kali');
  await page.getByLabel('Berapa kali').fill('2');
  await expect(page.getByTestId('result')).toHaveText('Maaf ya 🙏\nMaaf ya 🙏');
});
