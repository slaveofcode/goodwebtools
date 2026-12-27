import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Body fat and ideal weight: known answers, unit switching and impossible measurements.
async function open(page: Page, path = '/tools/body-fat-calculator/') {
  await page.goto(path);
  await waitForHydration(page.locator('input[inputmode="decimal"]').first());
}

test('gives body fat, waist ratio and ideal weights for a man', async ({ page }) => {
  await open(page);
  await page.getByLabel('Height').fill('178');
  await page.getByLabel('Neck').fill('38');
  await page.getByLabel('Waist').fill('85');
  await expect(page.getByTestId('fat')).toContainText('16.4% Fitness');
  await expect(page.getByTestId('whtr')).toContainText('0.47 Healthy');
  await page.getByLabel('Height').fill('170');
  await expect(page.getByTestId('formulas')).toContainText('63 kg');
  await expect(page.getByTestId('formulas')).toContainText('65.9 kg');
  await expect(page.locator('[data-set="asia"]')).toContainText('53.5 kg – 66.2 kg');
  await page.getByLabel('Neck').fill('95');
  await expect(page.getByRole('alert')).toContainText('do not fit together');
  await page.getByLabel('Height').fill('0');
  await expect(page.getByRole('alert')).toContainText('Enter a height');
});

test('switching units keeps the same person', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Female' }).click();
  await page.getByLabel('Height').fill('165');
  await page.getByLabel('Neck').fill('33');
  await page.getByLabel('Waist').fill('75');
  await page.getByLabel('Hips').fill('100');
  await expect(page.getByTestId('fat')).toContainText('29.4%');
  await page.getByRole('button', { name: /Imperial/ }).click();
  await expect(page.getByLabel('Height (ft)')).toHaveValue('5');
  await expect(page.getByLabel('Neck')).toHaveValue('12.99');
  await expect(page.getByTestId('fat')).toContainText('29.4%');
  await page.getByLabel('Waist').pressSequentially('.5');
  await page.getByLabel('Waist').fill('');
  await page.getByLabel('Waist').pressSequentially('32.5');
  await expect(page.getByLabel('Waist')).toHaveValue('32.5');
});

test('halaman Indonesia menerima koma', async ({ page }) => {
  await open(page, '/id/tools/body-fat-calculator/');
  await page.getByRole('button', { name: 'Wanita' }).click();
  await page.getByLabel('Tinggi badan').fill('150');
  await page.getByLabel('Lingkar perut').fill('80,5');
  await expect(page.getByTestId('whtr')).toContainText('0,53 Risiko kesehatan meningkat');
  await expect(page.getByTestId('whtr')).toContainText('di atas 80 cm');
  await expect(page.getByTestId('formulas')).toContainText('42,5 kg');
  await expect(page.getByTestId('formulas')).toContainText('Hanya berlaku mulai 152,4 cm');
  await expect(page.getByTestId('caution')).toContainText('bukan nasihat medis');
});
