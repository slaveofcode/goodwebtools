import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Morse code: both directions, sound, light and the WAV file.
async function open(page: Page, path = '/tools/morse-code/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByTestId('chart').locator('xpath=ancestor::astro-island').locator('textarea').first());
}

test('translates both ways and names what has no code', async ({ page }) => {
  await open(page);
  const input = page.getByLabel('Text', { exact: true });
  await input.fill('Hello World');
  await expect(page.getByTestId('output')).toHaveValue('.... . .-.. .-.. --- / .-- --- .-. .-.. -..');
  await input.fill('a#');
  await expect(page.getByRole('alert')).toContainText('No Morse code exists for: #');
  await input.fill('Hello');
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.getByTestId('output')).toHaveValue('HELLO');
  await page.getByLabel('Morse code', { exact: true }).fill('... ......... ');
  await expect(page.getByRole('alert')).toContainText('.........');
});

test('plays with the light and stops by itself', async ({ page }) => {
  await open(page);
  await page.getByLabel('Text', { exact: true }).fill('T E');
  await page.getByLabel('Flash the light on screen').check();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByTestId('light')).toHaveAttribute('data-on', 'true');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  await expect(page.getByTestId('light')).toHaveAttribute('data-on', 'false');
});

test('downloads a WAV file with the right length', async ({ page }) => {
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download WAV' }).click()]);
  expect(dl.suggestedFilename()).toBe('morse-code.wav');
  const b = readFileSync((await dl.path())!);
  expect(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12)).toBe('RIFFWAVE');
  // SOS is 27 units of 80 ms at 15 words per minute, 16-bit at 22 050 Hz.
  expect(b.readUInt32LE(40)).toBe(Math.round(27 * 0.08 * 22050) * 2);
  await page.getByLabel('Text', { exact: true }).fill('0'.repeat(700));
  await expect(page.getByRole('alert')).toContainText('more than 10 minutes');
  await expect(page.getByRole('button', { name: 'Download WAV' })).toBeDisabled();
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/morse-code/');
  await page.getByLabel('Teks', { exact: true }).fill('Halo');
  await expect(page.getByTestId('output')).toHaveValue('.... .- .-.. ---');
  await expect(page.getByRole('button', { name: 'Unduh WAV' })).toBeVisible();
});
