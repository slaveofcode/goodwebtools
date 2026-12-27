import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Fraction calculator: a chain of fractions, simplify, compare and decimals to fractions.
async function open(page: Page, path = '/tools/fraction-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('fractions').locator('input').first());
}

test('adds mixed numbers and shows the steps', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('result')).toHaveText('13/6');
  await expect(page.getByTestId('forms')).toContainText('2 1/6');
  await expect(page.getByTestId('forms')).toContainText('2.1(6)');
  await expect(page.getByTestId('steps').locator('li').first()).toContainText('1 1/2 = 3/2');
  await page.getByLabel('Operation 1').selectOption('÷');
  await expect(page.getByTestId('result')).toHaveText('9/4');
  await page.getByRole('button', { name: 'Add a fraction' }).click();
  await expect(page.getByTestId('result')).toHaveText('5/2');
  await page.getByRole('button', { name: 'Remove fraction 3' }).click();
  await expect(page.getByTestId('result')).toHaveText('9/4');
});

test('explains wrong input instead of showing NaN', async ({ page }) => {
  await open(page);
  await page.getByLabel('Fraction 2: denominator').fill('0');
  await expect(page.getByRole('alert')).toContainText('Fraction 2: the denominator cannot be 0.');
  await expect(page.getByTestId('result')).toHaveCount(0);
  await page.getByLabel('Fraction 2: denominator').fill('5');
  await page.getByLabel('Fraction 2: numerator').fill('0');
  await page.getByLabel('Operation 1').selectOption('÷');
  await expect(page.getByRole('alert')).toContainText('cannot divide by zero');
});

test('simplifies, compares and converts', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Simplify' }).click();
  await expect(page.getByTestId('result')).toHaveText('2/3');
  await expect(page.getByTestId('steps')).toContainText('GCD(84, 126) = 42');
  await page.getByRole('tab', { name: 'Compare' }).click();
  await expect(page.getByTestId('result')).toHaveText('2/3 < 1 1/2');
  await page.getByRole('tab', { name: 'Decimal to fraction' }).click();
  await page.getByLabel('Decimal number').fill('0.(142857)');
  await expect(page.getByTestId('result')).toHaveText('1/7');
});

test('the Indonesian page reads in Bahasa and takes a comma', async ({ page }) => {
  await open(page, '/id/tools/fraction-calculator/');
  await expect(page.getByTestId('steps')).toContainText('Samakan penyebutnya menjadi 6');
  await page.getByLabel('Pecahan 1: bulat').fill('0,75');
  await page.getByLabel('Pecahan 1: pembilang').fill('');
  await page.getByLabel('Pecahan 1: penyebut').fill('');
  await expect(page.getByTestId('result')).toHaveText('17/12');
  await page.getByRole('tab', { name: 'Desimal ke pecahan' }).click();
  await expect(page.getByTestId('steps')).toContainText('100x = 16,(6)');
});
