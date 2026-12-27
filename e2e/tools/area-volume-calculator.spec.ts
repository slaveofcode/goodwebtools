import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Area and volume: shapes with units, impossible input, land units, material estimates.
async function open(page: Page, path = '/tools/area-volume-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('fields').locator('input').first());
}

test('works out flat shapes and says when a triangle is impossible', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('result')).toHaveText('40 m²');
  await expect(page.getByTestId('perimeter')).toHaveText('26 m');
  await page.getByLabel('Shape').selectOption('triangle3');
  await expect(page.getByTestId('result')).toHaveText('6 m²');
  await page.getByLabel('Side c').fill('20');
  await expect(page.getByRole('alert')).toContainText('cannot form a triangle');
  await page.getByLabel('Side c').fill('');
  await expect(page.getByRole('alert')).toContainText('above 0');
  await page.getByLabel('Shape').selectOption('circle');
  await page.getByLabel('I measured the diameter').check();
  await page.getByLabel('Diameter d').fill('10');
  await expect(page.getByTestId('result')).toHaveText('78.539816 m²');
});

test('a volume goes over to the concrete estimate', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Volume (solids)' }).click();
  await page.getByLabel('Shape').selectOption('cuboid');
  await page.getByLabel('Unit of the measurements').selectOption('cm');
  for (const [k, v] of [['Length l', '200'], ['Width w', '100'], ['Height h', '50']]) await page.getByLabel(k).fill(v);
  await expect(page.getByTestId('result')).toHaveText('1,000,000 cm³');
  await expect(page.getByTestId('units')).toContainText('L (dm³)1,000');
  await page.getByRole('button', { name: 'Estimate concrete for this volume' }).click();
  await page.getByLabel('Extra for waste').fill('0');
  await expect(page.getByTestId('result')).toHaveText('8 sacks of cement (50 kg)');
  await expect(page.getByText('Material per m³ from SNI 7394:2008')).toBeVisible();
});

test('the Indonesian page has ubin and estimates tiles', async ({ page }) => {
  await open(page, '/id/tools/area-volume-calculator/');
  await page.getByLabel('Panjang p').fill('37,5');
  await page.getByLabel('Lebar l').fill('37,5');
  await expect(page.getByTestId('result')).toHaveText('1.406,25 m²');
  await expect(page.getByTestId('units')).toContainText('ubin / bata / tumbak100');
  await page.getByLabel('Ukuran 1 ubin').fill('14');
  await expect(page.getByTestId('units')).toContainText('100,44643');
  await page.getByRole('tab', { name: 'Cat, keramik, beton' }).click();
  await page.getByLabel('Pekerjaan').selectOption('tile');
  await expect(page.getByTestId('result')).toHaveText('83 keramik');
});
