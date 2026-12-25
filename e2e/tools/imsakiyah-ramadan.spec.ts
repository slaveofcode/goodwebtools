import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';
import { prayerTimes, fmtTime, CITIES } from '../../src/tools/calculators/prayer.lib';

// Imsakiyah: the countdown over a whole day, the city's own clock, the 30-day table and
// its exports. The device is in Los Angeles on purpose: nothing may follow its clock.
test.use({ timezoneId: 'America/Los_Angeles' });

const timeOf = (city: string, d: number, k: 'imsak' | 'subuh' | 'maghrib') => {
  const c = CITIES.find(x => x.name === city)!;
  return fmtTime(prayerTimes(new Date(2027, 1, d), c.lat, c.lng, c.tz, { ihtiyat: 2 })[k]);
};

async function open(page: Page, utc: string, path = '/tools/imsakiyah-ramadan/') {
  await page.clock.setFixedTime(new Date(utc));
  await page.goto(path);
  await waitForHydration(page.getByLabel(/^(City|Kota)$/));
}

test('before Ramadan it counts down to the first day', async ({ page }) => {
  await open(page, '2026-12-25T05:00:00Z');
  await expect(page.getByTestId('next-label')).toHaveText('Ramadan starts in');
  await expect(page.getByTestId('countdown')).toContainText('44 days');
  await expect(page.getByTestId('next-sub')).toContainText('8 February 2027');
});

test('switches between Imsak, Subuh and iftar over the day, also after midnight', async ({ page }) => {
  // 10 Feb 2027, 15:47:15 WIB
  await open(page, '2027-02-10T08:47:15Z');
  const maghrib = timeOf('Jakarta', 10, 'maghrib');
  const [h, m] = maghrib.split(':').map(Number);
  const left = (h * 60 + m) * 60 - (15 * 3600 + 47 * 60 + 15);
  const clock = [left / 3600, (left % 3600) / 60, left % 60].map(n => String(Math.floor(n)).padStart(2, '0')).join(':');
  await expect(page.getByTestId('next-label')).toHaveText('Iftar in');
  await expect(page.getByTestId('countdown')).toHaveText(clock);
  await expect(page.getByTestId('next-sub')).toContainText('Fasting day 3 of 30');
  await expect(page.getByTestId('time-maghrib')).toContainText(maghrib);
  await expect(page.getByTestId('today-date')).toContainText('Wednesday, 10 February 2027 · 3 Ramadan 1448 H');
  await expect(page.locator('tr[data-today]')).toContainText('10 Feb');

  await page.clock.setFixedTime(new Date('2027-02-10T16:59:00Z')); // 23:59 WIB
  await expect(page.getByTestId('next-label')).toHaveText('Imsak in');
  await expect(page.getByTestId('next-sub')).toContainText('Up next: fasting day 4 of 30');
  await page.clock.setFixedTime(new Date('2027-02-10T17:30:00Z')); // 00:30 WIB on 11 February
  await expect(page.getByTestId('next-sub')).toContainText('Fasting day 4 of 30');
  await expect(page.locator('tr[data-today]')).toContainText('11 Feb');

  // Makassar is an hour ahead and has its own times.
  await page.getByLabel('City').selectOption('Makassar');
  await expect(page.getByTestId('next-sub')).toContainText(`${timeOf('Makassar', 11, 'imsak')} WITA`);
});

test('the reminder is off by default and announces iftar when it is on', async ({ page }) => {
  const [h, m] = timeOf('Jakarta', 10, 'maghrib').split(':').map(Number);
  const at = Date.UTC(2027, 1, 10, h - 7, m);
  await open(page, new Date(at - 2000).toISOString());
  const box = page.getByLabel('Play a sound at Imsak and iftar');
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(page.getByTestId('countdown')).toHaveText('00:00:02');
  await page.clock.setFixedTime(new Date(at + 500));
  await expect(page.getByTestId('reminder')).toHaveText('It is time to break the fast in Jakarta.');
  await expect(page.getByTestId('break-now')).toBeVisible();
  await expect(page.getByTestId('next-label')).toHaveText('Imsak in');
});

test('29 or 30 days, the end of Ramadan, and a later start', async ({ page }) => {
  await open(page, '2027-03-09T05:00:00Z'); // noon on 9 March
  await expect(page.getByTestId('next-sub')).toContainText('Fasting day 30 of 30');
  await expect(page.getByTestId('ramadan-table').locator('tbody tr')).toHaveCount(30);
  await page.getByLabel('Length').selectOption('29');
  await expect(page.getByTestId('hero')).toContainText('Ramadan 1448 H is over');
  await expect(page.getByTestId('ramadan-table').locator('tbody tr')).toHaveCount(29);
  await page.getByLabel('First day of fasting').selectOption('2027-02-09');
  await expect(page.getByTestId('next-sub')).toContainText('Fasting day 29 of 29');
});

