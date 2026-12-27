import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Fertile window: regular and varying cycles, the calendar, carried-forward dates and bad input.
async function open(page: Page, path = '/tools/ovulation-calculator/', now = '2026-06-03T05:00:00Z') {
  await page.clock.setFixedTime(new Date(now));
  await page.goto(path);
  await waitForHydration(page.locator('input[type="date"]').first());
}

test('predicts the fertile days, ovulation and periods', async ({ page }) => {
  await open(page);
  await page.getByLabel('First day of your last period').fill('2026-06-01');
  await expect(page.getByTestId('fertile')).toContainText(/Wed,? 10 Jun – Mon,? 15 Jun/);
  await expect(page.getByTestId('ovulation')).toContainText('In 12 days');
  await expect(page.getByTestId('next-period')).toContainText(/Mon,? 29 Jun/);
  await expect(page.getByTestId('today')).toContainText('day 3 of your cycle');
  await expect(page.getByTestId('cycles').locator('li')).toHaveCount(6);
  await expect(page.locator('[data-day="2026-06-15"]')).toContainText('Ovulation');
  await expect(page.locator('[data-day="2026-06-16"]')).not.toContainText('Fertile');
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByTestId('month')).toHaveText('July 2026');
  await expect(page.locator('[data-day="2026-07-13"]')).toContainText('Ovulation');
  await expect(page.getByTestId('no-birth-control')).toContainText('Do not use this as birth control');
});

test('varying cycles widen the window, and bad input is explained', async ({ page }) => {
  await open(page);
  await page.getByLabel('First day of your last period').fill('2026-06-01');
  await page.getByRole('button', { name: 'It varies' }).click();
  await expect(page.getByTestId('fertile')).toContainText(/Mon,? 8 Jun – Fri,? 19 Jun/);
  await page.getByLabel('Shortest cycle').fill('40');
  await expect(page.getByRole('alert')).toContainText('longer than the longest');
  await page.getByLabel('Shortest cycle').fill('0');
  await expect(page.getByRole('alert')).toContainText('from 20 to 45');
  await page.getByRole('button', { name: 'Regular', exact: true }).click();
  await page.getByLabel('First day of your last period').fill('2026-06-20');
  await expect(page.getByRole('alert')).toContainText('cannot be in the future');
});

test('halaman Indonesia, dengan haid terakhir yang sudah lama', async ({ page }) => {
  await open(page, '/id/tools/ovulation-calculator/', '2026-08-01T05:00:00Z');
  await page.getByLabel('Hari pertama haid terakhir').fill('2026-06-01');
  await expect(page.getByTestId('today')).toContainText('Hari ini hari ke-6 dalam siklus Anda. Haid terakhir Anda sudah lebih dari satu siklus lalu');
  await expect(page.getByTestId('ovulation')).toContainText(/Sen,? 10 Agu/);
  await expect(page.getByTestId('no-birth-control')).toContainText('Jangan pakai hasil ini sebagai KB');
});
