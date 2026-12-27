import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Pace: each of the three unknowns, splits, predictions, miles and bad input.
const box = (page: Page, name: string | RegExp) => page.getByRole('textbox', { name });
async function open(page: Page, path = '/tools/pace-calculator/') {
  await page.goto(path);
  await waitForHydration(page.locator('input[inputmode="decimal"]').first());
}

test('finds the finish time, with splits and predictions', async ({ page }) => {
  await open(page);
  await page.getByRole('combobox', { name: 'Race' }).selectOption('half');
  await box(page, 'Pace per km').fill('5:00');
  await expect(page.getByTestId('result')).toContainText('1:45:29');
  await expect(page.getByTestId('speed')).toContainText('12 km/h7.5 mph');
  await page.getByLabel('Every').selectOption('5');
  await expect(page.getByTestId('splits').locator('tbody tr')).toHaveCount(5);
  await expect(page.getByTestId('splits').locator('tbody tr').last()).toContainText('Finish (21.1 km)5:291:45:29');
  await page.getByLabel('Plan').selectOption('4');
  await expect(page.getByTestId('splits').locator('tbody tr').last()).toContainText('1:45:29');
  await expect(page.getByTestId('splits').locator('tbody tr').first()).toContainText('25:29');
  await expect(page.locator('[data-race="half"]')).toContainText('this run');
});

test('finds the pace and predicts from it, also in miles', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Pace', exact: true }).click();
  await page.getByRole('combobox', { name: 'Race' }).selectOption('5k');
  await box(page, 'Time').fill('20:00');
  await expect(page.getByTestId('result')).toContainText('4:00 /km');
  await expect(page.locator('[data-race="10k"]')).toContainText('41:42');
  await page.getByRole('combobox', { name: 'Race' }).selectOption('full');
  await box(page, 'Time').fill('4:00:00');
  await page.getByRole('button', { name: 'Miles' }).click();
  await expect(page.getByTestId('result')).toContainText('9:09 /mi');
  await expect(box(page, 'Distance')).toHaveValue('26.2188');
  await box(page, 'Time').fill('4:75:00');
  await expect(page.getByRole('alert')).toContainText('Enter a time such as');
});

test('halaman Indonesia mencari jarak', async ({ page }) => {
  await open(page, '/id/tools/pace-calculator/');
  await box(page, 'Jarak').fill('7,5');
  await expect(page.getByTestId('result')).toContainText('45:00');
  await page.getByRole('button', { name: 'Jarak' }).click();
  await box(page, 'Waktu').fill('28.30');
  await box(page, 'Pace per km').fill('6:00');
  await expect(page.getByTestId('result')).toContainText('4,75 km');
  await box(page, 'Pace per km').fill('0');
  await expect(page.getByRole('alert')).toContainText('Isi pace seperti 5:30');
});
