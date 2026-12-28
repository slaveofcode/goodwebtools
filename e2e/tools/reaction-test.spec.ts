import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Reaction time: five rounds, early clicks, sound mode.
async function open(page: Page, path = '/tools/reaction-test/') {
  await page.addInitScript(() => { Math.random = () => 0; }); // always the shortest wait, 1.5 s
  await page.goto(path);
  await waitForHydration(page.getByTestId('pad'));
}
/** Press like a person: 150 ms after the signal, timed inside the page. */
const reactInPage = (page: Page) => page.getByTestId('pad').evaluate(el => new Promise<void>(done => {
  const press = () => setTimeout(() => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse', button: 0 })); done(); }, 150);
  if ((el as HTMLElement).dataset.state === 'now') { press(); return; }
  new MutationObserver((_, o) => { if ((el as HTMLElement).dataset.state === 'now') { o.disconnect(); press(); } }).observe(el, { attributes: true });
}));

test('five rounds, an early click is repeated, and the median is kept', async ({ page }) => {
  await open(page);
  const pad = page.getByTestId('pad');
  await pad.click();
  await expect(pad).toContainText('Wait…');
  await pad.click();
  await expect(pad).toContainText('Too soon!');
  for (let i = 0; i < 5; i++) {
    await pad.click();
    await reactInPage(page);
  }
  await expect(page.getByTestId('result')).toContainText('Median of five');
  const ms = Number((await page.getByTestId('result').locator('b').textContent())!.replace(/\D/g, ''));
  expect(ms).toBeGreaterThanOrEqual(110);
  expect(ms).toBeLessThan(600);
  await expect(page.getByTestId('rounds')).not.toContainText('–');
  await page.reload();
  await expect(page.getByTestId('records')).toContainText(`Colour ${ms} ms`);
});

test('the Indonesian sound test does not show the signal, and takes the spacebar', async ({ page }) => {
  await open(page, '/id/tools/reaction-test/');
  await page.getByRole('button', { name: 'Suara', exact: true }).click();
  const pad = page.getByTestId('pad');
  await pad.focus();
  await page.keyboard.press('Space');
  await expect(pad).toHaveAttribute('data-state', 'now');
  await expect(pad).toContainText('Tunggu…');
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
  await expect(pad).toContainText('Putaran 1 dari 5');
});

test('no reaction at all', async ({ page }) => {
  await open(page);
  await page.getByTestId('pad').click();
  await expect(page.getByTestId('pad')).toContainText('No reaction for three seconds', { timeout: 8000 });
});
