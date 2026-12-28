import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Ruler with calibration, and protractor.
async function open(page: Page, path = '/tools/online-ruler/', name = 'Ruler') {
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name, exact: true }));
}

test('calibrate with a card, measure, and stay calibrated', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('status')).toContainText('Not calibrated yet');
  await page.getByLabel('Size of the shape').fill('5');
  const card = (await page.getByTestId('shape').boundingBox())!;
  expect(card.width).toBeCloseTo(428, 0); // 85.60 mm × 5
  await page.getByRole('button', { name: 'Save calibration' }).click();
  await expect(page.getByTestId('status')).toContainText('Calibrated for this screen');
  const ruler = page.getByTestId('ruler');
  await expect(ruler).toHaveAttribute('data-per-mm', '5.0000');
  await ruler.click({ position: { x: 10 + 254, y: 60 } }); // 50.8 mm
  await expect(page.getByTestId('reading')).toContainText('5.08 cm = 2 inch');
  await page.reload();
  await expect(ruler).toHaveAttribute('data-per-mm', '5.0000');
  await page.getByRole('button', { name: 'Forget the calibration' }).click();
  await expect(ruler).toHaveAttribute('data-per-mm', '3.7795');
});

test('the diagonal and the direction', async ({ page }) => {
  await open(page);
  await page.getByText('Or enter the diagonal of the screen').click();
  await page.getByRole('textbox', { name: 'Diagonal' }).fill('24');
  await page.getByRole('button', { name: 'Use this diagonal' }).click();
  const want = await page.evaluate(() => Math.hypot(screen.width, screen.height) / 24 / 25.4);
  expect(Number(await page.getByTestId('ruler').getAttribute('data-per-mm'))).toBeCloseTo(want, 3);
  await page.getByRole('button', { name: 'Down', exact: true }).click();
  expect((await page.getByTestId('ruler').boundingBox())!.height).toBe(1000);
});

test('a card stands up on a phone, where it is longer than the screen is wide', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page);
  await page.getByLabel('Size of the shape').fill('6');
  const card = (await page.getByTestId('shape').boundingBox())!;
  expect(card.width).toBeCloseTo(323.9, 0);
  expect(card.height).toBeCloseTo(513.6, 0);
});

test('the Indonesian protractor', async ({ page }) => {
  await open(page, '/id/tools/online-ruler/', 'Busur derajat');
  await page.getByRole('button', { name: 'Busur derajat', exact: true }).click();
  await page.getByLabel('Sudut lengan').fill('45');
  await expect(page.getByTestId('reading')).toContainText('45,0° (Sisi lainnya: 135,0°)');
  const box = (await page.getByTestId('protractor').boundingBox())!;
  await page.getByTestId('protractor').click({ position: { x: box.width / 2, y: 60 } });
  await expect(page.getByTestId('reading')).toContainText('90,0°');
});
