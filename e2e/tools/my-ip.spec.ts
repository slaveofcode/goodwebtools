import { test, expect, type Page } from '@playwright/test';

// What Is My IP: /api/ip is the Worker route (astro dev doesn't serve it), so it is mocked.
const V4 = {
  ip: '36.80.12.34', kind: 'IPv4', country: 'ID', city: 'Jakarta', region: 'Jakarta', regionCode: 'JK',
  timezone: 'Asia/Jakarta', asn: 7713, asOrganization: 'PT Telekomunikasi Indonesia', colo: 'CGK',
  tlsVersion: 'TLSv1.3', httpProtocol: 'HTTP/2',
};
const V6 = { ...V4, ip: '2001:db8:aa:bb::1', kind: 'IPv6' };

async function open(page: Page, path = '/tools/my-ip/', answer: object | null = V4) {
  await page.route('**/api/ip', route => answer
    ? route.fulfill({ json: answer, headers: { 'cache-control': 'no-store' } })
    : route.fulfill({ status: 503, json: { error: 'down' } }));
  await page.goto(path);
  // The address (or the error) only appears after the island hydrated and fetched.
  await expect(page.getByTestId('ip-address').or(page.getByRole('alert'))).toBeVisible({ timeout: 60_000 });
}

test('shows the IPv4 address with provider and location, and copies it', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page);
  await expect(page.getByTestId('ip-address')).toHaveText('36.80.12.34');
  await expect(page.getByTestId('ip-kind')).toHaveText('IPv4');
  const facts = page.getByTestId('ip-facts');
  await expect(facts).toContainText('Indonesia (ID)');
  await expect(facts).toContainText('AS7713 · PT Telekomunikasi Indonesia');
  await expect(facts).toContainText('CGK');
  await page.getByRole('button', { name: 'Copy IP' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('36.80.12.34');
});

test('shows the full form and /64 network for IPv6', async ({ page }) => {
  await open(page, '/tools/my-ip/', V6);
  await expect(page.getByTestId('ip-kind')).toHaveText('IPv6');
  await expect(page.getByText('2001:0db8:00aa:00bb:0000:0000:0000:0001')).toBeVisible();
  await expect(page.getByText('2001:db8:aa:bb::/64')).toBeVisible();
});

test('says so when the IP cannot be checked, and retries', async ({ page }) => {
  await open(page, '/tools/my-ip/', null);
  await expect(page.getByRole('alert')).toContainText('could not be checked');
  await page.unroute('**/api/ip');
  await page.route('**/api/ip', route => route.fulfill({ json: V4 }));
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByTestId('ip-address')).toHaveText('36.80.12.34');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/my-ip/');
  await expect(page.getByTestId('ip-address')).toHaveText('36.80.12.34');
  await expect(page.getByText('Alamat IP publik Anda', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salin IP' })).toBeVisible();
  await expect(page.getByTestId('ip-facts')).toContainText('Pusat data Cloudflare');
  await expect(page.getByText('IP Anda tidak dicatat atau disimpan').first()).toBeVisible();
});
