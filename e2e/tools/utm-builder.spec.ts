import { readFileSync } from 'node:fs';
import jsQR from 'jsqr';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// UTM links in bulk, saved settings, CSV and a QR code that really reads back.
async function open(page: Page, path = '/tools/utm-builder/', label = 'Page addresses, one per line') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('makes a link for every page and channel, and a CSV', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Add a page address and at least one channel')).toBeVisible();
  await page.getByLabel('Page addresses, one per line').fill('toko.example.com/a?id=7#beli\nhttps://toko.example.com/b\nrusak');
  await expect(page.getByRole('alert')).toContainText('left out: rusak');
  await page.getByRole('button', { name: '+ WhatsApp' }).click();
  await page.getByLabel('Campaign name').fill('Promo Akhir Tahun');
  await expect(page.getByTestId('count')).toHaveText('4 links');
  await expect(page.getByTestId('link').first()).toHaveText('https://toko.example.com/a?id=7&utm_source=instagram&utm_medium=social&utm_campaign=promo_akhir_tahun#beli');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(readFileSync((await dl.path())!, 'utf8').trim().split('\r\n')).toHaveLength(5);
});

test('takes over old tags and saves the settings on the device', async ({ page }) => {
  await open(page);
  await page.getByLabel('Page addresses, one per line').fill('https://a.example/?utm_source=x&utm_medium=social&utm_campaign=lama');
  await page.getByRole('button', { name: 'Use its tags' }).click();
  await expect(page.getByTestId('link')).toHaveText('https://a.example/?utm_source=x&utm_medium=social&utm_campaign=lama');
  await page.getByLabel('Name for these settings').fill('Toko');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.reload();
  await waitForHydration(page.getByLabel('Campaign name'));
  await expect(page.getByLabel('Campaign name')).toHaveValue('');
  await page.getByRole('button', { name: 'Toko', exact: true }).click();
  await expect(page.getByLabel('Campaign name')).toHaveValue('lama');
  await page.getByRole('button', { name: 'Remove Toko' }).click();
  await expect(page.getByTestId('presets').locator('li')).toHaveCount(0);
});

test('the QR code holds the link (Indonesian)', async ({ page }) => {
  await open(page, '/id/tools/utm-builder/', 'Alamat halaman, satu per baris');
  await page.getByLabel('Alamat halaman, satu per baris').fill('a.example/menu');
  await page.getByLabel('Nama kampanye').fill('menu');
  await page.getByTestId('links').getByRole('button', { name: 'QR' }).click();
  await expect(page.getByRole('button', { name: 'Unduh PNG' })).toBeVisible();
  const shot = await page.getByTestId('qr').evaluate((img: HTMLImageElement) => {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d')!; g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height); return { w: d.width, h: d.height, data: Array.from(d.data) };
  });
  expect(jsQR(new Uint8ClampedArray(shot.data), shot.w, shot.h)?.data).toBe('https://a.example/menu?utm_source=instagram&utm_medium=social&utm_campaign=menu');
});
