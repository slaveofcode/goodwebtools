import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// CV maker: example CV, editing + reorder, draft kept on reload, PDF / DOCX / JSON round trip.
async function open(page: Page, path = '/tools/cv-maker/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-testid="cv-example"]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
}

test('the example CV shows in the live preview, and edits follow', async ({ page }) => {
  await open(page);
  await page.getByTestId('cv-example').click();
  const preview = page.getByTestId('cv-preview');
  await expect(preview).toContainText('Rina Putri Lestari');
  await expect(preview).toContainText('Work Experience');
  await page.getByLabel('Full name').fill('Budi Santoso');
  await expect(preview).toContainText('Budi Santoso');
  await page.getByLabel('CV language (headings)').selectOption('id');
  await expect(preview).toContainText('Pengalaman Kerja');
});

test('entries can be added, reordered and removed', async ({ page }) => {
  await open(page);
  await page.getByTestId('cv-example').click();
  const entries = page.getByTestId('experience-entry');
  await expect(entries).toHaveCount(2);
  await expect(entries.first().getByLabel('Position')).toHaveValue('Finance Intern');
  await entries.nth(1).getByRole('button', { name: 'Move up' }).click();
  await expect(entries.first().getByLabel('Position')).toHaveValue(/Treasurer/);
  await page.getByRole('button', { name: 'Add experience' }).click();
  await expect(entries).toHaveCount(3);
  await entries.nth(2).getByRole('button', { name: 'Remove' }).click();
  await expect(entries).toHaveCount(2);
});

test('the draft survives a reload', async ({ page }) => {
  await open(page);
  await page.getByLabel('Full name').fill('Siti Aminah');
  await page.getByLabel('Summary', { exact: true }).fill('Teliti dan rajin.');
  await page.reload();
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-testid="cv-example"]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await expect(page.getByLabel('Full name')).toHaveValue('Siti Aminah');
  await expect(page.getByTestId('cv-preview')).toContainText('Teliti dan rajin.');
});

test('downloads a real PDF and DOCX', async ({ page }) => {
  await open(page);
  await page.getByTestId('cv-example').click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('CV-Rina-Putri-Lestari.pdf');
  const pdfBytes = fs.readFileSync(await pdf.path());
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  const [docx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download Word (DOCX)' }).click()]);
  expect(docx.suggestedFilename()).toBe('CV-Rina-Putri-Lestari.docx');
  expect(fs.readFileSync(await docx.path()).subarray(0, 2).toString()).toBe('PK');
});

test('saves the data as JSON and imports it again', async ({ page }) => {
  await open(page);
  await page.getByTestId('cv-example').click();
  await page.getByLabel('Full name').fill('Dewi Kartika');
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save data (JSON)' }).click()]);
  const file = await json.path();
  expect(JSON.parse(fs.readFileSync(file, 'utf8')).personal.name).toBe('Dewi Kartika');
  page.once('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('');
  await page.locator('input[type="file"][accept*="json"]').setInputFiles(file);
  await expect(page.getByLabel('Full name')).toHaveValue('Dewi Kartika');
  await expect(page.getByTestId('experience-entry')).toHaveCount(2);
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/cv-maker/');
  await expect(page.getByRole('button', { name: 'Muat contoh' })).toBeVisible();
  await page.getByTestId('cv-example').click();
  await expect(page.getByTestId('cv-preview')).toContainText('Pengalaman Kerja');
  await expect(page.getByRole('button', { name: 'Unduh PDF' })).toBeVisible();
  await expect(page.getByText('Data diri', { exact: true })).toBeVisible();
});
