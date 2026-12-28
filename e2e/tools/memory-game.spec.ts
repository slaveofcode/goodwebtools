import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

async function open(page: Page, path = '/tools/memory-game/', button = '1 player') {
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}
const cards = (page: Page) => page.getByTestId('board').getByRole('button');
/** Positions of each pair, read from the page. */
async function pairs(page: Page): Promise<number[][]> {
  const ids = await cards(page).evaluateAll(b => b.map(x => x.getAttribute('data-pair')!));
  return [...new Set(ids)].map(id => ids.flatMap((x, i) => (x === id ? [i] : [])));
}

test('one player finds all pairs and sets a record', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '12', exact: true }).click();
  await expect(cards(page)).toHaveCount(12);
  const p = await pairs(page);
  await cards(page).nth(p[0][0]).click();
  await cards(page).nth(p[1][0]).click();
  await expect(page.getByTestId('tries')).toHaveText('1');
  await expect(cards(page).nth(p[0][0])).toHaveAttribute('aria-label', /closed$/); // turns back by itself
  await cards(page).nth(0).focus();
  await page.keyboard.press('Enter');
  await expect(cards(page).nth(0)).not.toHaveAttribute('aria-label', /closed$/);
  const mate = p.find(x => x.includes(0))!.find(x => x !== 0)!;
  await cards(page).nth(mate).click();
  await expect(cards(page).nth(0)).toHaveAttribute('aria-label', /found$/);
  for (const [a, b] of p) if (a !== 0 && b !== 0) { await cards(page).nth(a).click(); await cards(page).nth(b).click(); }
  await expect(page.getByTestId('result')).toContainText('7 tries');
  await expect(page.getByRole('img', { name: '3 of 3 stars' })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('best')).toHaveText('7');
});

test('the Indonesian page for two players fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '/id/tools/memory-game/', '2 pemain');
  await page.getByRole('button', { name: '2 pemain' }).click();
  await page.getByRole('button', { name: '36', exact: true }).click();
  await expect(cards(page)).toHaveCount(36);
  const p = await pairs(page);
  await cards(page).nth(p[0][0]).click();
  await cards(page).nth(p[0][1]).click();
  await expect(page.getByTestId('score-1')).toHaveText('1');
  await expect(page.getByTestId('turn')).toHaveText('Giliran pemain 1');
  await cards(page).nth(p[1][0]).click();
  await cards(page).nth(p[2][0]).click();
  await expect(page.getByTestId('turn')).toHaveText('Giliran pemain 2');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
