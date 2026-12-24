import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import JSZip from 'jszip';

// Surat: template fields build the body, edits stick, PDF/DOCX downloads, draft survives a reload.
async function open(page: Page, path = '/tools/surat-generator/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const s = document.querySelector('select');
    return !!s && Object.keys(s).some(k => k.startsWith('__reactProps'));
  });
}

const pdfText = async (file: string) => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)) }).promise;
  return (await (await doc.getPage(1)).getTextContent()).items.map(i => ('str' in i ? i.str : '')).join(' ');
};

test('a leave-of-absence letter is written from the fields', async ({ page }) => {
  await open(page);
  await page.getByLabel('Your full name').fill('Budi Santoso');
  await page.getByLabel('Company / office').fill('PT Maju Jaya');
  await page.getByLabel('First day').fill('2027-01-04');
  await page.getByLabel('Number of days').fill('2');
  const body = page.getByLabel('Body');
  await expect(body).toHaveValue(/Nama : Budi Santoso/);
  await expect(body).toHaveValue(/selama 2 \(dua\) hari kerja, mulai Senin, 4 Januari 2027 sampai dengan Selasa, 5 Januari 2027/);
  await expect(page.getByTestId('surat-preview').locator('canvas')).toHaveCount(1);

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('surat-izin-kerja.pdf');
  const text = await pdfText(await pdf.path());
  expect(text).toContain('Izin Tidak Masuk Kerja');
  expect(text).toContain('Budi Santoso');
});

test('surat kuasa: meterai box, edited text and DOCX export', async ({ page }) => {
  await open(page);
  await page.getByRole('combobox', { name: 'Letter', exact: true }).selectOption('kuasa');
  await page.getByLabel('Giver: name').fill('Andi Wijaya');
  await page.getByLabel('Receiver: name').fill('Rina Lestari');
  await expect(page.getByLabel('Add a meterai 10.000 box')).toBeChecked();
  await expect(page.getByLabel('Title')).toHaveValue('SURAT KUASA');
  const body = page.getByLabel('Body');
  await body.fill(`${await body.inputValue()}\nCatatan tambahan dari pemberi kuasa.`);
  await expect(page.getByText('You edited the text')).toBeVisible();

  const [docx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download DOCX' }).click()]);
  expect(docx.suggestedFilename()).toBe('surat-kuasa.docx');
  const zip = await JSZip.loadAsync(fs.readFileSync(await docx.path()));
  const xml = await zip.file('word/document.xml')!.async('string');
  expect(xml).toContain('SURAT KUASA');
  expect(xml).toContain('Andi Wijaya');
  expect(xml).toContain('Catatan tambahan dari pemberi kuasa.');
  expect(xml).toContain('METERAI');

  // The draft (including the edit) survives a reload.
  await page.reload();
  await page.waitForFunction(() => Object.keys(document.querySelector('select')!).some(k => k.startsWith('__reactProps')));
  await expect(page.getByLabel('Body')).toHaveValue(/Catatan tambahan dari pemberi kuasa\./);
  await page.getByRole('button', { name: 'Write it again from the details' }).click();
  await expect(page.getByLabel('Body')).not.toHaveValue(/Catatan tambahan/);
});

test('the ASN leave style shows the NIP field and a note', async ({ page }) => {
  await open(page);
  await page.getByRole('combobox', { name: 'Letter', exact: true }).selectOption('cuti');
  await page.getByRole('combobox', { name: 'Style' }).selectOption('asn');
  await page.getByLabel('NIP', { exact: true }).fill('198701012010012001');
  await expect(page.getByLabel('Body')).toHaveValue(/NIP : 198701012010012001/);
  await expect(page.getByTestId('asn-note')).toContainText('not the official ASN leave form');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/surat-generator/');
  await expect(page.getByLabel('Jenis surat')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unduh PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salin teks' })).toBeVisible();
  await expect(page.getByLabel('Nama lengkap Anda')).toBeVisible();
});
