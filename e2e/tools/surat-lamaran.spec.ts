import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Surat lamaran: templates, editable text, CV pre-fill, draft, PDF / DOCX download.
async function open(page: Page, path = '/tools/surat-lamaran/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-testid="letter-example"]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
}

test('the Indonesian formal letter has the standard layout', async ({ page }) => {
  // The letter is dated today; pin the clock so the expected date doesn't drift.
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00'));
  await open(page, '/id/tools/surat-lamaran/');
  await expect(page.getByTestId('letter-template')).toHaveValue('id-formal');
  await page.getByTestId('letter-example').click();
  const preview = page.getByTestId('letter-preview');
  await expect(preview).toContainText('Bandung, 24 Desember 2026');
  await expect(preview).toContainText('Lampiran');
  await expect(preview).toContainText('Perihal');
  await expect(preview).toContainText('Lamaran Pekerjaan sebagai Staf Akuntansi');
  await expect(preview).toContainText('Kepada Yth.');
  await expect(preview).toContainText('Dengan hormat,');
  await expect(preview).toContainText('Hormat saya,');
  await page.getByLabel('Posisi yang dilamar').fill('Staf Pajak');
  await expect(preview).toContainText('Lamaran Pekerjaan sebagai Staf Pajak');
  // The page reads in Bahasa.
  await expect(page.getByRole('button', { name: 'Unduh PDF' })).toBeVisible();
  await expect(page.getByText('Data diri', { exact: true })).toBeVisible();
});

test('switching to the English cover letter rewrites the text', async ({ page }) => {
  await open(page);
  await page.getByTestId('letter-template').selectOption('en');
  await page.getByTestId('letter-example').click();
  const preview = page.getByTestId('letter-preview');
  await expect(preview).toContainText('Dear Hiring Manager,');
  await expect(preview).toContainText('Re: Application for Junior Accountant');
  await expect(preview).toContainText('Yours sincerely,');
  await page.getByTestId('letter-template').selectOption('id-fresh');
  await expect(preview).toContainText('lulusan baru');
});

test('the text can be edited and reset, and the draft survives a reload', async ({ page }) => {
  await open(page);
  await page.getByTestId('letter-example').click();
  await page.getByTestId('letter-body').fill('Dear Ms Wati,\n\nMy own words.');
  await expect(page.getByTestId('letter-preview')).toContainText('My own words.');
  await page.reload();
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-testid="letter-example"]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await expect(page.getByTestId('letter-preview')).toContainText('My own words.');
  await page.getByRole('button', { name: 'Rewrite from the form' }).click();
  await expect(page.getByTestId('letter-preview')).not.toContainText('My own words.');
  await expect(page.getByTestId('letter-preview')).toContainText('Dear Hiring Manager,');
});

test('fills in the name and contact from a CV maker draft', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('gwt-cv-maker-draft', JSON.stringify({ personal: { name: 'Agus Salim', email: 'agus@example.com', phone: '0811-111-222', city: 'Medan' } }));
  });
  await open(page);
  await page.getByRole('button', { name: 'Fill in from my CV' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Agus Salim');
  await expect(page.getByLabel('Email')).toHaveValue('agus@example.com');
  await expect(page.getByTestId('letter-preview')).toContainText('Agus Salim');
});

test('downloads a real PDF and DOCX', async ({ page }) => {
  await open(page, '/id/tools/surat-lamaran/');
  await page.getByTestId('letter-example').click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('Surat-Lamaran-Staf-Akuntansi-PT-Sinar-Nusantara-Abadi.pdf');
  expect(fs.readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-');
  const [docx] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh Word (DOCX)' }).click()]);
  expect(docx.suggestedFilename()).toMatch(/\.docx$/);
  expect(fs.readFileSync(await docx.path()).subarray(0, 2).toString()).toBe('PK');
});
