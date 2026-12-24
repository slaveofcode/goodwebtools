import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Net salary: BPJS deductions, PPh 21 TER (Jan–Nov) and the December reconciliation.
async function open(page: Page, path = '/tools/salary-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('base'));
}

test('typing a salary formats it and gives TER A take-home pay', async ({ page }) => {
  await open(page);
  await page.getByTestId('base').fill('12000000');
  await expect(page.getByTestId('base')).toHaveValue('12.000.000');
  await page.getByTestId('allowance').fill('3.000.000');
  await page.getByLabel('Month', { exact: true }).selectOption('1');
  // Rp15 jt TK/0, all BPJS, JKK 0.24%: taxable gross 15.561.000 → TER A 7% = 1.089.270.
  await expect(page.getByTestId('taxable-gross')).toHaveText('Rp15.561.000');
  await expect(page.getByTestId('pph')).toHaveText('− Rp1.089.270');
  await expect(page.getByTestId('take-home')).toHaveText('Rp13.379.867');
  await expect(page.getByTestId('employer-total')).toHaveText('Rp1.337.726');
});

test('December reconciles the year with Pasal 17', async ({ page }) => {
  await open(page);
  await page.getByTestId('base').fill('12.000.000');
  await page.getByTestId('allowance').fill('3.000.000');
  await page.getByLabel('Month', { exact: true }).selectOption('12');
  await expect(page.getByTestId('pph')).toHaveText('− Rp288.180');
  await expect(page.getByTestId('december-pph')).toHaveText('Rp288.180');
  await expect(page.getByTestId('year-table').locator('tbody tr')).toHaveCount(12);
});

test('turning BPJS off and choosing K/3 changes the deductions', async ({ page }) => {
  await open(page);
  await page.getByTestId('base').fill('5.950.000');
  await page.getByTestId('allowance').fill('0');
  for (const name of ['BPJS Kesehatan (health)', 'JHT (old-age savings)', 'JP (pension)', 'JKM (death)']) await page.getByLabel(name).uncheck();
  await page.getByLabel('JKK (work accident) risk tier').selectOption('');
  await page.getByLabel('Month', { exact: true }).selectOption('1');
  await expect(page.getByTestId('pph')).toHaveText('− Rp29.750'); // TER A 0.5% (IAI example)
  await page.getByLabel('PTKP status').selectOption('K/3');
  await expect(page.getByTestId('pph')).toHaveText('Rp0'); // TER C 0% up to 6.6 jt
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/salary-calculator/');
  await expect(page.getByText('Gaji bersih (take home pay)', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Penghitungan Desember (Pasal 17)')).toBeVisible();
  await expect(page.getByLabel('Status PTKP')).toBeVisible();
});
