import { test, expect } from '@playwright/test';

test('the header fits at every width, in both languages', async ({ page }) => {
  for (const path of ['/about/', '/id/tools/zakat-calculator/']) {
    await page.goto(path);
    const search = page.locator('header').getByRole('button', { name: path.startsWith('/id') ? 'Cari tool' : 'Search tools' });
    await expect(search).toBeVisible(); // the language is set once the header is active
    for (const width of [320, 375, 640, 700, 768, 820, 1023, 1024, 1180, 1279, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = await page.locator('header').first().evaluate(h => {
        const items = [...h.querySelectorAll('a, button')].filter(e => e.getClientRects().length);
        const boxes = items.map(e => e.getBoundingClientRect());
        return items.filter((e, i) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1
          || boxes[i].right > innerWidth || (i > 0 && boxes[i].left < boxes[i - 1].right - 3))
          .map(e => e.getAttribute('aria-label') ?? e.textContent);
      });
      expect(bad, `${path} at ${width}px`).toEqual([]);
    }
  }
});
