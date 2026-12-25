import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// HPP: unit conversion, markup vs margin, tiers, break-even, several saved recipes, JSON/CSV, hand-over.
async function open(page: Page, path = '/tools/hpp-calculator/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="hpp-result"]');
    return !!c && Object.keys(c).some(k => k.startsWith('__reactProps'));
  });
}
const material = (page: Page, n: number) => page.getByRole('group', { name: `Material ${n}` });

/** 1.000 per unit: 250 g of a Rp14.000 kilo + 6.500 labour, 10 units. */
async function simple(page: Page) {
  await page.getByRole('button', { name: 'New recipe' }).click();
  await page.getByLabel('Recipe name').fill('Roti');
  const m = material(page, 1);
  await m.getByLabel('Material', { exact: true }).fill('Tepung');
  await m.getByLabel('Pack price').fill('14000');
  await m.getByLabel('Amount used').fill('250');
  await page.getByLabel('Labour per batch').fill('6500');
  await page.getByLabel('Units made per batch').fill('10');
}

test('works out the HPP and both kinds of price', async ({ page }) => {
  await open(page);
  // The example: 85.000 per batch ÷ 19 sellable units.
  await expect(page.getByTestId('hpp-result')).toContainText('Rp4.474');
  await simple(page);
  await expect(page.getByTestId('hpp-result')).toContainText('Rp1.000');
  await page.getByTestId('price-markup').getByLabel('Markup').fill('60');
  await page.getByTestId('price-margin').getByLabel('Margin').fill('50');
  await page.getByLabel('Round up to').selectOption('0');
  await expect(page.getByTestId('price-markup')).toContainText('Rp1.600');
  await expect(page.getByTestId('price-margin')).toContainText('Rp2.000');
  await page.getByLabel('Round up to').selectOption('500');
  await expect(page.getByTestId('price-markup')).toContainText('Rp2.000');
  await page.getByLabel('Fixed cost per month (rent, salaries)').fill('1000000');
  await expect(page.getByTestId('break-even')).toContainText('Sell 1,000 units a month at Rp2.000');
  await expect(page.getByRole('group', { name: 'Wholesale prices 1' })).toContainText('Rp1.800');
});

test('flags units that cannot be converted', async ({ page }) => {
  await open(page);
  await simple(page);
  await material(page, 1).getByLabel('Unit used').selectOption('ml');
  await expect(material(page, 1).getByRole('alert')).toContainText('units of the same kind');
  await expect(page.getByTestId('hpp-result')).toContainText('Fix the materials');
});

test('keeps several recipes, exports and imports them, and writes a CSV', async ({ page }) => {
  await open(page);
  await simple(page);
  await page.reload();
  await expect(page.getByLabel('Recipe name')).toHaveValue('Roti');
  await expect(page.getByTestId('recipe-select').locator('option')).toHaveCount(2);

  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export all recipes (JSON)' }).click()]);
  const file = await json.path();
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).recipes).toHaveLength(2);
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download this recipe (CSV)' }).click()]);
  expect(csv.suggestedFilename()).toBe('roti.csv');
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain('HPP per unit,1000');

  page.on('dialog', d => void d.accept());
  await page.getByRole('button', { name: 'Delete recipe' }).click();
  await expect(page.getByTestId('recipe-select').locator('option')).toHaveCount(1);
  await page.locator('input[type=file]').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: fs.readFileSync(file) });
  await expect(page.getByText('Recipes added: 2')).toBeVisible();
  await expect(page.getByTestId('recipe-select').locator('option')).toHaveCount(3);
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toContainText('not an HPP recipe export');
});

test('sends the HPP to the marketplace calculator', async ({ page }) => {
  await open(page);
  await simple(page);
  await page.getByTestId('send-hpp').click();
  await expect(page).toHaveURL(/\/tools\/marketplace-profit\//);
  await expect(page.getByLabel('Cost per item (HPP)')).toHaveValue('1.000');
  await expect(page.getByTestId('from-hpp')).toBeVisible();
});

test('the Indonesian page reads in Bahasa, takes decimal commas and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/hpp-calculator/');
  await expect(page.getByLabel('Nama resep')).toHaveValue('Contoh: brownies');
  await page.getByRole('group', { name: 'Bahan 1' }).getByLabel('Satuan dipakai').selectOption('kg');
  await page.getByRole('group', { name: 'Bahan 1' }).getByLabel('Jumlah dipakai').fill('0,25');
  await expect(page.getByTestId('hpp-result')).toContainText('Rp4.474');
  await expect(page.getByTestId('send-hpp')).toHaveAttribute('href', /^\/id\/tools\/marketplace-profit\/#hpp=4474$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
