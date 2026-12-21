import { test, expect } from '@playwright/test';

// Object and task pages: "what do you want to do with your PDF?"
test.describe('object pages', () => {
  test('object page lists plain-word actions', async ({ page }) => {
    await page.goto('/pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What do you want to do with your PDF?');
    await expect(page.getByRole('heading', { name: 'Pages', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Split/ })).toHaveAttribute('href', '/tools/pdf-split/');
  });

  test('object page without a drop shows no banner', async ({ page }) => {
    await page.goto('/pdf/');
    await page.waitForLoadState('networkidle').catch(() => {});
    await expect(page.getByTestId('drop-banner')).toHaveCount(0);
    await expect(page.locator('[data-testid="object-action"][aria-disabled="true"]')).toHaveCount(0);
  });

  test('filter narrows actions', async ({ page }) => {
    await page.goto('/pdf/');
    const filter = page.getByRole('searchbox');
    await expect(filter).toBeEnabled();
    await filter.fill('sign');
    await expect(page.locator('[data-tool="pdf-sign"]')).toBeVisible();
    await expect(page.locator('[data-tool="pdf-split"]')).toBeHidden();
  });

  test('Indonesian page', async ({ page }) => {
    await page.goto('/id/pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mau diapakan PDF Anda?');
    await expect(page.locator('[data-tool="pdf-split"]')).toHaveAttribute('href', '/id/tools/pdf-split/');
  });

  test('task page', async ({ page }) => {
    await page.goto('/calculate/');
    await expect(page.locator('[data-tool="bmi-calculator"]')).toHaveAttribute('href', '/tools/bmi-calculator/');
  });

  test('category page links to its object', async ({ page }) => {
    await page.goto('/category/pdf/');
    await expect(page.locator('main a[href="/pdf/"]').first()).toBeVisible();
  });
});

// The full catalog that used to be the homepage.
test.describe('all tools page', () => {
  test('/tools lists every tool', async ({ page, request }) => {
    const index = (await (await request.get('/tools-index.json')).json()) as { id: string }[];
    await page.goto('/tools/');
    const grid = page.getByTestId('all-tools');
    await expect(grid).toBeVisible();
    const hrefs = new Set(await grid.locator('a[href^="/tools/"]').evaluateAll(els => els.map(e => e.getAttribute('href'))));
    const missing = index.filter(t => !hrefs.has(`/tools/${t.id}/`)).map(t => t.id);
    expect(missing).toEqual([]);
  });

  test('/id/tools works', async ({ page }) => {
    await page.goto('/id/tools/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semua tool');
    await expect(page.getByTestId('all-tools').locator('a[href="/id/tools/pdf-split/"]')).toHaveCount(1);
  });

  test('header links to All tools', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pdf/');
    await expect(page.locator('header').first().getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/tools/');
  });
});
