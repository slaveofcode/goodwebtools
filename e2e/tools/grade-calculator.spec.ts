import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Grade calculator: weights, what is needed on the final, odd weights and the letter scale.
async function open(page: Page, path = '/tools/grade-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('parts').locator('input').first());
}

test('shows the grade so far and what the final exam must score', async ({ page }) => {
  await open(page);
  await page.getByLabel('Start from').selectOption('uts-uas');
  await expect(page.getByTestId('current')).toHaveText('No scores yet');
  await page.getByLabel('Score 1').fill('80');
  await page.getByLabel('Score 2').fill('70');
  await expect(page.getByTestId('current')).toContainText('75');
  await expect(page.getByTestId('final')).toHaveText('Waiting for ungraded parts');
  await expect(page.getByTestId('range')).toContainText('between 45 and 85');
  await expect(page.getByTestId('needed')).toContainText('You need 87.5 / 100 (87.5%) on the last part.');
  await page.getByLabel('Final grade I want').fill('90');
  await expect(page.getByTestId('needed')).toContainText('Not reachable any more');
  await expect(page.getByTestId('needed')).toContainText('The best final grade you can still get is 85.');
  await page.getByLabel('Final grade I want').fill('45');
  await expect(page.getByTestId('needed')).toContainText('Already secured');
  await page.getByLabel('Score 3').fill('90');
  await expect(page.getByTestId('final')).toContainText('81 (B-)');
  await expect(page.locator('[data-letter="A"]')).toContainText('Missed');
});

test('weights that miss 100% are flagged and can be scaled; the draft survives a reload', async ({ page }) => {
  await open(page);
  await page.getByLabel('Start from').selectOption('uts-uas');
  await page.getByRole('button', { name: 'Remove UAS' }).click();
  await expect(page.getByTestId('weight-warning')).toContainText('add up to 60%');
  await page.getByRole('button', { name: 'Scale to 100%' }).click();
  await expect(page.getByTestId('weight-warning')).toBeHidden();
  await expect(page.getByLabel('Weight (%) 1')).toHaveValue('50');
  await page.getByLabel('Out of 1').fill('0');
  await expect(page.getByRole('alert')).toContainText('Tugas');
  await page.reload();
  await waitForHydration(page.getByTestId('parts').locator('input').first());
  await expect(page.getByLabel('Weight (%) 2')).toHaveValue('50');
});

test('the letter scale can be changed', async ({ page }) => {
  await open(page, '/id/tools/grade-calculator/');
  for (const [i, v] of [[1, '87,5'], [2, '80'], [3, '78']] as const) await page.getByLabel(`Nilai ${i}`, { exact: true }).fill(v);
  await expect(page.getByTestId('final')).toContainText('81,45 (A)');
  await page.getByLabel('Mulai dari 1', { exact: true }).fill('85');
  await expect(page.getByTestId('final')).toContainText('81,45 (AB)');
  await page.getByLabel('Mulai dari 2', { exact: true }).fill('85');
  await expect(page.getByRole('alert')).toContainText('hanya boleh dipakai sekali');
  await expect(page.getByRole('link', { name: 'Hitung IPK Anda' })).toHaveAttribute('href', /\/id\/tools\/gpa-calculator/);
});
