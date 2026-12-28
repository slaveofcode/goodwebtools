import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Dummy data: columns, repeatable seed and the three formats.
async function open(page: Page, path = '/tools/fake-data-generator/', label = 'Rows') {
  await page.clock.setFixedTime(new Date('2027-03-01T05:00:00Z'));
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label, { exact: true }));
}
const download = async (page: Page, name = 'Download') => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]);
  return { name: dl.suggestedFilename(), text: readFileSync((await dl.path())!, 'utf8') };
};

test('CSV, JSON and SQL with the chosen rows, repeatable by seed', async ({ page }) => {
  await open(page);
  await page.getByLabel('Rows', { exact: true }).fill('25');
  await expect(page.getByTestId('preview').locator('tbody tr')).toHaveCount(10);
  const csv = await download(page);
  expect(csv.name).toBe('data.csv');
  expect(csv.text.trim().split('\r\n')).toHaveLength(26);
  await page.getByRole('button', { name: 'New data' }).click();
  expect((await download(page)).text).not.toBe(csv.text);
  await page.getByLabel('Seed').fill('contoh');
  expect((await download(page)).text).toBe(csv.text);
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  expect(JSON.parse((await download(page)).text)[24]).toMatchObject({ id: 25, email: expect.stringMatching(/@example\.com$/) });
  await page.getByRole('button', { name: 'SQL', exact: true }).click();
  await page.getByLabel('Table name').fill('my users');
  await page.getByLabel('Database').selectOption('mysql');
  expect((await download(page)).text).toContain('INSERT INTO `my users` (id, name, email');
});

test('own columns, checks, and the set-up survives a reload', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Orders' }).click();
  await page.getByRole('button', { name: 'Add a column' }).click();
  await page.getByLabel('Column name 8').fill('size');
  await page.getByLabel('Content 8').selectOption('custom');
  await page.getByLabel('Values, split by commas 8').fill('XL');
  await expect(page.getByTestId('preview').locator('tbody tr').first().locator('td').last()).toHaveText('XL');
  await page.getByLabel('Column name 8').fill('product');
  await expect(page.getByRole('alert')).toContainText('Two columns are called “product”');
  await page.getByLabel('Column name 8').fill('size');
  await page.reload();
  await expect(page.getByLabel('Column name 8')).toHaveValue('size');
  for (const v of ['0', '10001', 'x', '']) {
    await page.getByLabel('Rows', { exact: true }).fill(v);
    await expect(page.getByRole('alert')).toContainText('from 1 to 10,000');
  }
});

test('the Indonesian page makes Indonesian data', async ({ page }) => {
  await open(page, '/id/tools/fake-data-generator/', 'Jumlah baris');
  await page.getByRole('button', { name: 'Karyawan' }).click();
  await expect(page.getByTestId('preview').locator('tbody tr').first()).toContainText('Jl. ');
  await expect(page.getByTestId('preview').locator('tbody tr').first()).toContainText(' Contoh ');
});
