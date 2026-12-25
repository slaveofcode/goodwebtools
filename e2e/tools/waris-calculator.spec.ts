import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Faraid calculator: shares in rupiah, wasiat cap, blocking, 'aul and the Indonesian page.
async function open(page: Page, path = '/tools/waris-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('estate'));
}
const share = (page: Page, heir: string) => page.getByTestId('shares').locator(`li[data-heir="${heir}"]`);

test('wife, son, daughter and mother: 1/8, 1/6 and the rest 2:1', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('distributable')).toHaveText('Rp1.200.000.000');
  await expect(share(page, 'wives').getByTestId('fraction')).toHaveText('1/8');
  await expect(share(page, 'wives').getByTestId('amount')).toHaveText('Rp150.000.000');
  await expect(share(page, 'mother').getByTestId('amount')).toHaveText('Rp200.000.000');
  await expect(share(page, 'sons').getByTestId('amount')).toHaveText('Rp566.666.667');
  await expect(share(page, 'daughters').getByTestId('amount')).toHaveText('Rp283.333.333');
});

test('debts first, wasiat capped at a third, and a son blocks the brothers', async ({ page }) => {
  await open(page);
  await page.getByTestId('debts').fill('300000000');
  await page.getByTestId('wasiat').fill('500000000');
  await expect(page.getByTestId('wasiat-paid')).toHaveText('− Rp300.000.000');
  await expect(page.getByTestId('distributable')).toHaveText('Rp600.000.000');
  await page.getByRole('button', { name: 'More Full brothers' }).click();
  await expect(page.getByTestId('blocked').locator('li[data-heir="fullBrothers"]')).toContainText('blocked by the son');
});

test('the Mimbariyyah case shows ‘aul 24 → 27', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Fewer Sons' }).click();
  await page.getByRole('button', { name: 'More Daughters' }).click();
  await page.getByLabel('Father', { exact: true }).check();
  await expect(page.getByTestId('aul')).toContainText('base 24 is raised to 27');
  await expect(share(page, 'daughters').getByTestId('fraction')).toHaveText('16/27');
  await expect(share(page, 'wives').getByTestId('fraction')).toHaveText('1/9');
});

test('a deceased woman has a husband instead of wives', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'a woman' }).click();
  await expect(page.getByLabel('Wives')).toHaveCount(0);
  await page.getByLabel('Husband').check();
  await expect(share(page, 'husband').getByTestId('fraction')).toHaveText('1/4');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/waris-calculator/');
  await expect(page.getByText('Harta yang dibagi', { exact: true })).toBeVisible();
  await expect(share(page, 'wives')).toContainText('karena pewaris meninggalkan anak');
  await expect(page.getByTestId('disclaimer')).toContainText('Pengadilan Agama');
});
