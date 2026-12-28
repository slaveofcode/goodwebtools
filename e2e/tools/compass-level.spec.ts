import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Compass and level with made-up sensor readings.
async function open(page: Page, path = '/tools/compass-level/', start = 'Start the sensors') {
  // Chrome asks too, and refuses in a test browser.
  await page.addInitScript(() => { (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission = async () => 'granted'; });
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: start }));
}
/** Send the same reading for a while, so that the smoothing settles. */
const sense = (page: Page, r: { alpha?: number; beta: number; gamma: number; absolute?: boolean }) => page.evaluate(async v => {
  for (let i = 0; i < 40; i++) { window.dispatchEvent(new DeviceOrientationEvent(v.absolute ? 'deviceorientationabsolute' : 'deviceorientation', v)); await new Promise(f => setTimeout(f, 5)); }
}, r);

test.describe('with a location', () => {
  test.use({ geolocation: { latitude: -6.2, longitude: 106.8167 }, permissions: ['geolocation'] });

  test('heading, direction and Qibla', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Start the sensors' }).click();
    await sense(page, { alpha: 270, beta: 0, gamma: 0, absolute: true });
    await expect(page.getByTestId('heading')).toHaveText('90°');
    await expect(page.getByText('East', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show the Qibla' }).click();
    await expect(page.getByTestId('qibla')).toContainText('Qibla: 295.');
    await expect(page.getByTestId('qibla')).toContainText('Turn until');
    await sense(page, { alpha: 65, beta: 0, gamma: 0, absolute: true });
    await expect(page.getByTestId('qibla')).toContainText('You are facing the Qibla');
  });
});

test('level: flat, on an edge, and an own zero', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Spirit level', exact: true }).click();
  await page.getByRole('button', { name: 'Start the sensors' }).click();
  await sense(page, { beta: 2, gamma: 0 });
  await expect(page.getByTestId('tilt')).toHaveText('2.0°');
  await page.getByRole('button', { name: 'Set this as level' }).click();
  await expect(page.getByTestId('tilt')).toHaveText('0.0°');
  await expect(page.getByText('Lying flat · Level')).toBeVisible();
  await page.getByRole('button', { name: 'Remove my zero' }).click();
  await sense(page, { beta: 90, gamma: 0 });
  await expect(page.getByText('Standing on an edge · Level')).toBeVisible();
});

test('without a compass the page says so', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start the sensors' }).click();
  await sense(page, { beta: 1, gamma: 1, alpha: 20 });
  await expect(page.getByRole('alert')).toContainText('no compass', { timeout: 6000 });
});

test('a refused iPhone prompt, and a computer without sensors in Indonesian', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = async () => 'denied'; });
  await page.getByRole('button', { name: 'Start the sensors' }).click();
  await expect(page.getByRole('alert')).toContainText('sensors were refused');
  await open(page, '/id/tools/compass-level/', 'Nyalakan sensor');
  await page.getByRole('button', { name: 'Nyalakan sensor' }).click();
  await expect(page.getByRole('alert')).toContainText('Buka halaman ini di HP', { timeout: 6000 });
  await expect(page.getByRole('button', { name: 'Salin tautan' })).toBeVisible();
});
