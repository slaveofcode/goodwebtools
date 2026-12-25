import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// CPNS SKD practice test: full test with a deadline, resume, results, short practice.
const START = new Date('2027-01-05T09:00:00+07:00');

async function open(page: Page, path = '/tools/cpns-skd-simulator/') {
  await page.goto(path);
  // Not the first button: that is Share, which is ready before the tool itself.
  await waitForHydration(page.getByRole('button', { name: /^(Start full test|New test|Mulai)/ }).first());
}
const nav = (page: Page) => page.getByRole('navigation', { name: 'Question list' });

test('full test: answer, flag, reload, finish and see the scores per section', async ({ page }) => {
  await page.clock.install({ time: START });
  await open(page);
  await expect(page.getByTestId('needs')).toContainText('TWK at least 65, TIU at least 80, TKP at least 166');
  await expect(page.getByText('no connection with BKN')).toBeVisible();
  await page.getByRole('button', { name: 'Start full test' }).click();
  await expect(page.getByTestId('timer')).toHaveText(/01:(40:00|39:5\d)/);
  await expect(nav(page).getByRole('button')).toHaveCount(110);

  await page.getByTestId('option-2').click();
  await expect(page.getByTestId('feedback')).toHaveCount(0);
  await page.getByRole('button', { name: 'Flag as unsure' }).click();
  await expect(nav(page).getByRole('button', { name: '1, answered, flagged' })).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await nav(page).getByRole('button', { name: /^66,/ }).click();
  await page.getByTestId('option-0').click();
  // The clock stays in view below the site header while scrolling.
  await page.getByRole('button', { name: 'Finish test' }).scrollIntoViewIfNeeded();
  const bar = await page.getByTestId('timer').boundingBox();
  const header = await page.locator('header').first().boundingBox();
  expect(bar!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  const text = await page.getByTestId('question').innerText();

  await page.clock.fastForward('10:00');
  await page.reload();
  await waitForHydration(page.getByRole('button', { name: 'Finish test' }));
  await expect(page.getByTestId('timer')).toHaveText(/01:(30:00|29:[45]\d)/);
  await expect(page.getByTestId('answered')).toHaveText('2 of 110 answered');
  expect(await page.getByTestId('question').innerText()).toBe(text);

  await page.getByRole('button', { name: 'Finish test' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('108 questions are still blank. 1 flagged.');
  await page.getByRole('button', { name: 'Yes, finish' }).click();
  await expect(page.getByTestId('verdict')).toContainText('Below the passing grade for the General track');
  await expect(page.getByTestId('row-tkp')).toContainText(/[1-5] \/ 225/);
  await expect(page.getByTestId('row-tiu')).toContainText('0 / 175');
  await page.getByLabel('Show').selectOption('all');
  await expect(page.getByTestId('review').locator('> li')).toHaveCount(110);
  await page.getByLabel('Selection track').selectOption('papua');
  await expect(page.getByTestId('row-total')).toContainText('286');
});

test('the test is submitted by itself when the time is up, also while the page was closed', async ({ page }) => {
  await page.clock.install({ time: START });
  await open(page);
  await page.getByRole('button', { name: 'Start full test' }).click();
  await page.getByTestId('option-1').click();
  await page.clock.fastForward('01:40:01');
  await expect(page.getByText('Time ran out')).toBeVisible();
  await expect(page.getByTestId('verdict')).toBeVisible();

  await page.getByRole('button', { name: 'New test' }).click();
  await page.getByRole('button', { name: 'Start full test' }).click();
  await expect(page.getByTestId('timer')).toBeVisible();
  await page.goto('/');
  await page.clock.fastForward('03:00:00');
  await open(page);
  await expect(page.getByText('Time ran out')).toBeVisible();
});

test('130 minutes for blind applicants on the disability track', async ({ page }) => {
  await open(page);
  await page.getByLabel('Selection track').selectOption('disabilitas');
  await expect(page.getByTestId('needs')).toContainText('Total at least 286, TIU at least 60');
  await page.getByLabel(/I am blind/).check();
  await page.getByRole('button', { name: 'Start full test' }).click();
  await expect(page.getByTestId('timer')).toHaveText(/02:(10:00|09:5\d)/);
});

test('short practice explains each answer at once and adds up the points', async ({ page }) => {
  await open(page, '/id/tools/cpns-skd-simulator/');
  await page.getByRole('button', { name: 'Latihan TKP' }).click();
  await expect(page.getByTestId('timer')).toHaveCount(0);
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('option-0').click();
    const said = await page.getByTestId('feedback').innerText();
    sum += Number(said.match(/bernilai (\d) dari 5/)![1]);
    await page.getByTestId('option-1').click({ force: true });
    await expect(page.getByTestId('option-0')).toHaveAttribute('aria-pressed', 'true');
    if (i < 9) await page.getByRole('button', { name: 'Berikutnya', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Lihat hasil' }).click();
  await expect(page.getByTestId('practice-score')).toHaveText(`TKP: ${sum} dari 50 poin`);
});

test('works on a phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open(page);
  await page.getByRole('button', { name: 'Practise TIU' }).click();
  for (let i = 0; i < 10; i++) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    if (i < 9) await page.getByRole('button', { name: 'Next', exact: true }).click();
  }
  await page.getByTestId('option-0').click();
  await expect(page.getByTestId('feedback')).toContainText('Explanation');
});
