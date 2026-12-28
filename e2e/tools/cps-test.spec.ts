import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Clicks per second with a pointer and with the spacebar.
async function open(page: Page, path = '/tools/cps-test/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('pad'));
}

test('counts clicks, ignores those after the end and keeps the record', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: '1 s', exact: true }).click();
  const pad = page.getByTestId('pad');
  await expect(pad).toContainText('Click here to start');
  // Five clicks at once, then some after the second is over.
  await pad.evaluate(el => { for (let i = 0; i < 5; i++) el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 })); });
  await expect(page.getByTestId('count')).toHaveText('5');
  await expect(page.getByTestId('result')).toContainText('5.0 CPS');
  await pad.evaluate(el => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 })));
  await expect(page.getByTestId('count')).toHaveText('5');
  await expect(page.getByTestId('result')).toContainText('New personal best!');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('count')).toHaveText('0');
  await page.reload();
  await expect(page.getByTestId('records')).toContainText('1 s: 5.0 CPS');
  await page.getByRole('button', { name: 'Forget my records' }).click();
  await expect(page.getByTestId('records')).toContainText('1 s: none yet');
});

test('a real mouse, and right clicks do not count', async ({ page }) => {
  await open(page);
  const pad = page.getByTestId('pad');
  await pad.click({ button: 'right' });
  await expect(page.getByTestId('count')).toHaveText('0');
  await pad.click();
  await pad.click();
  await expect(page.getByTestId('count')).toHaveText('2');
  await expect(pad).toContainText('Keep going!');
});

test('the Indonesian page counts the spacebar without scrolling', async ({ page }) => {
  await open(page, '/id/tools/cps-test/');
  await page.getByRole('button', { name: 'Spasi', exact: true }).click();
  await page.getByRole('button', { name: '1 dtk', exact: true }).click();
  const before = await page.evaluate(() => scrollY);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Space');
  await expect(page.getByTestId('result')).toContainText('klik per detik');
  await expect(page.getByTestId('count')).toHaveText('3');
  expect(await page.evaluate(() => scrollY)).toBe(before);
});
