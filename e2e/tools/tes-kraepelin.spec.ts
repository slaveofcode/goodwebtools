import { test, expect, type Page } from '@playwright/test';

// Kraepelin / Pauli practice: timed columns, keyboard + number pad, results and indicators.
async function open(page: Page, path = '/tools/tes-kraepelin/') {
  await page.clock.install();
  await page.goto(path);
  await page.waitForFunction(() => {
    const b = document.querySelector('[data-testid="kr-start"]');
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
}

async function answerPair(page: Page, how: 'key' | 'pad', wrong = false) {
  const a = Number(await page.getByTestId('pair-a').textContent());
  const b = Number(await page.getByTestId('pair-b').textContent());
  const d = String(((a + b) % 10 + (wrong ? 1 : 0)) % 10);
  if (how === 'key') await page.keyboard.press(d);
  else await page.getByRole('group', { name: 'Number pad' }).getByRole('button', { name: d, exact: true }).click();
}

test('Kraepelin: answers are scored, the column switches on time, results show the indicators', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Custom' }).click();
  await page.getByLabel('Columns').fill('2');
  await page.getByLabel('Seconds per column').fill('5');
  await expect(page.getByText('Takes 10 s.')).toBeVisible();
  await page.getByTestId('kr-start').click();
  await expect(page.getByTestId('kr-column')).toHaveText('Column 1 / 2');
  for (let i = 0; i < 4; i++) await answerPair(page, 'key');
  await answerPair(page, 'pad');
  await page.clock.runFor(5200);
  await expect(page.getByTestId('kr-column')).toHaveText('Column 2 / 2');
  await answerPair(page, 'pad');
  await answerPair(page, 'key', true);
  await page.clock.runFor(5200);
  await expect(page.getByTestId('kr-results')).toBeVisible();
  await expect(page.getByTestId('kr-answered')).toHaveText('7');
  await expect(page.getByTestId('kr-accuracy')).toHaveText('86%');
  await expect(page.getByTestId('kr-panker')).toContainText('3.5');
  await expect(page.getByTestId('kr-chart').locator('> div')).toHaveCount(2);
  await expect(page.getByTestId('kr-results').getByText('Endurance (hanker)')).toBeVisible();
  await expect(page.getByText('not a psychological assessment').first()).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('kr-start')).toBeVisible();
});

test('the presets set the real test lengths', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Takes 2 min 30 s.')).toBeVisible();
  await page.getByRole('button', { name: 'Full test (50 columns)' }).click();
  await expect(page.getByText('Takes 12 min 30 s.')).toBeVisible();
});

test('Pauli: one sheet with a 3-minute marker; Stop shows the results so far', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Pauli', exact: true }).click();
  await page.getByRole('button', { name: '6 min' }).click();
  await page.getByTestId('kr-start').click();
  await expect(page.getByTestId('kr-column')).toHaveText('Interval 1 / 2');
  for (let i = 0; i < 3; i++) await answerPair(page, 'key');
  await page.clock.runFor(181_000);
  await expect(page.getByTestId('kr-column')).toHaveText('Interval 2 / 2');
  await expect(page.getByRole('status')).toHaveText('Marker: next 3 minutes');
  await answerPair(page, 'key');
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('kr-answered')).toHaveText('4');
  await expect(page.getByText('Answers per 3-minute interval')).toBeVisible();
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/tes-kraepelin/');
  await expect(page.getByRole('button', { name: 'Latihan (10 lajur)' })).toBeVisible();
  await expect(page.getByText('Durasi 2 menit 30 detik.')).toBeVisible();
  await page.getByTestId('kr-start').click();
  await expect(page.getByTestId('kr-column')).toHaveText('Lajur 1 / 10');
  await expect(page.getByRole('button', { name: 'Berhenti' })).toBeVisible();
});
