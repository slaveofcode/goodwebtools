import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Password strength: rating, reasons, and nothing leaves the page.
async function open(page: Page, path = '/tools/password-strength/', label = 'Password to check') {
  await page.clock.setFixedTime(new Date('2027-03-01T05:00:00Z'));
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('rates weak and strong passwords and explains why', async ({ page }) => {
  await open(page);
  const pw = page.getByLabel('Password to check');
  await expect(pw).toHaveAttribute('type', 'password');
  await pw.fill('P@ssw0rd');
  await expect(page.getByTestId('score')).toHaveText('Very weak');
  await expect(page.getByTestId('parts').locator('li')).toHaveAttribute('data-kind', 'common');
  await expect(page.getByTestId('parts')).not.toContainText('P@ssw0rd'); // hidden like the field
  await expect(page.locator('[data-attack="fast"]')).toContainText('less than a second');
  await page.getByRole('button', { name: 'Show', exact: true }).click();
  await expect(page.getByTestId('parts')).toContainText('P@ssw0rd');
  await pw.fill('kT9#mQ2vX!pLz7&Rw');
  await expect(page.getByTestId('score')).toHaveText('Very strong');
  await expect(page.locator('[data-attack="online"]')).toContainText('over a million years');
});

test('uses words about you, and sends or stores nothing', async ({ page }) => {
  await open(page);
  const sent: string[] = [];
  page.on('request', r => sent.push(r.url() + (r.postData() ?? '')));
  await page.getByLabel('Password to check').fill('zorbinka77');
  const before = await page.getByTestId('score').textContent();
  await page.getByLabel('Words connected to you (optional)').fill('Zorbinka, Malang');
  await expect(page.getByTestId('parts').locator('li').first()).toHaveAttribute('data-kind', 'own');
  expect(before).not.toBe('Very weak');
  await expect(page.getByTestId('score')).toHaveText('Very weak');
  expect(sent.filter(u => /zorbinka/i.test(u))).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toMatch(/zorbinka/i);
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/password-strength/', 'Password yang dicek');
  await page.getByLabel('Password yang dicek').fill('sayang1998');
  await expect(page.getByTestId('score')).toHaveText('Sangat lemah');
  await expect(page.getByTestId('tips')).toContainText('Tahun dan tanggal dicoba lebih awal');
});
