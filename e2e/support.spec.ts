import { test, expect } from '@playwright/test';

const pages = [
  { path: '/support/', heading: 'Support GoodWebTools', section: 'From Indonesia', first: 'https://buy.polar.sh/', second: 'https://saweria.co/velmlabs' },
  { path: '/id/support/', heading: 'Dukung GoodWebTools', section: 'Untuk Indonesia', first: 'https://saweria.co/velmlabs', second: 'https://buy.polar.sh/' },
];
for (const { path, heading, section, first, second } of pages) {
  test(`${path} offers Polar and Saweria, the local one first`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    const links = page.locator('main a[target="_blank"]');
    await expect(links).toHaveCount(2);
    for (const [i, url] of [first, second].entries()) {
      await expect(links.nth(i)).toBeVisible();
      expect(await links.nth(i).getAttribute('href')).toContain(url);
      await expect(links.nth(i)).toHaveAttribute('rel', /noopener/);
    }
    await expect(page.getByRole('heading', { level: 2, name: section })).toBeVisible();
    await expect(page.locator('main')).toContainText('saweria.co/velmlabs');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}

test('the header coffee button opens the support page in the same language', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('header a[href="/support/"]').first()).toBeVisible();
  await page.goto('/id/');
  await expect(page.locator('header a[href="/id/support/"]').first()).toBeVisible();
});
