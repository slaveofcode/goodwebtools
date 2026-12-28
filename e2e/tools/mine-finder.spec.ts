import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

/** A 4 × 3 field with mines in the first and last cell; the top right area is open. */
const saved = () => {
  const mine = Array(12).fill(false); mine[0] = mine[11] = true;
  const open = Array(12).fill(false); [1, 2, 3, 5, 6, 7].forEach(i => { open[i] = true; });
  return JSON.stringify({ level: 'easy', seconds: 59, field: { w: 4, h: 3, mines: 2, placed: true, mine, open, flag: Array(12).fill(false), state: 'playing', hit: [] } });
};
async function start(page: Page, store: string | null, path = '/tools/mine-finder/', button = 'Medium') {
  await page.addInitScript(s => { if (s && !sessionStorage.getItem('set')) { localStorage.setItem('gwt:mine-finder:v1', s); sessionStorage.setItem('set', '1'); } }, store);
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button, exact: true }));
  // The saved field replaces the empty one just after that.
  if (store) await expect(page.locator('[data-i]')).toHaveCount(12);
}
const cell = (page: Page, i: number) => page.locator(`[data-i="${i}"]`);

test('flags, opens around a number and wins', async ({ page }) => {
  await start(page, saved());
  await expect(page.getByTestId('left')).toHaveText('2');
  await cell(page, 0).click({ button: 'right' });
  await expect(cell(page, 0)).toHaveAttribute('aria-label', 'Row 1, column 1: flag');
  await expect(page.getByTestId('left')).toHaveText('1');
  await cell(page, 0).click(); // a flag protects the cell
  await cell(page, 5).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await cell(page, 5).click(); // its one mine has a flag: opens the cells around it
  await cell(page, 10).click();
  await expect(page.getByTestId('status')).toContainText('All clear! Easy in');
  await expect(page.getByTestId('best')).not.toHaveText('–');
});

test('the first click is safe', async ({ page }) => {
  await start(page, null);
  for (let k = 0; k < 3; k++) {
    await cell(page, 40).click();
    await expect(cell(page, 40)).toHaveAttribute('aria-label', 'Row 5, column 5: empty');
    page.once('dialog', d => void d.accept());
    await page.getByRole('button', { name: 'Easy' }).click();
  }
});

test('a mine ends the game', async ({ page }) => {
  await start(page, saved());
  await cell(page, 11).click();
  await expect(page.getByTestId('status')).toContainText('That was a mine.');
  await page.getByTestId('status').getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('[data-i]')).toHaveCount(81);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true });
  test('the Indonesian page: flag mode, long press, and the field fits', async ({ page }) => {
    await start(page, null, '/id/tools/mine-finder/', 'Sulit');
    await page.getByRole('button', { name: 'Sulit', exact: true }).tap();
    await expect(page.locator('[data-i]')).toHaveCount(240);
    await page.getByRole('button', { name: 'Bendera', exact: true }).tap();
    await cell(page, 3).tap();
    await expect(cell(page, 3)).toHaveAttribute('aria-label', 'Baris 1, kolom 4: bendera');
    await page.getByRole('button', { name: 'Buka', exact: true }).tap();
    await cell(page, 20).scrollIntoViewIfNeeded();
    const b = (await cell(page, 20).boundingBox())!, cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 8, y: b.y + 8 }] });
    await expect(cell(page, 20)).toHaveAttribute('aria-label', /bendera/);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(350);
    await expect(cell(page, 20)).toHaveAttribute('aria-label', /bendera/);
    await cell(page, 100).tap(); // a tap soon after a long press still works
    await expect(cell(page, 100)).toHaveAttribute('aria-label', /kosong/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
