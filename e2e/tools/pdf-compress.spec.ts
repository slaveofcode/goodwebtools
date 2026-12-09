import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Compress PDF hybrid mode with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real Ghostscript on the real kernel is covered by scripts/unkernel/check-image.mjs.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]>; delayMs?: number };

async function open(page: Page, rules: Rule[], on: boolean, path = '/tools/pdf-compress/') {
  await page.addInitScript(([r, enabled]) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    try { localStorage.setItem('gwt-unkernel', enabled ? '1' : '0'); } catch { /* ignore */ }
  }, [rules, on] as const);
  await page.goto(path);
  // The dropzone is server-rendered; a file set before hydration is never seen.
  await waitForHydration(page.locator('input[type=file]'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const bigPdf = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ' + 'x'.repeat(2000)) });

test('Maximum + Grayscale runs Ghostscript and downloads the smaller file', async ({ page }) => {
  await open(page, [{
    match: '^gs -dPDFSETTINGS=/screen -dBATCH -dNOPAUSE -dSAFER -sDEVICE=pdfwrite -sColorConversionStrategy=Gray -dProcessColorModel=/DeviceGray -sOutputFile=scan-compressed\\.pdf scan\\.pdf$',
    files: { 'scan-compressed.pdf': bytes('%PDF-SMALL') },
  }], true);
  await expect(page.getByTestId('unkernel-toggle')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(bigPdf('scan.pdf'));
  await page.getByLabel('Compression level').selectOption('max');
  await page.getByLabel('Grayscale').check();
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByText('smaller', { exact: false }).first()).toBeVisible();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: /download/i }).first().click();
  const file = await dl;
  expect(readFileSync(await file.path()).toString()).toBe('%PDF-SMALL');
});

test('keeps the original when Ghostscript output is larger', async ({ page }) => {
  await open(page, [{ match: '^gs -dPDFSETTINGS=/screen ', files: { 'a-compressed.pdf': bytes('x'.repeat(5000)) } }], true);
  await page.locator('input[type=file]').setInputFiles(bigPdf('a.pdf'));
  await page.getByLabel('Compression level').selectOption('max');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByText('the original is kept')).toBeVisible();
});

test('shows the stderr tail when Ghostscript fails', async ({ page }) => {
  await open(page, [{ match: '^gs ', exitCode: 1, stderr: 'Error: /syntaxerror in pdfopen\n' }], true);
  await page.locator('input[type=file]').setInputFiles(bigPdf('bad.pdf'));
  await page.getByLabel('Compression level').selectOption('max');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Ghostscript could not compress this file.');
  await expect(page.getByTestId('pdfc-stderr')).toContainText('syntaxerror');
});

test('with the switch off, the Maximum level and Grayscale are not offered', async ({ page }) => {
  await open(page, [], false);
  await expect(page.getByTestId('unkernel-toggle')).toBeVisible();
  await expect(page.getByLabel('Compression level')).toHaveCount(0);
  await expect(page.getByLabel('Grayscale')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Compress PDF', exact: true })).toBeVisible();
});

test('flipping the switch mid-session shows and hides the options without a reload', async ({ page }) => {
  await open(page, [], true);
  await expect(page.getByLabel('Compression level')).toBeVisible();
  await page.getByRole('switch').uncheck();
  await expect(page.getByLabel('Compression level')).toHaveCount(0);
  await page.getByRole('switch').check();
  await expect(page.getByLabel('Compression level')).toBeVisible();
});

test('a file dropped during a Ghostscript run never gets the old result', async ({ page }) => {
  await open(page, [{ match: '^gs -dPDFSETTINGS=/screen .* old\\.pdf$', files: { 'old-compressed.pdf': bytes('%PDF-OLD') }, delayMs: 1_500 }], true);
  await page.locator('input[type=file]').setInputFiles(bigPdf('old.pdf'));
  await page.getByLabel('Compression level').selectOption('max');
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(bigPdf('new.pdf'));
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(0);
  await expect(page.getByText('new.pdf')).toBeVisible();
  // Long enough for the old run to have finished had it not been superseded.
  await page.waitForTimeout(2_500);
  await expect(page.getByText('Result', { exact: true })).toHaveCount(0);
  await expect(page.getByTestId('pdfc-status')).toHaveText('');
});
