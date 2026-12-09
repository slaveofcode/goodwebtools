import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Font Converter UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real font.py / pyftsubset on the real kernel were checked against the shipped image by hand.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; delayMs?: number; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/font-convert/') {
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

const ascii = (s: string) => [...Buffer.from(s, 'latin1')];
const woff2 = ascii('wOF2').concat([0, 0, 0, 0, 0, 0, 0, 0]);
const ttfFile = (name: string) => ({ name, mimeType: 'font/ttf', buffer: Buffer.from([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]) });
const otfFile = (name: string) => ({ name, mimeType: 'font/otf', buffer: Buffer.from('OTTO\0\0\0\0\0\0\0\0', 'latin1') });

test('converts a .ttf to WOFF2 (default) and downloads it with sizes shown', async ({ page }) => {
  await open(page, [{ match: '^python3 /usr/share/gwt/font\\.py face\\.ttf face\\.woff2 woff2$', files: { 'face.woff2': woff2 } }]);
  await page.locator('input[type=file]').setInputFiles(ttfFile('face.ttf'));
  await expect(page.getByTestId('font-files')).toContainText('face.ttf');
  await page.getByRole('button', { name: 'Convert font', exact: true }).click();
  await expect(page.getByTestId('font-status')).toHaveText('Converted 1 font.');
  await expect(page.getByTestId('font-results')).toContainText('face.woff2');
  await expect(page.getByTestId('font-results')).toContainText('12 B → 12 B');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download face.woff2' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('face.woff2');
  expect(readFileSync(await file.path()).subarray(0, 4).toString('latin1')).toBe('wOF2');
});

test('a plain output keeps the outline type (CFF -> .otf) and a subset goes through pyftsubset with one --text argument', async ({ page }) => {
  await open(page, [{ match: '^pyftsubset face\\.otf --text=Hi there --output-file=face-subset\\.otf$', files: { 'face-subset.otf': ascii('OTTO') } }]);
  await page.locator('input[type=file]').setInputFiles(otfFile('face.otf'));
  await page.getByLabel('Output format').selectOption('plain');
  await page.getByLabel(/Keep only some characters/).fill('Hi there');
  await page.getByRole('button', { name: 'Convert font', exact: true }).click();
  await expect(page.getByTestId('font-status')).toHaveText('Converted 1 font.');
  await expect(page.getByRole('button', { name: 'Download face-subset.otf' })).toBeVisible();
});

test('subset to WOFF passes --flavor, and rejects control characters', async ({ page }) => {
  await open(page, [{ match: '^pyftsubset a\\.ttf --text=ABC --flavor=woff --output-file=a-subset\\.woff$', files: { 'a-subset.woff': ascii('wOFF') } }]);
  await page.locator('input[type=file]').setInputFiles(ttfFile('a.ttf'));
  await page.getByLabel('Output format').selectOption('woff');
  const box = page.getByLabel(/Keep only some characters/);
  await box.fill('A\tB');
  await expect(page.getByRole('alert').filter({ hasText: 'control characters' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Convert font', exact: true })).toBeDisabled();
  await box.fill('ABC');
  await page.getByRole('button', { name: 'Convert font', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Download a-subset.woff' })).toBeVisible();
});

test('Keep basic Latin fills the 95 printable ASCII characters', async ({ page }) => {
  await open(page, []);
  await page.locator('input[type=file]').setInputFiles(ttfFile('a.ttf'));
  await page.getByRole('button', { name: 'Keep basic Latin' }).click();
  await expect(page.getByLabel(/Keep only some characters/)).toHaveValue(/^ !"#.*~$/);
  await expect(page.getByText('95 characters')).toBeVisible();
});

test('several fonts download as one ZIP', async ({ page }) => {
  await open(page, [
    { match: '^python3 /usr/share/gwt/font\\.py a\\.ttf a\\.woff2 woff2$', files: { 'a.woff2': woff2 } },
    { match: '^python3 /usr/share/gwt/font\\.py b\\.otf b\\.woff2 woff2$', files: { 'b.woff2': woff2 } },
  ]);
  await page.locator('input[type=file]').setInputFiles([ttfFile('a.ttf'), otfFile('b.otf')]);
  await page.getByRole('button', { name: 'Convert 2 fonts', exact: true }).click();
  await expect(page.getByTestId('font-status')).toHaveText('Converted 2 fonts.');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download all as ZIP' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('fonts.zip');
  const zip = readFileSync(await file.path()).toString('latin1');
  expect(zip).toContain('a.woff2');
  expect(zip).toContain('b.woff2');
});

test('shows the stderr tail when fontTools fails', async ({ page }) => {
  await open(page, [{ match: '^python3 ', exitCode: 1, stderr: 'Traceback (most recent call last):\nfontTools.ttLib.TTLibError: Not a TrueType or OpenType font (not enough data)\n' }]);
  await page.locator('input[type=file]').setInputFiles(ttfFile('bad.ttf'));
  await page.getByRole('button', { name: 'Convert font', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Could not convert bad.ttf.');
  await expect(page.getByTestId('font-stderr')).toContainText('Not a TrueType or OpenType font');
  await expect(page.getByRole('button', { name: /^Download/ })).toHaveCount(0);
});

test('skips a file that is not a font, in Indonesian', async ({ page }) => {
  await open(page, [], '/id/tools/font-convert/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Konverter Font');
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'bukan font' })).toBeVisible();
});

test('colliding output names are made unique in a batch', async ({ page }) => {
  await open(page, [
    { match: '^python3 /usr/share/gwt/font\\.py a\\.ttf a\\.woff2 woff2$', files: { 'a.woff2': woff2 } },
    { match: '^python3 /usr/share/gwt/font\\.py a\\.otf a\\.woff2 woff2$', files: { 'a.woff2': woff2 } },
  ]);
  await page.locator('input[type=file]').setInputFiles([ttfFile('a.ttf'), otfFile('a.otf')]);
  await page.getByRole('button', { name: 'Convert 2 fonts', exact: true }).click();
  await expect(page.getByTestId('font-status')).toHaveText('Converted 2 fonts.');
  await expect(page.getByRole('button', { name: 'Download a.woff2' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download a-2.woff2' })).toBeVisible();
});

test('a running conversion shows the long-run note, elapsed seconds and Cancel', async ({ page }) => {
  await open(page, [{ match: '^python3 ', delayMs: 4000, files: { 'a.woff2': woff2 } }]);
  await page.locator('input[type=file]').setInputFiles(ttfFile('a.ttf'));
  await page.getByRole('button', { name: 'Convert font', exact: true }).click();
  const note = page.getByTestId('font-running');
  await expect(note).toContainText('Large fonts can take up to a minute each.');
  await expect(note).toContainText(/[1-9]s elapsed/);
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(page.getByTestId('font-status')).toHaveText('Converted 1 font.');
});
