import { test, expect } from '@playwright/test';

// The pages are built once and opened later, elsewhere. Tools that show the time, the visitor's
// language or something random must not make React throw their page away ("hydration" errors).
const TOOLS = ['clock', 'cron-expression', 'date-duration', 'jadwal-sholat', 'odt-viewer', 'percentage-calculator', 'salary-calculator', 'typing-test', 'word-guess'];

test.use({ timezoneId: 'Asia/Jakarta', locale: 'id-ID', serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const Real = Date, ahead = 40 * 864e5 + 5 * 36e5;
    window.Date = new Proxy(Real, {
      construct: (t, a, n) => Reflect.construct(t, a.length ? a : [Real.now() + ahead], n),
      get: (t, k) => (k === 'now' ? () => Real.now() + ahead : Reflect.get(t, k)),
    });
  });
});

for (const id of TOOLS) {
  test(`${id} opens cleanly for a later visitor`, async ({ page }) => {
    const errors: string[] = [];
    const note = (s: string) => { if (/hydrat|did not match|React error #4\d\d/i.test(s)) errors.push(s.slice(0, 200)); };
    page.on('pageerror', e => note(e.message));
    page.on('console', m => { if (m.type() === 'error') note(m.text()); });
    // The tool must stay on screen the whole time: no "Loading tool…" in between.
    await page.addInitScript(() => {
      new MutationObserver(() => { if (document.querySelector('main')?.textContent?.includes('Loading tool…')) (window as unknown as { flashed: boolean }).flashed = true; })
        .observe(document, { childList: true, subtree: true });
    });
    await page.goto(`/id/tools/${id}/`);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('main input, main button, main textarea')]
      .filter(e => e.closest('astro-island')).every(e => Object.keys(e).some(k => k.startsWith('__reactProps')))), { timeout: 60_000 }).toBe(true);
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { flashed?: boolean }).flashed ?? false)).toBe(false);
  });
}

test('the date tool starts from the visitor\'s today, not the day the site was built', async ({ page }) => {
  await page.goto('/tools/date-duration/');
  const today = await page.evaluate(() => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  await expect(page.locator('main input[type=date]').first()).toHaveValue(today);
});
