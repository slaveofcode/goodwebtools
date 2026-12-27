import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

async function open(page: Page, path = '/tools/tic-tac-toe/', button = 'Two players') {
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}

test('two players: X wins, the score is kept', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Two players' }).click();
  for (const [r, c] of [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3]]) await page.getByRole('button', { name: `Row ${r}, column ${c}: empty` }).click();
  await expect(page.getByTestId('status')).toHaveText('X wins!');
  await expect(page.getByTestId('score-x')).toHaveText('1');
  await page.reload();
  await expect(page.getByTestId('score-x')).toHaveText('1');
  await expect(page.getByTestId('status')).toHaveText('X to move');
});

test('the hard computer answers and does not lose, by keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Computer: hard' }).click();
  await page.getByRole('button', { name: 'Row 2, column 2: empty' }).focus();
  for (let turn = 0; turn < 5; turn++) {
    const status = page.getByTestId('status');
    await expect(status).not.toHaveText('The computer is thinking');
    if (!(await status.textContent())!.startsWith('Your turn')) break;
    // Number pad order: 7 8 9 is the top row.
    const free = await page.getByRole('group', { name: 'Board' }).getByRole('button').evaluateAll(b => b.findIndex(x => x.getAttribute('aria-label')!.endsWith('empty')));
    await page.keyboard.press(String([7, 8, 9, 4, 5, 6, 1, 2, 3][free]));
  }
  await expect(page.getByTestId('status')).toHaveText(/The computer wins\.|A draw\./);
});

test('the Indonesian page fits a phone and the computer can start', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/tic-tac-toe/', 'Dua pemain');
  await page.getByRole('button', { name: 'O', exact: true }).click();
  await expect(page.getByTestId('status')).toHaveText('Giliran Anda (O)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
