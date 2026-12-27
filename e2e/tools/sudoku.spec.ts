import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

const SOLUTION = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
/** A saved game with the cells in `open` still empty. */
async function openWith(page: Page, open: number[], path = '/tools/sudoku/', level = 'Easy') {
  const solution = [...SOLUTION].map(Number), puzzle = solution.map((v, i) => (open.includes(i) ? 0 : v));
  await page.addInitScript(s => { if (!sessionStorage.getItem('set')) { localStorage.setItem('gwt:sudoku:v1', s); sessionStorage.setItem('set', '1'); } }, JSON.stringify({ level: 'easy', puzzle, solution, grid: puzzle, notes: Array(81).fill(0), hints: 0, seconds: 65 }));
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: level, exact: true }));
}
const cell = (page: Page, i: number) => page.locator(`[data-cell="${i}"]`);

test('notes, mistakes, undo, hint and a win', async ({ page }) => {
  await openWith(page, [0, 1, 80]);
  await expect(page.getByTestId('left')).toHaveText('3');
  await cell(page, 0).click();
  await page.keyboard.press('n');
  await page.keyboard.press('5');
  await page.keyboard.press('3');
  await expect(cell(page, 0)).toHaveText('35');
  await page.keyboard.press('n');
  await page.keyboard.press('3'); // the row has no 3 yet, so this is wrong but no clash
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByTestId('message')).toContainText('mistake');
  await cell(page, 0).click();
  await page.keyboard.press('Control+z');
  await expect(cell(page, 0)).toHaveText('35');
  await page.keyboard.press('5');
  await page.keyboard.press('ArrowRight');
  await expect(cell(page, 1)).toBeFocused();
  await page.keyboard.press('3');
  await page.reload();
  await expect(page.getByTestId('left')).toHaveText('1');
  await cell(page, 80).click();
  await page.getByRole('button', { name: 'Enter 9' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Solved!' })).toContainText('Easy in 1:');
  await expect(page.getByTestId('best')).toHaveText(/^1:\d\d$/);
  await page.getByRole('button', { name: 'Next puzzle' }).click();
  await expect.poll(async () => Number(await page.getByTestId('left').textContent())).toBeGreaterThan(38);
});

test('a hint says why', async ({ page }) => {
  await openWith(page, [30, 31, 0]);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByTestId('message')).toHaveText(/has only one place left|Only \d fits/);
  await expect(page.getByTestId('left')).toHaveText('2');
});

test('the Indonesian page fits a phone and makes an expert puzzle', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await openWith(page, [80], '/id/tools/sudoku/', 'Mudah');
  await page.getByRole('button', { name: 'Ahli' }).click();
  await expect.poll(async () => Number(await page.getByTestId('left').textContent())).toBeGreaterThan(40);
  await page.getByRole('button', { name: 'Jeda' }).click();
  await expect(page.getByText('Dijeda')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
