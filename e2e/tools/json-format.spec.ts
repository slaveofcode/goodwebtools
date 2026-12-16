import { test, expect } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Text copied from a terminal or log often carries a raw line break inside a string.
const WRAPPED = '{"app":"com.example.demo","id":"1:2345:andr\noid:abc"}';

test('JSON Formatter repairs a line break inside a string and can join it instead', async ({ page }) => {
  await page.goto('/tools/json-format');
  await waitForHydration(page.getByLabel('Input JSON'));
  await page.getByLabel('Input JSON').fill(WRAPPED);
  await page.getByRole('button', { name: 'Format (2 spaces)' }).click();

  const note = page.getByTestId('json-repair-note');
  await expect(note).toContainText('1 line break inside text kept as \\n');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('pre.hljs')).toContainText('"id": "1:2345:andr\\noid:abc"');

  await note.getByRole('button', { name: /remove the line breaks instead/i }).click();
  await expect(note).toContainText('1 line break inside text removed');
  await expect(page.locator('pre.hljs')).toContainText('"id": "1:2345:android:abc"');
});

test('JSON Formatter still reports JSON it cannot repair', async ({ page }) => {
  await page.goto('/tools/json-format');
  await waitForHydration(page.getByLabel('Input JSON'));
  await page.getByLabel('Input JSON').fill('{"a": }');
  await page.getByRole('button', { name: 'Format (2 spaces)' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByTestId('json-repair-note')).toHaveCount(0);
});
