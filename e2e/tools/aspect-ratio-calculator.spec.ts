import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Aspect ratio, resizing, fitting and PPI.
async function open(page: Page, path = '/tools/aspect-ratio-calculator/', label = 'Width') {
  await page.goto(path);
  await waitForHydration(page.getByRole('textbox', { name: label, exact: true }));
}

test('ratio, matching sizes, bars and crop', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('ratio')).toHaveText('16:9');
  await expect(page.getByTestId('new-height')).toHaveValue('720');
  await page.getByTestId('new-height').fill('360');
  await expect(page.getByTestId('new-width')).toHaveValue('640');
  // 1920 × 1080 in a 1080 × 1920 frame: 607.5 high, bars of 656.25.
  await expect(page.getByTestId('fit')).toContainText('1,080 × 607.5, with bars of 656.25 px above and below');
  await expect(page.getByTestId('fit')).toContainText('68.4% of the picture is cut off');
  await page.getByRole('button', { name: /^9:16/ }).click();
  await expect(page.getByTestId('wanted')).toContainText('1,080 × 1,920 px');
  await page.getByRole('button', { name: 'Use as original size' }).click();
  await expect(page.getByTestId('ratio')).toHaveText('9:16');
  await expect(page.getByTestId('fit')).toContainText('fits exactly');
  await page.getByRole('textbox', { name: 'Height', exact: true }).fill('0');
  await expect(page.getByText('above zero')).toBeVisible();
});

test('screen PPI', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Screen PPI' }).click();
  await expect(page.getByTestId('ppi')).toHaveText('91.8 PPI');
  await expect(page.getByText('53.1 × 29.9 cm')).toBeVisible();
  await page.getByRole('button', { name: 'Monitor 27″ 4K' }).click();
  await expect(page.getByTestId('ppi')).toHaveText('163.2 PPI');
});

test('the Indonesian page reads commas', async ({ page }) => {
  await open(page, '/id/tools/aspect-ratio-calculator/', 'Lebar');
  await page.getByRole('textbox', { name: 'Rasio', exact: true }).fill('2,35:1');
  await page.getByRole('textbox', { name: 'Lebar (rasio)', exact: true }).fill('1.920');
  await expect(page.getByTestId('wanted')).toContainText('1.920 × 817,02 px');
});
