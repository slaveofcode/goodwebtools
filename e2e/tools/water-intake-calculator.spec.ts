import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Water intake: the sum, glasses, schedule, AKG reference and bad input.
async function open(page: Page, path = '/tools/water-intake-calculator/') {
  await page.goto(path);
  await waitForHydration(page.locator('input[inputmode="decimal"]').first());
}

const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

test('adds up weight, exercise and heat', async ({ page }) => {
  await open(page);
  await box(page, 'Weight').fill('70');
  await box(page, 'Exercise a day').fill('60');
  await page.getByLabel('Your day is').selectOption('hot');
  await expect(page.getByTestId('breakdown')).toContainText('+ 2,450 ml');
  await expect(page.getByTestId('breakdown')).toContainText('+ 800 ml');
  await expect(page.getByTestId('breakdown')).toContainText('3,260 ml');
  await expect(page.getByTestId('drink')).toContainText('3.3 L = 13 glasses');
  await expect(page.getByTestId('akg')).toContainText('2,500 ml');
  await expect(page.getByTestId('plan').locator('li')).toHaveCount(13);
  await expect(page.getByTestId('plan').locator('li').last()).toHaveText('20:00');
  await page.getByLabel('Glass size').selectOption('custom');
  await box(page, 'Size').fill('0');
  await expect(page.getByRole('alert')).toContainText('glass size');
});

test('children use the reference table and bad values are explained', async ({ page }) => {
  await open(page);
  await box(page, 'Age').fill('8');
  await expect(box(page, 'Weight')).toBeHidden();
  await expect(page.getByTestId('breakdown')).toContainText('AKG figure for this age+ 1,650 ml');
  await box(page, 'Age').fill('');
  await expect(page.getByRole('alert')).toContainText('age from 1 to 120');
  await box(page, 'Age').fill('40');
  await box(page, 'Weight').fill('99999');
  await expect(page.getByRole('alert')).toContainText('adult weight');
});

test('halaman Indonesia untuk ibu menyusui', async ({ page }) => {
  await open(page, '/id/tools/water-intake-calculator/');
  await page.getByRole('button', { name: 'Wanita' }).click();
  await box(page, 'Berat badan').fill('55,5');
  await page.getByLabel('Sedang hamil atau menyusui?').selectOption('nursing6');
  await expect(page.getByTestId('akg')).toContainText('3.150 ml');
  await expect(page.getByTestId('breakdown')).toContainText('1.943 ml');
  await expect(page.getByTestId('plan')).toContainText('06.00');
  await expect(page.getByTestId('caution')).toContainText('bukan nasihat medis');
});
