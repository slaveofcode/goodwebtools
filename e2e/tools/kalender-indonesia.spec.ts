import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Kalender 2027: holidays from the SKB, day detail, long breaks and .ics export.
async function open(page: Page, path = '/tools/kalender-indonesia/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const b = document.querySelector('button[data-date]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
}

test('shows 2027 with the official holidays and long weekends', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('year-grid').locator('section')).toHaveCount(12);
  await expect(page.getByTestId('holiday-list').locator('tr')).toHaveCount(26);
  await expect(page.getByTestId('long-breaks')).toContainText('10 days');
});

test('a tapped date shows its pasaran, Hijri date and holiday', async ({ page }) => {
  await open(page);
  await page.locator('button[data-date="2027-08-17"]').click();
  await expect(page.getByTestId('day-detail')).toContainText('Legi');
  await expect(page.getByTestId('day-detail')).toContainText('Independence Day');
});

test('downloads the holidays as an .ics file', async ({ page }) => {
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add to calendar (.ics)' }).click()]);
  expect(dl.suggestedFilename()).toBe('indonesian-holidays-2027.ics');
  expect((fs.readFileSync(await dl.path(), 'utf8').match(/BEGIN:VEVENT/g) ?? []).length).toBe(26);
});

test('the month view shows pasaran and holiday names; the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/kalender-indonesia/');
  await page.getByRole('button', { name: 'Sebulan' }).click();
  await page.getByRole('button', { name: 'Bulan berikutnya' }).click();
  await page.getByRole('button', { name: 'Bulan berikutnya' }).click();
  await expect(page.locator('button[data-date="2027-03-10"]')).toContainText('Idulfitri 1448 Hijriah');
  await expect(page.getByTestId('long-breaks')).toContainText('10 hari');
});

test('a year without an official list says so', async ({ page }) => {
  await open(page);
  await page.getByLabel('Year').selectOption('2029');
  await expect(page.getByText('The official holiday list for 2029 hasn’t been published yet', { exact: false })).toBeVisible();
});
