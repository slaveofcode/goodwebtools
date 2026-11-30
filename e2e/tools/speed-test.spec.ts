import { test, expect } from '@playwright/test';

// Speed Test with speed.cloudflare.com served locally (no real network): the
// engine runs its measurements, results show, and nothing is posted to a log URL.
test('runs the quick test and shows results and connection details, logging nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const logged: string[] = [];
  await page.route('https://speed.cloudflare.com/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/__down') {
      const bytes = Number(url.searchParams.get('bytes') ?? 0);
      return route.fulfill({
        status: 200, body: Buffer.alloc(bytes),
        headers: {
          'access-control-allow-origin': '*', 'access-control-expose-headers': 'server-timing, cf-meta-ip, cf-meta-asn, cf-meta-colo, cf-meta-city, cf-meta-country',
          'server-timing': 'cfRequestDuration;dur=1', 'timing-allow-origin': '*', 'cf-meta-ip': '203.0.113.7', 'cf-meta-asn': '64500', 'cf-meta-colo': 'CGK', 'cf-meta-city': 'Jakarta', 'cf-meta-country': 'ID',
        },
      });
    }
    if (url.pathname === '/__up') return route.fulfill({ status: 200, body: '', headers: { 'access-control-allow-origin': '*', 'timing-allow-origin': '*', 'server-timing': 'cfRequestDuration;dur=1' } });
    logged.push(url.pathname);
    return route.fulfill({ status: 200, body: '{}', headers: { 'access-control-allow-origin': '*' } });
  });
  page.on('console', m => { if (m.text().includes('[speed-test]')) console.log('ENGINE', m.text()); });
  await page.goto('/tools/speed-test/');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent?.includes('Start test'));
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await page.getByRole('button', { name: 'Quick test' }).click();
  await page.getByRole('button', { name: 'Start test' }).click();
  await expect(page.getByRole('button', { name: 'Test again' })).toBeVisible({ timeout: 100_000 });
  await expect(page.getByTestId('speed-download')).toHaveText(/^\d/);
  await expect(page.getByTestId('speed-latency')).toHaveText(/^\d/);
  await expect(page.getByTestId('conn-meta')).toContainText('203.0.113.7');
  await expect(page.getByTestId('conn-meta')).toContainText('AS64500');
  await expect(page.getByTestId('verdict')).toBeVisible();
  expect(logged).toEqual([]);
});

test('a request blocked mid-test (like a bot check) is retried and the test still finishes', async ({ page }) => {
  test.setTimeout(150_000);
  let blocked = 0;
  await page.route('https://speed.cloudflare.com/**', async route => {
    const url = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*', 'timing-allow-origin': '*', 'server-timing': 'cfRequestDuration;dur=1' };
    if (url.pathname === '/__down') {
      const bytes = Number(url.searchParams.get('bytes') ?? 0);
      // The first 100 kB download is refused without CORS headers, as Cloudflare's bot check does.
      if (bytes === 100_000 && blocked === 0) { blocked++; return route.fulfill({ status: 403, body: 'Forbidden' }); }
      return route.fulfill({ status: 200, body: Buffer.alloc(bytes), headers: cors });
    }
    return route.fulfill({ status: 200, body: '', headers: cors });
  });
  await page.goto('/tools/speed-test/');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent?.includes('Start test'));
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await page.getByRole('button', { name: 'Quick test' }).click();
  await page.getByRole('button', { name: 'Start test' }).click();
  await expect(page.getByRole('button', { name: 'Test again' })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('speed-download')).toHaveText(/^\d/);
  await expect(page.getByText('couldn’t reach the test server', { exact: false })).toBeHidden();
  expect(blocked).toBe(1);
});

test('when the server keeps refusing, it gives up after the retries and says so', async ({ page }) => {
  test.setTimeout(150_000);
  let refused = 0;
  await page.route('https://speed.cloudflare.com/**', async route => {
    const url = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*', 'timing-allow-origin': '*', 'server-timing': 'cfRequestDuration;dur=1' };
    const bytes = Number(url.searchParams.get('bytes') ?? 0);
    if (url.pathname === '/__down' && bytes === 100_000) { refused++; return route.fulfill({ status: 403, body: 'Forbidden' }); }
    return route.fulfill({ status: 200, body: Buffer.alloc(bytes), headers: cors });
  });
  await page.goto('/tools/speed-test/');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent?.includes('Start test'));
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await page.getByRole('button', { name: 'Quick test' }).click();
  await page.getByRole('button', { name: 'Start test' }).click();
  await expect(page.getByText('couldn’t reach the test server', { exact: false })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('button', { name: 'Start test' })).toBeVisible();
  expect(refused).toBe(3); // first try + 2 retries
});
