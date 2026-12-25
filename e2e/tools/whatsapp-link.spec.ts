import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

// WhatsApp link: number clean-up, encoded message, QR download and HTML button.
async function open(page: Page, path = '/tools/whatsapp-link/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByTestId('phone'));
}

test('a local number and an emoji message become a wa.me link', async ({ page }) => {
  await open(page);
  await page.getByTestId('phone').fill('0812-3456-7890');
  await page.getByLabel('Pre-filled message (optional)').fill('Halo kak 👋 mau pesan & tanya');
  await expect(page.getByTestId('link')).toHaveText('https://wa.me/6281234567890?text=Halo%20kak%20%F0%9F%91%8B%20mau%20pesan%20%26%20tanya');
  await expect(page.getByTestId('number')).toHaveText('+6281234567890');
  await expect(page.getByRole('link', { name: 'Open in WhatsApp' })).toHaveAttribute('href', /^https:\/\/wa\.me\/6281234567890\?text=/);
  await expect(page.getByTestId('html')).toContainText('href="https://wa.me/6281234567890?text=');
  await page.getByLabel('Button text').fill('Pesan sekarang');
  await expect(page.getByTestId('html')).toContainText('>Pesan sekarang</a>');
});

test('another country and plain-word errors', async ({ page }) => {
  await open(page);
  await page.getByLabel('Country code').selectOption('60');
  await page.getByTestId('phone').fill('012-345 6789');
  await expect(page.getByTestId('link')).toHaveText('https://wa.me/60123456789');
  await page.getByTestId('phone').fill('0812');
  await expect(page.getByRole('alert')).toContainText('too short');
  await page.getByTestId('phone').fill('08ab');
  await expect(page.getByRole('alert')).toContainText('only have digits');
});

test('downloads the QR code as a PNG', async ({ page }) => {
  await open(page);
  await page.getByTestId('phone').fill('+62 812 3456 7890');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download QR (PNG)' }).click()]);
  expect(dl.suggestedFilename()).toBe('whatsapp-6281234567890.png');
  const buf = fs.readFileSync(await dl.path());
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/whatsapp-link/');
  await expect(page.getByText('Nomor WhatsApp', { exact: true })).toBeVisible();
  await page.getByTestId('phone').fill('021 555 1234');
  await expect(page.getByTestId('not-mobile')).toContainText('bukan HP');
  await expect(page.getByRole('button', { name: 'Salin link' })).toBeVisible();
});
