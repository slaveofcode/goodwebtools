import { test, expect } from '@playwright/test';

const THEMED = ['imsakiyah-ramadan', 'jadwal-sholat', 'zakat-calculator', 'hijri-converter', 'waris-calculator'];

for (const id of THEMED) {
  test(`${id} has the Ramadan look, in light and dark, and fits a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(`/id/tools/${id}/`);
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'ramadan');
    const banner = page.getByTestId('ramadan-banner');
    await expect(banner.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(banner.locator('.ramadan-lantern')).toHaveCount(id === 'waris-calculator' ? 0 : 4);
    const accent = () => page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--accent').trim());
    expect(await accent()).toBe('4 120 87');
    await page.evaluate(() => document.documentElement.classList.add('dark'));
    expect(await accent()).toBe('252 211 77');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}

test('other tools keep the normal look, also after moving on from a themed page', async ({ page }) => {
  await page.goto('/tools/zakat-calculator/');
  await expect(page.locator('body')).toHaveAttribute('data-theme', 'ramadan');
  await page.locator('nav[aria-label] a[href*="/category/"]').first().click();
  await expect(page).toHaveURL(/category/);
  await expect(page.locator('body')).not.toHaveAttribute('data-theme', 'ramadan');
  await page.goto('/tools/kalender-indonesia/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('ramadan-banner')).toHaveCount(0);
});

test('the lanterns and stars hold still when reduced motion is asked for', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tools/jadwal-sholat/');
  for (const c of ['.ramadan-lantern', '.ramadan-star']) {
    expect(await page.locator(c).first().evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  }
});

test('the banner does not cut off or cover the share menu', async ({ page }) => {
  await page.goto('/tools/zakat-calculator/');
  const banner = page.getByTestId('ramadan-banner');
  const more = banner.getByRole('button', { name: 'More share options' });
  const share = banner.getByRole('button', { name: 'Share', exact: true });
  await expect(share).toBeVisible();
  if (await more.count()) await more.click(); else await share.click();
  const link = banner.getByRole('button', { name: 'Copy link' });
  await expect(link).toBeVisible();
  expect(await link.evaluate(e => {
    const r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })).toBe(true);
});
