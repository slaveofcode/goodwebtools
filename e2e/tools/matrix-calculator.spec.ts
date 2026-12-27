import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Matrix calculator: multiply, determinant, inverse, sizes that do not fit, pasting a block.
async function open(page: Page, path = '/tools/matrix-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('grid-A').locator('input').first());
}
const cells = (page: Page) => page.getByTestId('result-matrix').locator('td').allTextContents();

test('multiplies, and explains sizes that do not fit', async ({ page }) => {
  await open(page);
  await expect.poll(() => cells(page)).toEqual(['-1', '0', '5', '3', '1', '-7', '4', '3', '-3']);
  await expect(page.getByTestId('steps').locator('li').first()).toContainText('2 × 1 + 1 × 0 + (-1) × 3 = -1');
  await page.getByLabel('Rows of B').selectOption('2');
  await expect(page.getByRole('alert')).toContainText('A has 3 columns but B has 2 rows');
});

test('determinant, inverse and rank are exact', async ({ page }) => {
  await open(page);
  await page.getByLabel('Operation').selectOption('det');
  await expect(page.getByTestId('result')).toHaveText('-1');
  await page.getByLabel('Operation').selectOption('inv');
  await expect.poll(() => cells(page)).toEqual(['4', '3', '-1', '-2', '-2', '1', '5', '4', '-1']);
  await page.getByRole('button', { name: 'Use as A' }).click();
  await expect.poll(() => cells(page)).toEqual(['2', '1', '-1', '-3', '-1', '2', '-2', '1', '2']);
  await page.getByLabel('A row 1 column 1').fill('x');
  await expect(page.getByRole('alert')).toContainText('A row 1 column 1');
});

test('a pasted block fills the grid; singular matrices are explained in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/matrix-calculator/');
  await page.getByLabel('Operasi').selectOption('inv');
  await page.getByLabel('Kolom A').selectOption('2');
  await page.getByLabel('Baris A', { exact: true }).selectOption('2');
  await page.getByLabel('A baris 1 kolom 1').evaluate(el => {
    const d = new DataTransfer();
    d.setData('text', '1\t0,5\n2\t1');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
  });
  await expect(page.getByLabel('A baris 1 kolom 2')).toHaveValue('0,5');
  await expect(page.getByRole('alert')).toContainText('tidak punya invers karena determinannya 0');
  await page.getByLabel('A baris 2 kolom 2').fill('2');
  await expect.poll(() => cells(page)).toEqual(['2', '-1/2', '-2', '1']);
  await page.getByLabel('Tampilkan desimal').check();
  await expect.poll(() => cells(page)).toEqual(['2', '-0,5', '-2', '1']);
});
