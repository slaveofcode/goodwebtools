import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Text ↔ binary/hex/octal/decimal and the letter ciphers.
async function open(page: Page, path = '/tools/text-to-binary/', label = 'Text') {
  await page.goto(path);
  await waitForHydration(page.getByLabel(label, { exact: true }));
}

test('shows every base at once and reads binary back', async ({ page }) => {
  await open(page);
  await page.getByLabel('Text', { exact: true }).fill('Hé');
  await expect(page.getByTestId('out-2')).toHaveText('01001000 11000011 10101001');
  await expect(page.getByTestId('out-16')).toHaveText('48 c3 a9');
  await expect(page.getByTestId('out-8')).toHaveText('110 303 251');
  await expect(page.getByTestId('out-10')).toHaveText('72 195 169');
  await page.getByLabel('Between bytes').selectOption('');
  await expect(page.getByTestId('out-16')).toHaveText('48c3a9');

  await page.getByRole('button', { name: 'Binary / Hex → Text' }).click();
  await page.getByLabel('Code', { exact: true }).fill('0100100001101001');
  await expect(page.getByTestId('decoded')).toHaveText('Hi');
  await page.getByLabel('Code', { exact: true }).fill('48 69');
  await expect(page.getByRole('alert')).toContainText('is not binary');
  await page.getByRole('button', { name: 'Hexadecimal' }).click();
  await expect(page.getByTestId('decoded')).toHaveText('Hi');
});

test('encrypts, decrypts and lists the Caesar shifts', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ciphers' }).click();
  await page.getByLabel('Text', { exact: true }).fill('Khoor');
  await page.getByRole('button', { name: 'Decrypt' }).click();
  await expect(page.getByTestId('cipher')).toHaveText('Hello');
  await page.locator('summary', { hasText: 'All 25 possibilities' }).click();
  await expect(page.getByTestId('all-shifts').locator('li')).toHaveCount(25);
  await page.getByRole('button', { name: 'Vigenère' }).click();
  await expect(page.getByText('Type a key word')).toBeVisible();
  await page.getByRole('button', { name: 'Encrypt' }).click();
  await page.getByLabel('Text', { exact: true }).fill('ATTACKATDAWN');
  await page.getByLabel('Key word').fill('lemon');
  await expect(page.getByTestId('cipher')).toHaveText('LXFOPVEFRNHR');
  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.getByTestId('cipher')).toHaveText('ATTACKATDAWN');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/text-to-binary/', 'Teks');
  await expect(page.getByRole('heading', { name: 'Heksadesimal' })).toBeVisible();
  await page.getByRole('button', { name: 'Biner / Hex → Teks' }).click();
  await page.getByLabel('Kode', { exact: true }).fill('123');
  await expect(page.getByRole('alert')).toContainText('bukan biner');
});
