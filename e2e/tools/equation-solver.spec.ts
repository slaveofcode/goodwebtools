import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Equation solver: typed equations, coefficient boxes, systems and unreadable input.
async function open(page: Page, path = '/tools/equation-solver/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('equation'));
}

test('solves what you type, with steps', async ({ page }) => {
  await open(page);
  const answers = page.getByTestId('answer'), eq = page.getByTestId('equation');
  await expect(answers).toHaveText(['x₁ = 1/2 ≈ 0.5', 'x₂ = -3']);
  await expect(page.getByTestId('disc')).toHaveText('D = 49');
  await expect(page.getByTestId('factored')).toHaveText('(2x − 1)(x + 3) = 0');
  await eq.fill('x^2 + 2x + 5 = 0');
  await expect(answers).toHaveText(['x₁ = -1 + 2i', 'x₂ = -1 − 2i']);
  await expect(page.getByText('There are no real solutions.')).toBeVisible();
  await eq.fill('2x + 3y = 12\nx - y = 1');
  await expect(answers).toHaveText(['x = 3', 'y = 2']);
  await eq.fill('x + 1 = x');
  await expect(page.getByTestId('result')).toContainText('No solution');
  await eq.fill('1/x = 2');
  await expect(page.getByRole('alert')).toContainText('Multiply both sides by the denominator');
  await eq.fill('x');
  await page.getByRole('button', { name: 'Insert ²' }).click();
  await expect(eq).toHaveValue('x²');
});

test('coefficient boxes take fractions and note a missing square', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Quadratic' }).click();
  await page.getByLabel('Number a').fill('1/2');
  await page.getByLabel('Number b').fill('0');
  await page.getByLabel('Number c').fill('-4');
  await expect(page.getByTestId('answer')).toHaveText(['x₁ = 2√2 ≈ 2.828427125', 'x₂ = -2√2 ≈ -2.828427125']);
  await page.getByLabel('Number a').fill('0');
  await expect(page.getByTestId('result')).toContainText('No solution');
  await expect(page.getByText('The first number is 0')).toBeVisible();
  await page.getByRole('tab', { name: 'Cubic' }).click();
  await expect(page.getByTestId('answer')).toHaveText(['x₁ = 3', 'x₂ = 2', 'x₃ = 1']);
});

test('the Indonesian page solves SPLTV', async ({ page }) => {
  await open(page, '/id/tools/equation-solver/');
  await page.getByRole('tab', { name: 'SPLTV (3 variabel)' }).click();
  await expect(page.getByTestId('answer')).toHaveText(['x = 5', 'y = 3', 'z = -2']);
  await page.getByLabel('Persamaan 1: ruas kanan').fill('6,5');
  await expect(page.getByTestId('answer').first()).toContainText('≈ 5,');
  await expect(page.getByTestId('steps')).toContainText('Tulis persamaannya sebagai tabel koefisien');
});
