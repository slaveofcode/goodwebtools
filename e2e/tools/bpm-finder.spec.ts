import { test, expect } from '@playwright/test';
import { openWithFile, wavOf } from '../media-helpers';

// BPM Finder: click tracks at a known tempo, and taps on a clock we control.
const url = '/tools/bpm-finder/';
const clicks = (bpm: number, sec = 20) => ({ name: 'beat.wav', mimeType: 'audio/wav', buffer: wavOf(sec, t => { const p = t % (60 / bpm); return 0.7 * Math.exp(-p * 90) * Math.sin(2 * Math.PI * 900 * p); }) });

test('reads the tempo of a click track', async ({ page }) => {
  await openWithFile(page, url, clicks(128));
  await expect(page.getByTestId('bpm')).toHaveText('128.0');
  await expect(page.getByText('Allegro')).toBeVisible();
  await expect(page.getByTestId('octaves')).toHaveText('Half 64.0 · Double 256.0');
  await page.getByRole('button', { name: 'Choose another file' }).click();
  await page.locator('main input[type="file"]').first().setInputFiles(clicks(92.5));
  await expect(page.getByTestId('bpm')).toHaveText(/^92\.[456]$/);
});

test('says so when there is no beat, and when the file has no readable sound', async ({ page }) => {
  await openWithFile(page, url, { name: 'hum.wav', mimeType: 'audio/wav', buffer: wavOf(8, t => 0.3 * Math.sin(2 * Math.PI * 220 * t)) });
  await expect(page.getByText('No regular beat found')).toBeVisible();
  await page.getByRole('button', { name: 'Choose another file' }).click();
  await page.locator('main input[type="file"]').first().setInputFiles({ name: 'x.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not a song') });
  await expect(page.getByText('can’t read the sound')).toBeVisible();
});

test('tapping with the space bar and the button gives a tempo, and a pause starts over', async ({ page }) => {
  await page.goto(url);
  const tap = page.getByRole('button', { name: 'Tap here' });
  await expect(async () => { await tap.click(); await expect(page.getByTestId('tap-bpm')).toBeVisible({ timeout: 500 }); }).toPass();
  await page.getByRole('button', { name: 'Start over' }).click();
  await expect(page.getByTestId('tap-bpm')).toHaveCount(0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const scroll = await page.evaluate(() => scrollY);
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(400); }
  await expect(page.getByText('Taps: 8')).toBeVisible();
  // 400 ms plus the time each press takes: a little under 150.
  const bpm = Number(await page.getByTestId('tap-bpm').textContent());
  expect(bpm).toBeGreaterThan(70);
  expect(bpm).toBeLessThan(151);
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  await page.waitForTimeout(2100);
  await tap.click();
  await expect(page.getByText('Taps: 1')).toBeVisible();
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/bpm-finder/', clicks(100));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cari BPM Lagu');
  await expect(page.getByTestId('bpm')).toHaveText('100,0');
  await expect(page.getByRole('button', { name: 'Ketuk di sini' })).toBeVisible();
});
