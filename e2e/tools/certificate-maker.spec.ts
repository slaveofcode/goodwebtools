import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

async function open(page: Page, path = '/tools/certificate-maker/', label = 'Names, one per line') {
  await page.clock.setFixedTime(new Date('2027-08-17T03:00:00Z'));
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
  await expect(page.getByTestId('certificate-preview').locator('svg')).toBeVisible();
}
const save = async (page: Page, button: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: dl.suggestedFilename(), bytes: new Uint8Array(fs.readFileSync(await dl.path())) };
};
const text = async (bytes: Uint8Array, n = 1) => (await pdfTextAt(bytes, n)).map(r => r.str).join(' ');

test('one PDF page per pasted row, with numbers and columns', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Download PDF' }).click();
  await expect(page.getByRole('alert')).toContainText('at least one name');
  await page.getByLabel('Names, one per line').fill('Name\tScore\nPerson One, S.Kom.\t95\nPerson Two\t88');
  await expect(page.getByTestId('people-count')).toHaveText('2 people');
  await page.getByLabel('What it is for').fill('for finishing with a score of {score}.');
  await page.getByLabel('First number').fill('9');
  await page.getByRole('button', { name: 'Next certificate' }).click();
  await expect(page.getByTestId('certificate-preview')).toContainText('Person Two');
  const { name, bytes } = await save(page, 'Download PDF');
  expect(name).toBe('certificates.pdf');
  const one = await text(bytes, 1), two = await text(bytes, 2);
  for (const s of ['Person One, S.Kom.', '009/SERT/VIII/2027', 'a score of 95', '17 August 2027']) expect(one).toContain(s);
  for (const s of ['Person Two', '010/SERT/VIII/2027', 'a score of 88']) expect(two).toContain(s);
});

test('a ZIP holds one PDF per person, and the draft survives a reload', async ({ page }) => {
  await open(page);
  await page.getByLabel('Names, one per line').fill('Same Name\nSame Name\nمحمد');
  await page.getByLabel('Design', { exact: true }).selectOption('kawung');
  await page.getByTestId('signers').getByTestId('signature-upload').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') });
  await expect(page.getByRole('button', { name: 'Remove signature', exact: true })).toBeVisible();
  const { name, bytes } = await save(page, 'ZIP, one PDF each');
  expect(name).toBe('certificates.zip');
  const files = unzipSync(bytes);
  expect(Object.keys(files)).toEqual(['001-Same-Name.pdf', '002-Same-Name.pdf', '003-محمد.pdf']);
  expect(await text(files['002-Same-Name.pdf'])).toContain('002/SERT/VIII/2027');
  expect(await text(files['003-محمد.pdf'])).not.toContain('?');
  await page.waitForTimeout(500); // the draft is saved shortly after the last change
  await page.reload();
  await expect(page.getByLabel('Design', { exact: true })).toHaveValue('kawung');
  await expect(page.getByTestId('people-count')).toHaveText('3 people');
});

test('the Indonesian page reads in Bahasa and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/certificate-maker/', 'Nama, satu per baris');
  await expect(page.getByTestId('certificate-preview')).toContainText('SERTIFIKAT');
  await page.getByLabel('Nama, satu per baris').fill('Peserta Satu');
  const { name, bytes } = await save(page, 'Unduh PDF');
  expect(name).toBe('sertifikat.pdf');
  expect(await text(bytes)).toContain('Jakarta, 17 Agustus 2027');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
