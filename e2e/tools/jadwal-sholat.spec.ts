import { test, expect, type Page } from '@playwright/test';
import { prayerTimes, fmtTime, CITIES } from '../../src/tools/calculators/prayer.lib';

// Jadwal Sholat: times, countdown, monthly table and Qibla, with the clock fixed
// at 1 Jan 2027 12:00 WIB (05:00 UTC).
test.use({ timezoneId: 'Asia/Jakarta', geolocation: { latitude: -5.1477, longitude: 119.4327 }, permissions: ['geolocation'] });

async function open(page: Page, path = '/tools/jadwal-sholat/') {
  await page.clock.setFixedTime(new Date('2027-01-01T05:00:00Z'));
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* */ } });
  await page.goto(path);
  await page.waitForFunction(() => {
    const s = document.querySelector('select[aria-label]');
    return !!s && Object.keys(s).some(k => k.startsWith('__reactProps'));
  });
}

test('shows today’s Kemenag times for Jakarta and the next prayer', async ({ page }) => {
  await open(page);
  const jkt = CITIES.find(c => c.name === 'Jakarta')!;
  const t = prayerTimes(new Date(2027, 0, 1), jkt.lat, jkt.lng, 7, { ihtiyat: 2 });
  await expect(page.getByTestId('time-subuh')).toContainText(fmtTime(t.subuh));
  await expect(page.getByTestId('time-maghrib')).toContainText(fmtTime(t.maghrib));
  await expect(page.getByTestId('next-prayer')).toContainText('Next: Ashar in');
  await expect(page.getByTestId('qibla')).toHaveText(/^295\.\d°$/);
  await expect(page.getByTestId('month-table').locator('tbody tr')).toHaveCount(31);
});

test('switching city and the ihtiyat changes the times', async ({ page }) => {
  await open(page);
  await page.getByLabel('City').selectOption('Makassar');
  const mks = CITIES.find(c => c.name === 'Makassar')!;
  await expect(page.getByTestId('time-subuh')).toContainText(fmtTime(prayerTimes(new Date(2027, 0, 1), mks.lat, mks.lng, 8, { ihtiyat: 2 }).subuh));
  await page.getByLabel('Kemenag safety margin (ihtiyat, 2 min)').uncheck();
  await expect(page.getByTestId('time-subuh')).toContainText(fmtTime(prayerTimes(new Date(2027, 0, 1), mks.lat, mks.lng, 8, { ihtiyat: 0 }).subuh));
});

test('uses my location', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Use my location' }).click();
  await expect(page.getByRole('heading', { name: /My location/ })).toBeVisible();
});

test('downloads the month as CSV', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()]);
  expect(dl.suggestedFilename()).toBe('jadwal-sholat-jakarta-2027-01.csv');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/jadwal-sholat/');
  await expect(page.getByTestId('next-prayer')).toContainText('Berikutnya: Ashar dalam');
});
