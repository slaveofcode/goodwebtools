import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Meta tags with previews, robots.txt and sitemap.xml.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function open(page: Page, path = '/tools/meta-tag-generator/', label = 'Page title') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.route('https://toko.example.com/**', r => (r.request().url().endsWith('ok.png') ? r.fulfill({ body: PNG, contentType: 'image/png' }) : r.abort()));
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('writes tags, previews them and keeps the draft', async ({ page }) => {
  await open(page);
  await page.getByLabel('Page title').fill('Kopi & Teh');
  await page.getByLabel('Description').fill('Fresh every day.');
  await page.getByLabel('Page address (URL)').fill('https://toko.example.com/kopi');
  await page.getByLabel('Share image address').fill('toko.example.com/ok.png');
  await expect(page.getByTestId('issues')).toContainText('The image address must be complete');
  await page.getByLabel('Share image address').fill('https://toko.example.com/ok.png');
  await expect(page.getByTestId('issues')).toBeHidden();
  await expect(page.getByTestId('html')).toContainText('<title>Kopi &amp; Teh</title>');
  await expect(page.getByTestId('google')).toContainText('https://toko.example.com › kopi');
  await expect(page.getByTestId('whatsapp').locator('img')).toBeVisible();
  await page.getByLabel('Share image address').fill('https://toko.example.com/gone.png');
  await expect(page.getByTestId('x')).toContainText('Image did not load');
  await page.reload();
  await expect(page.getByLabel('Page title')).toHaveValue('Kopi & Teh');
});

test('makes robots.txt', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'robots.txt' }).click();
  await page.getByRole('button', { name: 'All but some folders' }).click();
  await page.getByLabel('Folders to skip, one per line').fill('/private/');
  await page.getByLabel('Ask AI crawlers to stay away').check();
  await page.getByLabel('Sitemap address (optional)').fill('sitemap.xml');
  await expect(page.getByRole('alert')).toContainText('must be complete');
  await page.getByLabel('Sitemap address (optional)').fill('https://a.example/sitemap.xml');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('robots').getByRole('button', { name: 'Download' }).click()]);
  expect(dl.suggestedFilename()).toBe('robots.txt');
  expect(readFileSync((await dl.path())!, 'utf8')).toMatch(/^User-agent: \*\nDisallow: \/private\/\n\nUser-agent: GPTBot\n[\s\S]+Disallow: \/\n\nSitemap: https:\/\/a\.example\/sitemap\.xml\n$/);
});

test('makes a sitemap and names bad lines (Indonesian)', async ({ page }) => {
  await open(page, '/id/tools/meta-tag-generator/', 'Judul halaman');
  await page.getByRole('button', { name: 'sitemap.xml' }).click();
  await page.getByLabel('Alamat halaman, satu per baris').fill('https://a.example/\nhalo\nhttps://a.example/b?x=1&y=2');
  await page.getByLabel('Terakhir diubah (opsional, untuk semua)').fill('2027-01-05');
  await expect(page.getByRole('alert')).toContainText('Bukan alamat lengkap, dilewati: halo');
  await expect(page.getByTestId('sitemap')).toContainText('2 alamat');
  await expect(page.getByTestId('sitemap')).toContainText('<loc>https://a.example/b?x=1&amp;y=2</loc>');
});
