import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

const DAY1 = new Date('2027-08-17T03:00:00Z');
async function open(page: Page, path = '/tools/flashcards/', label = 'New deck name') {
  await page.clock.setFixedTime(DAY1);
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('paste cards, study with the keyboard, and they return on the right day', async ({ page }) => {
  await open(page);
  await page.getByLabel('New deck name').fill('Words');
  await page.getByRole('button', { name: 'Create deck' }).click();
  await page.getByText('Paste or import a list').click();
  await page.getByRole('textbox', { name: 'Cards', exact: true }).fill('rumah\thouse\nmobil\tcar');
  await page.getByRole('button', { name: 'Add 2 cards' }).click();
  await expect(page.getByTestId('deck-counts')).toHaveText('2 cards · 0 to review · 2 new');
  await page.getByRole('button', { name: 'Study now' }).click();
  await expect(page.getByTestId('study-card')).toContainText('rumah');
  await expect(page.getByTestId('answer')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(page.getByTestId('answer')).toHaveText('house');
  await page.keyboard.press('1'); // forgot: comes back in this session
  await expect(page.getByTestId('study-card')).toContainText('mobil');
  await page.keyboard.press('Space');
  await page.keyboard.press('4');
  await expect(page.getByTestId('study-card')).toContainText('rumah');
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  await expect(page.getByTestId('session-done')).toContainText('You studied 2 cards.');
  await page.getByRole('button', { name: 'Back to Words' }).click();
  await expect(page.getByRole('button', { name: 'Nothing is due today' })).toBeDisabled();
  // The next day the "Good" card is due; the "Easy" one only after four days.
  await page.clock.setFixedTime(new Date(DAY1.getTime() + 86_400_000));
  await page.reload();
  await expect(page.getByTestId('deck-list')).toContainText('2 cards · 1 to review · 0 new');
});

test('add, edit, export and back up', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Try a sample deck' }).click();
  await page.getByLabel('Front', { exact: true }).fill('Question, "one"');
  await page.getByLabel('Back', { exact: true }).fill('Answer');
  await page.getByRole('button', { name: 'Add card' }).click();
  await expect(page.getByLabel('Front of card 7')).toHaveValue('Question, "one"');
  await page.getByRole('button', { name: 'Delete card 1' }).click();
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
  expect(csv.suggestedFilename()).toBe('capital-cities.csv');
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain('"Question, ""one""","Answer"');
  await page.getByRole('button', { name: 'All decks' }).click();
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Back up all decks' }).click()]);
  await page.locator('main input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(await json.path()) });
  await expect(page.getByTestId('deck-list').locator('li')).toHaveCount(2);
  await page.locator('main input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toContainText('not a flashcard backup');
});

test('the Indonesian page works by touch on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/flashcards/', 'Nama dek baru');
  await page.getByRole('button', { name: 'Coba dek contoh' }).click();
  await page.getByLabel('Tampilkan sisi belakang dulu').check();
  await page.getByRole('button', { name: 'Belajar sekarang' }).click();
  await expect(page.getByTestId('study-card')).toContainText('Tokyo');
  await page.getByTestId('study-card').click();
  await expect(page.getByTestId('answer')).toHaveText('Jepang');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole('button', { name: /Ingat/ }).click();
  await expect(page.getByTestId('progress')).toHaveText('2 dari 6');
});