test('downloads a one-page PDF and a CSV, and prints on one A4 page', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await open(page, '2027-02-10T08:00:00Z', '/id/tools/imsakiyah-ramadan/');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('imsakiyah-ramadan-2027-jakarta.pdf');
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const read = async (bytes: Uint8Array) => {
    const doc = await getDocument({ data: bytes }).promise;
    const text = (await (await doc.getPage(1)).getTextContent()).items.map(i => ('str' in i ? i.str : '')).join(' ');
    return { pages: doc.numPages, text };
  };
  const got = await read(new Uint8Array(readFileSync((await pdf.path())!)));
  expect(got.pages).toBe(1);
  expect(got.text).toContain('Jadwal Imsakiyah Ramadan 1448 H / 2027');
  expect(got.text).toContain('Selasa, 9 Mar 2027');
  expect(got.text).toContain(timeOf('Jakarta', 8, 'maghrib'));

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh CSV' }).click()]);
  expect(readFileSync((await csv.path())!, 'utf8').split('\n')).toHaveLength(31);

  const printed = await read(new Uint8Array(await page.pdf({ preferCSSPageSize: true })));
  expect(printed.pages).toBe(1);
  expect(printed.text).toContain('Jadwal Imsakiyah');
});

test('reads in Bahasa and links to Jadwal Sholat and back', async ({ page }) => {
  await open(page, '2027-02-10T08:47:15Z', '/id/tools/imsakiyah-ramadan/');
  await expect(page.getByTestId('next-label')).toHaveText('Berbuka dalam');
  await expect(page.getByTestId('next-sub')).toContainText('Puasa hari ke-3 dari 30');
  await page.getByLabel('Kota').selectOption('Surabaya');
  await page.getByRole('link', { name: 'Jadwal Sholat', exact: true }).last().click();
  await expect(page).toHaveURL(/jadwal-sholat/);
  await expect(page.getByRole('heading', { name: /Surabaya/ }).first()).toBeVisible(); // the saved place carries over
  await page.getByRole('link', { name: /imsakiyah/ }).first().click();
  await expect(page).toHaveURL(/imsakiyah-ramadan/);
});

test('on a phone Imsak, Maghrib and Isya are visible without scrolling the table', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, '2027-02-10T08:47:15Z');
  const scroll = () => page.getByTestId('ramadan-table').evaluate(t => t.parentElement!.scrollWidth - t.parentElement!.clientWidth);
  expect(await scroll()).toBe(0);
  await expect(page.getByRole('columnheader', { name: 'Isya' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Ashar' })).toBeHidden();
  await page.getByLabel('Show all prayer times').check();
  await expect(page.getByRole('columnheader', { name: 'Ashar' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('after Ramadan it moves on to the next one by itself, and old choices do not follow', async ({ page }) => {
  await open(page, '2027-03-12T05:00:00Z');
  await expect(page.getByTestId('hero')).toContainText('Ramadan 1448 H is over');
  await page.getByLabel('Length').selectOption('29');
  // The page is still open a week after Idulfitri.
  await page.clock.setFixedTime(new Date('2027-03-17T05:00:00Z'));
  await expect(page.getByTestId('next-label')).toHaveText('Ramadan starts in');
  await expect(page.getByTestId('next-sub')).toContainText('28 January 2028');
  await expect(page.getByTestId('ramadan-table').locator('tbody tr')).toHaveCount(30);
  await expect(page.getByLabel('First day of fasting').locator('option')).toHaveCount(3);
  await expect(page.getByRole('main').getByText('Expected dates: fasting starts on 28 January 2028 and Idulfitri is on 27 February 2028')).toBeVisible();
  await expect(page.getByTestId('hero')).not.toContainText('1448');
});

test('Ramadan 2028 counts down to iftar, and a different official start can be chosen', async ({ page }) => {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await open(page, '2028-02-01T08:00:00Z', '/id/tools/imsakiyah-ramadan/'); // 15:00 WIB
  await expect(page.getByTestId('next-label')).toHaveText('Berbuka dalam');
  await expect(page.getByTestId('next-sub')).toContainText('Puasa hari ke-5 dari 30');
  await expect(page.getByTestId('today-date')).toContainText('1 Februari 2028 · 5 Ramadan 1449 H');
  await page.getByLabel('Hari pertama puasa').selectOption('2028-01-29');
  await expect(page.getByTestId('next-sub')).toContainText('Puasa hari ke-4 dari 30');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Unduh PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('imsakiyah-ramadan-2028-jakarta.pdf');
  await page.reload();
  await expect(page.getByTestId('next-sub')).toContainText('Puasa hari ke-4 dari 30');
});

test('the second Ramadan of 2030 runs over New Year', async ({ page }) => {
  await open(page, '2031-01-02T05:00:00Z');
  await expect(page.getByTestId('today-date')).toContainText('2 January 2031 · 8 Ramadan 1452 H');
  await expect(page.locator('main')).toContainText('1452 H / 2030–2031');
});
