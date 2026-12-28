import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { waitForHydration } from '../hydration';

async function open(page: Page, path = '/tools/citation-generator/', button = 'Journal article') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}
const save = async (page: Page, button: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).click()]);
  return { name: dl.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(await dl.path())) };
};

test('a journal article in three styles', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Journal article' }).click();
  await page.getByLabel('Last name').fill('Santoso');
  await page.getByLabel('First names').fill('Siti Nur');
  await page.getByLabel('Title').fill('Reading habits');
  await page.getByLabel('Journal name').fill('Journal of Examples');
  await page.getByLabel('Year').fill('2021');
  await page.getByLabel('Volume').fill('12');
  await page.getByLabel('Issue').fill('3');
  await page.getByLabel('Pages').fill('45-60');
  await page.getByLabel('Page you quote (optional)').fill('46');
  await expect(page.getByTestId('reference')).toHaveText('Santoso, S. N. (2021). Reading habits. Journal of Examples, 12(3), 45–60.');
  await expect(page.getByTestId('reference').locator('i').first()).toHaveText('Journal of Examples');
  await expect(page.getByTestId('parenthetical')).toHaveText('(Santoso, 2021, p. 46)');
  await page.getByRole('button', { name: 'MLA 9' }).click();
  await expect(page.getByTestId('reference')).toHaveText('Santoso, Siti Nur. “Reading habits.” Journal of Examples, vol. 12, no. 3, 2021, pp. 45-60.');
  await page.getByRole('button', { name: 'Harvard' }).click();
  await expect(page.getByTestId('narrative')).toHaveText('Santoso (2021, p. 46)');
});

test('builds, edits, copies and exports a list', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await page.getByRole('button', { name: 'Add to list' }).click();
  await expect(page.getByRole('alert')).toContainText('Fill in the title');
  for (const [name, title] of [['Zain', 'Second book'], ['Adi', 'First book']]) {
    await page.getByLabel('Last name').fill(name);
    await page.getByLabel('Title').fill(title);
    await page.getByLabel('Year').fill('2020');
    await page.getByRole('button', { name: 'Add to list' }).click();
  }
  const list = page.getByTestId('reference-list').locator('li');
  await expect(list).toHaveCount(2);
  await expect(list.first()).toContainText('Adi. (2020). First book.');
  await page.getByRole('button', { name: 'Edit source 1' }).click();
  await page.getByLabel('Publisher').fill('Contoh Press');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(list.first()).toContainText('First book. Contoh Press.');
  await page.getByTestId('copy-list').click();
  await expect(page.getByTestId('copy-list')).toHaveText('Copied');
  const html = await page.evaluate(async () => (await (await navigator.clipboard.read())[0].getType('text/html')).text());
  expect(html).toContain('text-indent');
  expect(html).toContain('<i>First book</i>');
  await context.clearPermissions(); // the grant above switches off downloads that start after a wait
  const word = await save(page, 'Download Word');
  const xml = strFromU8(unzipSync(word.bytes)['word/document.xml']);
  expect(xml).toContain('w:hanging="720"');
  expect(xml.indexOf('First book')).toBeLessThan(xml.indexOf('Second book'));
  expect(strFromU8((await save(page, 'BibTeX')).bytes)).toContain('@book{adi2020first,');
  expect(strFromU8((await save(page, 'RIS')).bytes)).toContain('AU  - Zain');
  await page.waitForTimeout(500); // the list is saved shortly after the last change
  await page.reload();
  await expect(list).toHaveCount(2);
});

test('the Indonesian page uses Indonesian words and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/citation-generator/', 'Skripsi / tesis');
  await page.getByRole('button', { name: 'Skripsi / tesis' }).click();
  const authors = page.getByTestId('authors');
  await authors.getByLabel('Nama belakang').fill('Santoso');
  await authors.getByLabel('Nama depan').fill('Budi');
  await authors.getByRole('button', { name: 'Tambah penulis' }).click();
  await authors.getByLabel('Nama belakang').nth(1).fill('Wati');
  await page.getByLabel('Judul').fill('Pengaruh membaca');
  await page.getByLabel('Tahun').fill('2022');
  await page.getByLabel('Universitas').fill('Universitas Contoh');
  await expect(page.getByTestId('reference')).toHaveText('Santoso, B., & Wati. (2022). Pengaruh membaca [Skripsi tidak diterbitkan]. Universitas Contoh.');
  await expect(page.getByTestId('narrative')).toHaveText('Santoso dan Wati (2022)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
