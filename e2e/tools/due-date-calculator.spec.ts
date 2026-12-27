import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Due date: all four starting points, today's age on a fixed clock, and bad input.
async function open(page: Page, path = '/tools/due-date-calculator/', now = '2026-03-15T05:00:00Z') {
  await page.clock.setFixedTime(new Date(now));
  await page.goto(path);
  await waitForHydration(page.locator('input[type="date"]').first());
}

test('works from the last period and shows where you are today', async ({ page }) => {
  await open(page);
  await page.getByLabel('First day of your last period').fill('2026-01-01');
  await expect(page.getByTestId('due')).toContainText(/Thu,? 8 Oct 2026/);
  await expect(page.getByTestId('age')).toContainText('10 weeks 3 days');
  await expect(page.getByTestId('age')).toContainText('First trimester');
  await expect(page.getByTestId('left')).toContainText('207 days');
  await expect(page.locator('[data-milestone="dating"]')).toContainText('Now');
  await page.getByLabel('Usual cycle length').fill('35');
  await expect(page.getByTestId('due')).toContainText('15 Oct 2026');
  await page.getByLabel('Usual cycle length').fill('abc');
  await expect(page.getByRole('alert')).toContainText('between 20 and 45');
  await expect(page.getByTestId('due')).toBeHidden();
});

test('works from conception, a transfer and a scan', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Conception' }).click();
  await page.getByLabel('Date of conception').fill('2026-01-15');
  await expect(page.getByTestId('due')).toContainText('8 Oct 2026');
  await page.getByRole('button', { name: 'IVF transfer' }).click();
  await page.getByLabel('Transfer date').fill('2026-01-20');
  await expect(page.getByTestId('due')).toContainText('8 Oct 2026');
  await page.getByRole('button', { name: 'Ultrasound' }).click();
  await page.getByLabel('Date of the scan').fill('2026-03-12');
  await page.getByLabel('Weeks', { exact: true }).fill('11');
  await expect(page.getByTestId('due')).toContainText('1 Oct 2026');
  await page.getByLabel('First day of your last period (optional)').fill('2026-01-01');
  await expect(page.getByTestId('redate')).toContainText('differ by 7 days');
  await expect(page.getByTestId('due')).toContainText('8 Oct 2026');
  await page.getByLabel('Days', { exact: true }).fill('1');
  await expect(page.getByTestId('redate')).toContainText('more than the 7 days');
  await expect(page.getByTestId('due')).toContainText(/30 Sept? 2026/);
});

test('halaman Indonesia', async ({ page }) => {
  await open(page, '/id/tools/due-date-calculator/', '2026-10-10T05:00:00Z');
  await page.getByLabel('Hari pertama haid terakhir (HPHT)').fill('2026-01-01');
  await expect(page.getByTestId('due')).toContainText(/Kam,? 8 Okt 2026/);
  await expect(page.getByTestId('left')).toContainText('Lewat 2 hari');
  await expect(page.getByTestId('caution')).toContainText('bukan nasihat medis');
  await page.getByLabel('Hari pertama haid terakhir (HPHT)').fill('');
  await expect(page.getByRole('alert')).toContainText('Pilih tanggal');
});
