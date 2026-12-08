import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// PDF to PDF/A UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real Ghostscript on the real kernel is covered by scripts/unkernel/check-image.mjs.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/pdf-to-pdfa/') {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  // unkernel-info is server-rendered: it shows before React can see a file pick.
  await waitForHydration(page.locator('input[type=file]'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const pdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test') });

test('converts a PDF to PDF/A-2b by default and downloads it', async ({ page }) => {
  await open(page, [{ match: '^gs -dPDFA=2 -dPDFACompatibilityPolicy=1 -dBATCH -dNOPAUSE -dSAFER -sDEVICE=pdfwrite -sColorConversionStrategy=RGB -sOutputFile=report-pdfa\\.pdf report\\.pdf$', files: { 'report-pdfa.pdf': bytes('FAKE-PDFA') } }]);
  await page.locator('input[type=file]').setInputFiles(pdf('report.pdf'));
  await expect(page.getByTestId('pdfa-file')).toHaveText('report.pdf');
  await page.getByRole('button', { name: 'Convert to PDF/A', exact: true }).click();
  await expect(page.getByTestId('pdfa-status')).toHaveText('Converted: report-pdfa.pdf');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download report-pdfa.pdf' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('report-pdfa.pdf');
  expect(readFileSync(await file.path()).toString()).toBe('FAKE-PDFA');
});

test('the chosen level reaches Ghostscript', async ({ page }) => {
  await open(page, [{ match: '^gs -dPDFA=3 ', files: { 'a-pdfa.pdf': bytes('X') } }]);
  await page.locator('input[type=file]').setInputFiles(pdf('a.pdf'));
  await page.getByLabel('PDF/A level').selectOption('3b');
  await page.getByRole('button', { name: 'Convert to PDF/A', exact: true }).click();
  await expect(page.getByTestId('pdfa-status')).toHaveText('Converted: a-pdfa.pdf');
});

test('shows the stderr tail when Ghostscript fails', async ({ page }) => {
  await open(page, [{ match: '^gs ', exitCode: 1, stderr: 'GPL Ghostscript 10.08: Error: /syntaxerror in pdfopen\nunable to open the PDF file\n' }]);
  await page.locator('input[type=file]').setInputFiles(pdf('bad.pdf'));
  await page.getByRole('button', { name: 'Convert to PDF/A', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Ghostscript could not convert this file.');
  await expect(page.getByTestId('pdfa-stderr')).toContainText('unable to open the PDF file');
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('rejects a non-PDF file, in Indonesian', async ({ page }) => {
  await open(page, [], '/id/tools/pdf-to-pdfa/');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'Ini bukan file PDF' })).toBeVisible();
});
