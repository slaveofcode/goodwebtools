import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from './hydration';

// After a release the previous version's script files are gone, so a page can fail to load a part.
test.use({ serviceWorkers: 'block' });

/** Fail the tool's own script the first `times` times. Works for the built site and the dev server. */
async function missing(page: Page, times: number) {
  const seen = { loads: 0, failed: 0 };
  page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) seen.loads++; });
  await page.route(/\/(_astro|src\/islands)\/(\w+\/)?ToolHost[.\w-]*\.(js|tsx)/, r => {
    if (seen.failed < times) { seen.failed++; return r.fulfill({ status: 404, body: 'not found' }); }
    return r.continue();
  });
  return seen;
}
const notice = (page: Page) => page.locator('#gwt-heal');

test('a page with a missing script says so, reloads by itself and then works', async ({ page }) => {
  const seen = await missing(page, 1);
  await page.goto('/tools/word-counter/', { waitUntil: 'commit' });
  await expect(notice(page)).toContainText('Reloading');
  await expect(notice(page).getByRole('button', { name: 'Reload' })).toBeVisible();
  await waitForHydration(page.locator('main textarea').first());
  await expect(notice(page)).toHaveCount(0);
  expect(seen.loads).toBe(2);
});

test('it stops after a few tries and leaves the button', async ({ page }) => {
  test.setTimeout(90_000);
  const seen = await missing(page, 99);
  await page.goto('/id/tools/word-counter/', { waitUntil: 'commit' });
  await expect(notice(page)).toContainText('Sebagian halaman ini gagal dimuat', { timeout: 60_000 });
  const loads = seen.loads;
  expect(loads).toBe(4);
  await page.waitForTimeout(3000);
  expect(seen.loads).toBe(loads);
  await notice(page).getByRole('button', { name: 'Muat ulang' }).click();
  await expect.poll(() => seen.loads).toBeGreaterThan(loads);
});

test('it never reloads by itself once something was typed', async ({ page }) => {
  await page.goto('/tools/word-counter/');
  const box = page.locator('main textarea').first();
  await waitForHydration(box);
  await box.fill('my long text');
  let loads = 0;
  page.on('request', r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) loads++; });
  await page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError')));
  await expect(notice(page)).toContainText('Save your work');
  await page.waitForTimeout(3000);
  expect(loads).toBe(0);
  await expect(box).toHaveValue('my long text');
  await notice(page).getByRole('button', { name: 'Later' }).click();
  await expect(notice(page)).toHaveCount(0);
});

test('someone still on the page hears about a new version once', async ({ page }) => {
  await page.clock.install();
  await page.goto('/id/tools/word-counter/');
  const box = page.locator('main textarea').first();
  await waitForHydration(box);
  await box.fill('teks saya');
  const live = page.waitForResponse('**/version.json');
  await page.clock.fastForward('31:00');
  await live;
  await expect(notice(page)).toHaveCount(0); // still the same version
  await page.route('**/version.json', r => r.fulfill({ json: { build: 'newer' } }));
  await page.clock.fastForward('31:00');
  await expect(notice(page)).toContainText('Versi baru');
  await expect(box).toHaveValue('teks saya');
  await notice(page).getByRole('button', { name: 'Nanti' }).press('Enter');
  const again = page.waitForResponse('**/version.json');
  await page.clock.fastForward('31:00');
  await again;
  await page.waitForTimeout(300);
  await expect(notice(page)).toHaveCount(0);
});

test('scripts from other sites and being offline do not reload the page', async ({ page, context }) => {
  await page.goto('/tools/word-counter/');
  await waitForHydration(page.locator('main textarea').first());
  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://ads.example/_astro-like.js'; document.head.append(s); });
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('vite:preloadError')));
  await page.waitForTimeout(1500);
  await expect(notice(page)).toHaveCount(0);
});
