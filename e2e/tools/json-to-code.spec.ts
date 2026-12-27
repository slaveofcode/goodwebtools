import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Types from JSON in several languages.
async function open(page: Page, path = '/tools/json-to-code/', label = 'JSON sample') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label, { exact: true }));
}

test('TypeScript with optional keys and null, then Go and Pydantic', async ({ page }) => {
  await open(page);
  const code = page.getByTestId('code');
  await expect(code).toContainText('export type User = UserItem[];');
  await expect(code).toContainText('email: string | null;');
  await expect(code).toContainText('zip?: string;');
  await page.getByLabel('Written as').selectOption('type');
  await expect(code).toContainText('export type Address = {');
  await page.getByLabel('Name of the main type').fill('customer list');
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(code).toContainText('type CustomerList []CustomerListItem');
  await expect(code).toContainText('*string');
  await page.getByRole('button', { name: 'Python (Pydantic)' }).click();
  await expect(code).toContainText('class CustomerListItem(BaseModel):');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  expect(dl.suggestedFilename()).toBe('types.py');
  expect(readFileSync((await dl.path())!, 'utf8')).toContain('score: float | None = None');
});

test('bad JSON is named, almost-JSON is handled', async ({ page }) => {
  await open(page);
  await page.getByLabel('JSON sample', { exact: true }).fill('{"a": }');
  await expect(page.getByRole('alert')).toContainText('This is not valid JSON');
  await page.getByLabel('JSON sample', { exact: true }).fill('{"a": 1,} // note');
  await expect(page.getByTestId('code')).toContainText('a: number;');
  await expect(page.getByText('They were handled for you')).toBeVisible();
  await page.getByLabel('JSON sample', { exact: true }).fill('');
  await expect(page.getByText('Paste a JSON sample to get its types.')).toBeVisible();
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/json-to-code/', 'Contoh JSON');
  await page.getByRole('button', { name: 'Rust (serde)' }).click();
  await expect(page.getByTestId('code')).toContainText('pub email: Option<String>,');
  await expect(page.getByText('Perlu crate serde')).toBeVisible();
});
