import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

test('splits items, tax and rounding, says who pays whom and copies the message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/tools/split-bill/');
  const addPerson = page.getByRole('button', { name: 'Add a person' });
  await waitForHydration(addPerson);
  await expect(page.getByTestId('empty')).toBeVisible();
  await addPerson.click();
  for (const [i, n] of ['Ayu', 'Budi', 'Citra'].entries()) await page.getByRole('textbox', { name: `Person ${i + 1}` }).fill(n);
  const first = page.getByTestId('item').first();
  await first.getByLabel('Price each').fill('60.000');
  await first.getByRole('button', { name: 'Citra' }).click();
  await page.getByRole('button', { name: 'Add an item' }).click();
  await page.getByTestId('item').nth(1).getByLabel('Price each').fill('40000');
  // Ayu and Budi 30.000 + a third of 40.000, Citra only the third; plus 10% tax.
  await expect(page.getByTestId('total')).toContainText('Rp110.000');
  await expect(page.getByTestId('shares')).toContainText('Rp47.667');
  await expect(page.getByTestId('shares')).toContainText('Rp14.666');
  await expect(page.getByTestId('transfers')).toContainText('Citra → Ayu');
  await page.getByRole('button', { name: 'Copy for WhatsApp' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Budi → Ayu');
  await page.reload();
  await expect(page.getByTestId('total')).toContainText('Rp110.000');
});

test('several payers on the Indonesian page', async ({ page }) => {
  await page.goto('/id/tools/split-bill/');
  const price = page.getByLabel('Harga satuan');
  await waitForHydration(price);
  await price.fill('100000');
  await page.getByLabel('Siapa yang membayar?').selectOption('');
  await expect(page.getByTestId('unpaid')).toContainText('Rp110.000');
  await page.getByLabel('Dibayar Orang 1').fill('100000');
  await page.getByLabel('Dibayar Orang 2').fill('10000');
  await expect(page.getByTestId('transfers')).toContainText('Rp45.000');
});

test('has no sideways scroll on a 375px phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto('/id/tools/split-bill/');
  await waitForHydration(page.getByLabel('Harga satuan'));
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(scroll).toBeLessThanOrEqual(0);
});
