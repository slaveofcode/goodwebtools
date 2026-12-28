import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

async function open(page: Page, path = '/tools/invitation-maker/', label = 'Main name') {
  await page.clock.setFixedTime(new Date('2027-08-05T03:00:00Z'));
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
  await expect(page.getByTestId('invitation-preview').locator('svg')).toBeVisible();
}
const save = async (page: Page, button: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button }).click()]);
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
};
/** Width and height from a PNG header. */
const pngSize = (b: Uint8Array) => { const v = new DataView(b.buffer, b.byteOffset); expect(v.getUint32(0)).toBe(0x89504e47); return [v.getUint32(16), v.getUint32(20)]; };

test('a picture for WhatsApp and a PDF with real text', async ({ page }) => {
  await open(page);
  await page.getByLabel('Main name').fill('Sample Child');
  await page.getByLabel('Date').fill('2027-08-15');
  await page.getByLabel('Place', { exact: true }).fill('Sample Hall');
  await page.getByLabel('Size').selectOption('story');
  const png = await save(page, 'Download PNG');
  expect(png.name).toBe('invitation.png');
  expect(pngSize(png.bytes)).toEqual([1080, 1920]);
  const pdf = await save(page, 'Download PDF');
  const words = (await pdfTextAt(new Uint8Array(pdf.bytes))).map(r => r.str);
  for (const s of ['Sample Child', 'Sunday, 15 August 2027', 'Sample Hall', 'Birthday Party']) expect(words).toContain(s);
});

test('another event keeps the time and place; guests get their own copy', async ({ page }) => {
  await open(page);
  await page.getByLabel('Place', { exact: true }).fill('Sample Hall');
  await page.getByRole('button', { name: 'Meeting' }).click();
  await page.getByLabel('Agenda').fill('Yearly plan');
  await expect(page.getByLabel('Place', { exact: true })).toHaveValue('Sample Hall');
  await page.getByLabel('Guests, one per line').fill('Guest One\nGuest Two');
  await page.getByRole('button', { name: 'Next guest' }).click();
  await expect(page.getByTestId('invitation-preview')).toContainText('Guest Two');
  await page.getByText('Message for WhatsApp').click();
  await expect(page.getByTestId('message')).toContainText('Dear *Guest Two*');
  const pdf = await save(page, 'PDF for all 2');
  expect((await pdfTextAt(new Uint8Array(pdf.bytes), 1)).map(r => r.str)).toContain('Guest One');
  expect((await pdfTextAt(new Uint8Array(pdf.bytes), 2)).map(r => r.str)).toContain('Guest Two');
  const files = unzipSync(new Uint8Array((await save(page, 'ZIP of 2 pictures')).bytes));
  expect(Object.keys(files)).toEqual(['001-Guest-One.png', '002-Guest-Two.png']);
  expect(pngSize(files['002-Guest-Two.png'])).toEqual([1080, 1350]);
});

test('the Indonesian page reads in Bahasa, keeps the draft and fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/invitation-maker/', 'Nama utama');
  await page.getByRole('button', { name: 'Tahlilan' }).click();
  await expect(page.getByTestId('invitation-preview')).toContainText('Undangan Tahlilan');
  await expect(page.getByTestId('invitation-preview')).toContainText('Kamis, 5 Agustus 2027');
  await page.getByLabel('Isi undangan').fill('kata '.repeat(2500));
  await expect(page.getByRole('alert')).toContainText('terlalu banyak');
  await page.getByLabel('Isi undangan').fill('Mohon hadir.');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.waitForTimeout(500); // the draft is saved shortly after the last change
  await page.reload();
  await expect(page.getByTestId('invitation-preview')).toContainText('Mohon hadir.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
