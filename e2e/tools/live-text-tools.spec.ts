import { test, expect, type Locator, type Page } from '@playwright/test';

// These text tools recompute their output live as the input/options change —
// there is no "Convert"/"Decode"/… button to click. Islands lazy-load via
// ToolHost, so a fill() made before hydration is discarded: re-fill until the
// live output confirms the island is mounted.
async function fillUntil(page: Page, input: Locator, value: string, check: () => Promise<void>) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await input.waitFor({ state: 'visible' });
  await expect(async () => {
    await input.fill(value);
    await check();
  }).toPass({ timeout: 30_000 });
}

test('code beautify formats as you type and on language change', async ({ page }) => {
  await page.goto('/tools/code-beautify');
  const out = page.getByTestId('beautify-output');
  await fillUntil(page, page.getByPlaceholder('Paste your code…'), 'const a={b:1}', async () => {
    await expect(out).toHaveValue('const a = { b: 1 };\n', { timeout: 5000 });
  });
  await expect(page.getByRole('button', { name: 'Beautify' })).toHaveCount(0);

  await page.locator('select').first().selectOption('json');
  await page.getByPlaceholder('Paste your code…').fill('{"a":[1,2]}');
  await expect(out).toHaveValue(/"a": \[1, 2\]/, { timeout: 10_000 });
});

test('minifier minifies live and re-runs on language switch', async ({ page }) => {
  await page.goto('/tools/minifier');
  const input = page.locator('textarea:not([readonly])').first();
  const out = page.getByTestId('minify-output');
  await fillUntil(page, input, 'a {  color : red ;  }', async () => {
    await expect(out).toHaveValue(/a\{color:red\}/, { timeout: 5000 });
  });
  await expect(page.getByRole('button', { name: 'Minify', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'JavaScript' }).click();
  await input.fill('function add(first, second) {\n  return first + second;\n}\nconsole.log(add(1, 2));');
  await expect(out).not.toHaveValue(/\n/, { timeout: 10_000 });
  await expect(out).toHaveValue(/console\.log/);
});

test('html ↔ markdown converts live and swap feeds output back', async ({ page }) => {
  await page.goto('/tools/html-markdown');
  const input = page.locator('textarea:not([readonly])').first();
  const out = page.getByTestId('htmlmd-output');
  await fillUntil(page, input, '<h2>Title</h2><p>Some <em>text</em></p>', async () => {
    await expect(out).toHaveValue(/## Title/, { timeout: 5000 });
  });
  await expect(page.getByRole('button', { name: 'Convert', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(page.getByText('Markdown → HTML', { exact: true })).toBeVisible();
  await expect(out).toHaveValue(/<h2>Title<\/h2>/, { timeout: 10_000 });
});

test('jwt decode decodes as you type and flags malformed tokens', async ({ page }) => {
  await page.goto('/tools/jwt-decode');
  const input = page.getByRole('textbox', { name: 'JWT' });
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0In0.sig';
  await fillUntil(page, input, token, async () => {
    await expect(page.getByText('"sub": "1234"')).toBeVisible({ timeout: 2000 });
  });
  await expect(page.getByRole('button', { name: 'Decode' })).toHaveCount(0);

  await input.fill('nodots');
  await expect(page.getByText(/Not a valid JWT/)).toBeVisible();
  await input.fill('');
  await expect(page.getByText(/Not a valid JWT/)).toHaveCount(0);
});

test('timestamp converts as you type', async ({ page }) => {
  await page.goto('/tools/timestamp');
  const input = page.getByLabel('Unix timestamp or date string');
  await fillUntil(page, input, '1700000000', async () => {
    await expect(page.getByText('2023-11-14T22:13:20.000Z')).toBeVisible({ timeout: 2000 });
  });
  await expect(page.getByText(/Detected numeric input as/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Convert', exact: true })).toHaveCount(0);

  await input.fill('not a date');
  await expect(page.getByText('Could not parse that as a date or Unix timestamp.')).toBeVisible();
});

test('vcard ↔ csv converts live', async ({ page }) => {
  await page.goto('/tools/vcard-csv');
  const input = page.locator('textarea:not([readonly])').first();
  const out = page.getByTestId('vcard-output');
  const vcf = 'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nEMAIL:ada@example.com\nEND:VCARD';
  await fillUntil(page, input, vcf, async () => {
    await expect(out).toHaveValue(/Ada Lovelace,ada@example\.com/, { timeout: 2000 });
  });
  await expect(page.getByText('· 1 contact')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Convert', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Swap' }).click();
  await expect(out).toHaveValue(/BEGIN:VCARD[\s\S]*FN:Ada Lovelace/);
});

test('lorem ipsum regenerates on option change; New text re-rolls', async ({ page }) => {
  await page.goto('/tools/lorem-ipsum');
  const out = page.getByTestId('lorem-output');
  const unit = page.locator('select').first();
  await page.waitForLoadState('networkidle').catch(() => {});
  await expect(out).toHaveValue(/^Lorem ipsum/, { timeout: 30_000 });

  await expect(async () => {
    await unit.selectOption('words');
    await page.locator('input[type="number"]').fill('5');
    await expect(out).toHaveValue(/^Lorem ipsum \S+ \S+ \S+\.?$/, { timeout: 2000 });
  }).toPass({ timeout: 30_000 });

  await page.locator('input[type="number"]').fill('40');
  const before = await out.inputValue();
  await page.getByRole('button', { name: 'New text' }).click();
  await expect(out).not.toHaveValue(before);
});
