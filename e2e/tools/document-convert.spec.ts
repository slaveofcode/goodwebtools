import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Document Converter UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real pandoc on the real kernel is covered by scripts/unkernel/check-image.mjs.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/document-convert/') {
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

test('converts a Markdown file to docx and downloads it', async ({ page }) => {
  await open(page, [{ match: '^pandoc notes\\.md -o notes\\.docx$', files: { 'notes.docx': bytes('FAKE-DOCX') } }]);
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Hello') });
  await expect(page.getByTestId('doc-file')).toHaveText('notes.md');
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  await expect(page.getByTestId('doc-status')).toHaveText('Converted: notes.docx');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download notes.docx' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('notes.docx');
  expect(readFileSync(await file.path()).toString()).toBe('FAKE-DOCX');
});

test('options reach pandoc (html, standalone, toc)', async ({ page }) => {
  await open(page, [{ match: '^pandoc a\\.docx -o a\\.html -s --embed-resources --toc$', files: { 'a.html': bytes('<html>') } }]);
  await page.locator('input[type=file]').setInputFiles({ name: 'a.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  await page.getByLabel('Convert to').selectOption('html');
  await page.getByLabel('Standalone document').check();
  await page.getByLabel('Add a table of contents').check();
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  await expect(page.getByTestId('doc-status')).toHaveText('Converted: a.html');
});

test('shows the stderr tail when pandoc fails', async ({ page }) => {
  await open(page, [{ match: '^pandoc bad\\.docx', exitCode: 64, stderr: 'pandoc: Could not parse the zip archive\nentry missing: word/document.xml\n' }]);
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('nope') });
  await page.getByRole('button', { name: 'Convert', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Pandoc could not convert this file.');
  await expect(page.getByTestId('doc-stderr')).toContainText('entry missing: word/document.xml');
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('rejects an unsupported file type, in Indonesian', async ({ page }) => {
  await open(page, [], '/id/tools/document-convert/');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'Jenis file ini tidak didukung' })).toBeVisible();
});
