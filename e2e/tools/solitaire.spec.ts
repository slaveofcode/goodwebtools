import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

/** "KH" → card number; suits are S H C D. */
const c = (t: string) => 'SHCD'.indexOf(t.slice(-1)) * 13 + ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(t.slice(0, -1));
/** Nearly finished: queens and kings are on the table, all below is on the piles. */
const late = () => {
  const p = (down: string[], up: string[]) => ({ down: down.map(c), up: up.map(c) });
  return JSON.stringify({ seconds: 5, game: { stock: [c('KC')], waste: [], found: [11, 12, 11, 12], tab: [p([], ['KH']), p(['KS'], ['QC']), p([], ['QS']), p([], ['KD']), p([], []), p([], []), p([], [])], three: false, moves: 90 } });
};
async function open(page: Page, store: string | null, path = '/tools/solitaire/', button = 'Hint') {
  await page.addInitScript(s => { if (s && !sessionStorage.getItem('set')) { localStorage.setItem('gwt:solitaire:v1', s); sessionStorage.setItem('set', '1'); } }, store);
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}

test('drag, tap, undo, finish and win', async ({ page }) => {
  await open(page, late());
  await page.getByTestId('t2').getByRole('button').dragTo(page.getByTestId('t0'));
  await expect(page.getByTestId('t0').getByRole('button')).toHaveCount(2);
  await expect(page.getByTestId('moves')).toHaveText('91');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('t2').getByRole('button', { name: 'queen of spades' })).toBeVisible();
  await page.getByRole('button', { name: 'queen of clubs' }).click(); // up to its pile; the king below turns over
  await expect(page.getByTestId('f2')).toHaveAttribute('aria-label', 'Pile for clubs, 12 of 13');
  await expect(page.getByRole('button', { name: 'king of spades' })).toBeVisible();
  await page.getByTestId('stock').click();
  await expect(page.getByTestId('waste')).toHaveAttribute('aria-label', 'king of clubs');
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByText('You won!')).toBeVisible();
  await expect(page.getByTestId('wins')).toHaveText('1');
  await page.getByText('You won!').locator('..').getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('[data-card]')).toHaveCount(7);
});

test('keyboard: pick a place, hint and draw three', async ({ page }) => {
  await open(page, late());
  await page.getByRole('button', { name: 'queen of spades' }).focus();
  await page.keyboard.press('m');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('t0').getByRole('button')).toHaveCount(2);
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('t0').getByRole('button')).toHaveCount(1);
  await page.keyboard.press('d');
  await expect(page.getByTestId('waste')).toBeVisible();
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(page.getByTestId('note')).toHaveText('Move the marked card.');
  page.once('dialog', d => void d.accept());
  await page.getByRole('button', { name: 'Draw 3' }).click();
  await page.getByTestId('stock').click();
  await expect(page.getByTestId('stock')).toHaveAttribute('aria-label', 'Stock, 21 cards');
  await page.reload();
  await expect(page.getByTestId('stock')).toHaveAttribute('aria-label', 'Stock, 21 cards');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true });
  test('the Indonesian page fits and plays by touch', async ({ page }) => {
    await open(page, late(), '/id/tools/solitaire/', 'Petunjuk');
    await page.getByRole('button', { name: 'queen keriting' }).tap();
    await expect(page.getByTestId('f2')).toHaveAttribute('aria-label', 'Tumpukan keriting, 12 dari 13');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
