import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Statistics calculator: a list, a frequency table and grouped data.
async function open(page: Page, path = '/tools/statistics-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('data'));
}

test('works out the figures of a pasted list', async ({ page }) => {
  await open(page);
  await page.getByTestId('data').fill('Score\n2\n4\n4\n4\n5\n5\n7\n9');
  await expect(page.getByTestId('mean')).toHaveText('5');
  await expect(page.getByTestId('median')).toHaveText('4.5');
  await expect(page.getByTestId('mode')).toHaveText('4');
  await expect(page.getByTestId('sd-pop')).toHaveText('2');
  await expect(page.getByTestId('sd-sample')).toHaveText('2.1380899');
  await expect(page.getByTestId('skipped')).toContainText('Score');
  await expect(page.getByTestId('histogram')).toBeVisible();
  await page.getByLabel('Quartile method').selectOption('inc');
  await expect(page.getByTestId('q3')).toHaveText('5.5');
  await page.getByTestId('data').fill('');
  await expect(page.getByRole('alert')).toContainText('at least one number');
  await page.getByTestId('data').fill('7');
  await expect(page.getByTestId('sd-sample')).toHaveText('needs 2 or more');
});

test('grouped data on the Indonesian page uses the class edges', async ({ page }) => {
  await open(page, '/id/tools/statistics-calculator/');
  await page.getByRole('tab', { name: 'Data kelompok' }).click();
  await expect(page.getByTestId('mean')).toHaveText('65,833333');
  await expect(page.getByTestId('median')).toHaveText('64,5');
  await expect(page.getByTestId('mode')).toHaveText('63,5');
  await expect(page.getByTestId('q1')).toHaveText('55,333333');
  await expect(page.getByTestId('table')).toContainText('39,5 – 49,5');
  await page.getByTestId('data').fill('0-10 5\n5-15 3');
  await expect(page.getByRole('alert')).toContainText('tumpang tindih');
  await page.getByRole('tab', { name: 'Nilai + frekuensi' }).click();
  await page.getByTestId('data').fill('7,5\t2\n8,5\t2');
  await expect(page.getByTestId('mean')).toHaveText('8');
});
