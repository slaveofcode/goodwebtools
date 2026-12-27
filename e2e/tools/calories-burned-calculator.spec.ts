import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Calories burned: one activity, a session, own MET, the table and bad input.
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
async function open(page: Page, path = '/tools/calories-burned-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('entries').locator('select').first());
}

test('adds up a session and a week', async ({ page }) => {
  await open(page);
  await box(page, 'Your weight').fill('70');
  await page.getByTestId('entries').locator('select').first().selectOption('12050');
  await expect(page.getByTestId('total')).toContainText(/32[56] kcal/); // 9.3 × 70 × 0.5 = 325.5
  await box(page, 'Minutes').fill('60');
  await expect(page.getByTestId('total')).toContainText('651 kcal');
  await expect(page.getByTestId('total')).toContainText('581 kcal more than sitting');
  await expect(page.getByTestId('week')).toContainText('1,953 kcal');
  await page.getByRole('button', { name: 'Add an activity' }).click();
  await page.getByTestId('entries').locator('select').nth(1).selectOption('own');
  await box(page, 'MET value').fill('4');
  await expect(page.getByTestId('total')).toContainText('791 kcal');
  await expect(page.getByTestId('time')).toContainText('1 h 30 min');
  await box(page, 'MET value').fill('100');
  await expect(page.getByRole('alert')).toContainText('MET value must be');
  await page.getByRole('button', { name: 'Remove activity 2' }).click();
  await box(page, 'Minutes').fill('5000');
  await expect(page.getByRole('alert')).toContainText('24 hours');
});

test('the table searches and shows the time for a goal, in pounds too', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Pounds' }).click();
  await expect(box(page, 'Your weight')).toHaveValue('143.3');
  await page.getByLabel('Search an activity').fill('badminton');
  await expect(page.getByTestId('table').locator('tbody tr')).toHaveCount(2);
  await box(page, 'Calories to burn').fill('715');
  await expect(page.locator('[data-code="15030"]')).toContainText('120 min');
  await page.getByLabel('Search an activity').fill('zzz');
  await expect(page.getByText('No activity matches')).toBeVisible();
  await box(page, 'Your weight').fill('');
  await expect(page.getByRole('alert')).toContainText('Enter a weight');
});

test('halaman Indonesia', async ({ page }) => {
  await open(page, '/id/tools/calories-burned-calculator/');
  await page.getByTestId('entries').locator('select').first().selectOption('15195');
  await box(page, 'Berat badan Anda').fill('62,5');
  await box(page, 'Menit').fill('60');
  await expect(page.getByTestId('total')).toContainText(/48[78] kkal/); // 7.8 × 62.5 = 487.5
  await page.getByLabel('Cari kegiatan').fill('menyapu');
  await expect(page.locator('[data-code="05010"]')).toContainText('MET 3,3');
  await expect(page.getByTestId('caution')).toContainText('bukan nasihat medis');
});
