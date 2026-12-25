import { test, expect, type Page, type Route } from '@playwright/test';
import { waitForHydration } from '../hydration';

// DNS Lookup: the browser asks cloudflare-dns.com and dns.google directly; both are mocked.
const A = (data: string[], ttl = 300) => ({ Status: 0, AD: true, Answer: data.map(d => ({ name: 'example.com.', type: 1, TTL: ttl, data: d })) });

function answer(url: URL) {
  const name = url.searchParams.get('name');
  const type = url.searchParams.get('type');
  if (type === 'PTR') return { Status: 0, Answer: [{ name: `${name}.`, type: 12, TTL: 600, data: 'dns.google.' }] };
  if (type === 'MX') return { Status: 0, Answer: [{ name: 'example.com.', type: 15, TTL: 3600, data: '10 mail.example.com.' }] };
  if (name === 'gone.example') return { Status: 3 };
  // Japan sees a different (CDN) address.
  if (url.searchParams.get('edns_client_subnet') === '126.0.0.0/24') return A(['93.184.216.99'], 60);
  return A(['93.184.216.34']);
}

async function open(page: Page, path = '/tools/dns-lookup/', googleDown = false) {
  const asked: string[] = [];
  const fulfil = (route: Route) => { asked.push(route.request().url()); return route.fulfill({ json: answer(new URL(route.request().url())), headers: { 'access-control-allow-origin': '*' } }); };
  await page.route('https://cloudflare-dns.com/**', fulfil);
  await page.route('https://dns.google/**', route => (googleDown ? route.abort() : fulfil(route)));
  await page.goto(path);
  await waitForHydration(page.locator('#dns-name'));
  return asked;
}

test('looks up A records with TTLs and marks the region that differs', async ({ page }) => {
  const asked = await open(page);
  await page.getByLabel('Domain or IP address').fill('https://Example.com/some/page');
  await page.getByRole('button', { name: 'Look up' }).click();
  const records = page.getByTestId('dns-records');
  await expect(records).toContainText('93.184.216.34');
  await expect(records).toContainText('5m');
  await expect(records).toContainText('DNSSEC validated');
  const prop = page.getByTestId('dns-propagation');
  await expect(prop.locator('tbody tr')).toHaveCount(8);
  await expect(prop.locator('tr[data-target="google-id"]')).toContainText('Same');
  await expect(prop.locator('tr[data-target="google-jp"]')).toContainText('93.184.216.99');
  await expect(prop.locator('tr[data-target="google-jp"]')).toContainText('Different');
  await expect(page.getByTestId('dns-verdict')).toContainText('Resolvers disagree');
  expect(asked.some(u => u.startsWith('https://cloudflare-dns.com/dns-query?name=example.com&type=A'))).toBe(true);
  expect(asked.some(u => u.includes('edns_client_subnet=36.80.0.0%2F24'))).toBe(true);
});

test('MX records and a domain that does not exist', async ({ page }) => {
  await open(page);
  await page.getByLabel('Domain or IP address').fill('example.com');
  await page.getByLabel('Record type').selectOption('MX');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByTestId('dns-records')).toContainText('10 mail.example.com.');
  await expect(page.getByTestId('dns-verdict')).toHaveText('Every resolver gives the same answer.');
  await page.getByLabel('Domain or IP address').fill('gone.example');
  await page.getByLabel('Record type').selectOption('A');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByTestId('dns-records')).toContainText('does not exist (NXDOMAIN)');
});

test('an IP address gets its reverse DNS name', async ({ page }) => {
  await open(page);
  await page.getByLabel('Domain or IP address').fill('8.8.8.8');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByTestId('dns-reverse')).toContainText('8.8.8.8.in-addr.arpa');
  await expect(page.getByTestId('dns-records')).toContainText('dns.google.');
});

test('rejects junk and shows a resolver that cannot be reached', async ({ page }) => {
  await open(page, '/tools/dns-lookup/', true);
  await page.getByLabel('Domain or IP address').fill('not a domain');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByRole('alert')).toContainText('doesn’t look like a domain');
  await page.getByLabel('Domain or IP address').fill('example.com');
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByTestId('dns-records')).toContainText('93.184.216.34');
  await expect(page.getByTestId('dns-propagation').locator('tr[data-target="google"]')).toContainText('Could not reach the resolver');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/dns-lookup/');
  await page.getByLabel('Domain atau alamat IP').fill('example.com');
  await page.getByRole('button', { name: 'Cek', exact: true }).click();
  await expect(page.getByText('Record dari Cloudflare (1.1.1.1)')).toBeVisible();
  await expect(page.getByTestId('dns-propagation').locator('tr[data-target="google-id"]')).toContainText('Google, dilihat dari Indonesia');
  await expect(page.getByText('server situs ini tidak terlibat').first()).toBeVisible();
});
