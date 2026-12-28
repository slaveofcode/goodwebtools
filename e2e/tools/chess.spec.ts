import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

async function open(page: Page, saved: { moves: string[]; mode: string; me: 'w' | 'b' } | null, path = '/tools/chess/', button = 'New game') {
  await page.addInitScript(s => {
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    if (s && !sessionStorage.getItem('set')) { localStorage.setItem('gwt:chess:v1', s); sessionStorage.setItem('set', '1'); }
  }, saved && JSON.stringify(saved));
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}
const sq = (page: Page, s: string) => page.locator(`[data-sq="${s}"]`);
const status = (page: Page) => page.getByTestId('status');

test('two players: tap, drag and keyboard, up to checkmate', async ({ page }) => {
  await open(page, { moves: [], mode: 'two', me: 'w' });
  await sq(page, 'f2').click();
  await expect(sq(page, 'f4')).toHaveAttribute('aria-label', 'f4: empty, can move here');
  await sq(page, 'f3').click();
  await sq(page, 'e7').dragTo(sq(page, 'e5'));
  await expect(sq(page, 'e5')).toHaveAttribute('aria-label', 'e5: Black pawn');
  await sq(page, 'g2').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await sq(page, 'd8').click();
  await sq(page, 'h4').click();
  await expect(status(page)).toHaveText('Black wins by checkmate');
  await expect(page.getByTestId('moves').locator('li')).toHaveText(['1.f3e5', '2.g4♕h4#']);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PGN', exact: true }).click()]);
  expect(fs.readFileSync(await dl.path(), 'utf8')).toContain('1. f3 e5 2. g4 Qh4# 0-1');
  await page.reload();
  await expect(status(page)).toHaveText('Black wins by checkmate');
  await page.getByRole('button', { name: 'Take back' }).click();
  await expect(status(page)).toHaveText('Black to move');
});

test('the computer answers, gives hints and moves can be taken back', async ({ page }) => {
  await open(page, { moves: [], mode: 'medium', me: 'w' });
  await sq(page, 'e2').click();
  await sq(page, 'e4').click();
  await expect(status(page)).toHaveText(/Your move$/, { timeout: 15_000 });
  await expect(page.getByTestId('moves').locator('li')).toHaveText(/^1\.e4\S+$/);
  await page.getByRole('button', { name: 'Hint' }).click();
  await expect(status(page)).toContainText('Try ', { timeout: 15_000 });
  await page.getByRole('button', { name: 'Take back' }).click();
  await expect(sq(page, 'e2')).toHaveAttribute('aria-label', 'e2: White pawn');
  await expect(status(page)).toHaveText('Your move');
});

test('castling, en passant and promotion', async ({ page }) => {
  // White pawn on b7 after b2-b4-b5, a7-a5, b5xa6 e.p., a6xb7; kings' side cleared for castling.
  await open(page, { moves: ['b2b4', 'h7h6', 'b4b5', 'a7a5'], mode: 'two', me: 'w' });
  await sq(page, 'b5').click();
  await sq(page, 'a6').click();
  await expect(sq(page, 'a5')).toHaveAttribute('aria-label', 'a5: empty');
  const go = async (...m: string[]) => { for (const x of m) { await sq(page, x.slice(0, 2)).click(); await sq(page, x.slice(2)).click(); } };
  await go('h6h5', 'g1f3', 'h5h4', 'g2g3', 'h4h3', 'f1h3', 'g7g6', 'e1g1', 'g6g5', 'a6b7', 'g5g4');
  await expect(sq(page, 'f1')).toHaveAttribute('aria-label', 'f1: White rook');
  await go('b7a8');
  await page.getByRole('dialog').getByRole('button', { name: 'knight' }).click();
  await expect(sq(page, 'a8')).toHaveAttribute('aria-label', 'a8: White knight');
});

test('the Indonesian page fits a phone; the computer opens as White', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, null, '/id/tools/chess/', 'Main baru');
  await page.getByRole('button', { name: 'Hitam', exact: true }).click();
  await expect(status(page)).toHaveText('Giliran Anda', { timeout: 15_000 });
  await expect(page.getByTestId('moves').locator('li')).toHaveCount(1);
  // The board is turned: h1 is in the top left corner.
  expect((await sq(page, 'h1').boundingBox())!.y).toBeLessThan((await sq(page, 'h8').boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
