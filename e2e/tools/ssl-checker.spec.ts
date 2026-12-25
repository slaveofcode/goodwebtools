import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

// SSL Checker: /api/ssl is the Worker route (astro dev doesn't serve it), so it is mocked.
const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString().replace(/\.\d+Z$/, 'Z');
const cert = (o: Record<string, unknown>) => ({
  id: 101, issuer: "C=US, O=Let's Encrypt, CN=R11", commonName: 'example.com', sans: ['example.com', 'www.example.com'],
  notBefore: iso(-20), notAfter: iso(70), serial: '04aa', loggedAt: iso(-20), ...o,
});
const answer = (host: string, certs: object[], live: object = { ok: true, status: 301, location: 'https://www.example.com/' }) =>
  ({ host, checkedAt: new Date().toISOString(), live, ct: { status: 'ok', certs, total: certs.length, truncated: false } });

async function open(page: Page, path = '/tools/ssl-checker/', handler: (host: string) => { status?: number; json: object } = h => ({
  json: answer(h, [cert({}), cert({ id: 100, serial: '03bb', issuer: "C=US, O=Let's Encrypt, CN=R10", notBefore: iso(-110), notAfter: iso(-20) })]),
})) {
  const asked: string[] = [];
  await page.route('**/api/ssl?*', route => {
    const host = new URL(route.request().url()).searchParams.get('host') ?? '';
    asked.push(host);
    const r = handler(host);
    return route.fulfill({ status: r.status ?? 200, json: r.json });
  });
  await page.goto(path);
  await waitForHydration(page.locator('#ssl-host'));
  return asked;
}

async function checkHost(page: Page, host: string, button = 'Check') {
  await page.locator('#ssl-host').fill(host);
  await page.getByRole('button', { name: button, exact: true }).click();
}

test('shows days left, issuer, SANs, live result and history', async ({ page }) => {
  const asked = await open(page);
  await checkHost(page, 'https://Example.com/login');
  expect(asked).toEqual(['example.com']);
  await expect(page.getByTestId('ssl-live')).toContainText('answers over HTTPS (status 301)');
  await expect(page.getByTestId('ssl-live')).toContainText('https://www.example.com/');
  await expect(page.getByTestId('ssl-days')).toHaveText(/^(69|70) days left$/);
  const current = page.getByTestId('ssl-current');
  await expect(current).toContainText("Let's Encrypt (R11)");
  await expect(page.getByTestId('ssl-sans')).toHaveText('example.com, www.example.com');
  await expect(page.getByTestId('ssl-warnings')).toHaveCount(0);
  const rows = page.getByTestId('ssl-history').locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Expired');
  await expect(rows.first().getByRole('link', { name: 'View on crt.sh' })).toHaveAttribute('href', 'https://crt.sh/?id=101');
});

test('warns about a certificate that expires soon and does not cover the host', async ({ page }) => {
  await open(page, '/tools/ssl-checker/', h => ({ json: answer(h, [cert({ notAfter: iso(12), sans: ['other.example.net'] })], { ok: false, error: 'tls', status: 526 }) }));
  await checkHost(page, 'shop.example.com');
  await expect(page.getByTestId('ssl-live')).toContainText('certificate or TLS setup is not accepted');
  const w = page.getByTestId('ssl-warnings');
  await expect(w).toContainText('less than 30 days');
  await expect(w).toContainText('not one of the names');
});

test('says the CT log is temporarily unavailable and retries', async ({ page }) => {
  let calls = 0;
  await open(page, '/tools/ssl-checker/', h => (++calls === 1
    ? { json: { host: h, checkedAt: new Date().toISOString(), live: { ok: true, status: 200 }, ct: { status: 'unavailable', reason: 'timeout' } } }
    : { json: answer(h, [cert({})]) }));
  await checkHost(page, 'example.com');
  await expect(page.getByTestId('ssl-ct-down')).toContainText('Certificate Transparency logs temporarily unavailable');
  await expect(page.getByTestId('ssl-live')).toContainText('status 200');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('ssl-days')).toBeVisible();
  await expect(page.getByTestId('ssl-ct-down')).toHaveCount(0);
});

test('refuses IP addresses locally and reports rate limiting', async ({ page }) => {
  const asked = await open(page, '/tools/ssl-checker/', () => ({ status: 429, json: { error: 'rate' } }));
  await checkHost(page, '192.168.1.1');
  await expect(page.getByRole('alert')).toContainText('not an IP address');
  await checkHost(page, 'localhost');
  await expect(page.getByRole('alert')).toContainText('public domain name');
  expect(asked).toEqual([]);
  await checkHost(page, 'example.com');
  await expect(page.getByRole('alert')).toContainText('Too many checks');
});

test('decodes a pasted PEM certificate in the browser', async ({ page }) => {
  const asked = await open(page);
  await page.getByRole('button', { name: 'Decode a certificate (PEM)' }).click();
  await page.getByLabel('PEM certificate').fill(fs.readFileSync('e2e/fixtures/ssl-ec-cert.pem', 'utf8'));
  const c = page.getByTestId('pem-cert');
  await expect(c).toContainText('contoh.co.id, *.contoh.co.id, 203.0.113.7');
  await expect(c).toContainText('EC P-256');
  await expect(c).toContainText('ECDSA with SHA-256');
  await expect(c).toContainText('95:F9:FE:36:1A:D1:EB:7C');
  await expect(c).toContainText('Self-signed');
  await expect(page.getByTestId('pem-days')).toBeVisible();
  expect(asked).toEqual([]);
  await page.getByLabel('PEM certificate').fill('not a certificate');
  await expect(page.getByRole('alert')).toContainText('No certificate found');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/ssl-checker/');
  await checkHost(page, 'example.com', 'Cek');
  await expect(page.getByTestId('ssl-days')).toHaveText(/^Sisa (69|70) hari$/);
  await expect(page.getByText('Sertifikat yang dipakai (terbaru yang berlaku)')).toBeVisible();
  await expect(page.getByTestId('ssl-history').locator('tbody tr').nth(1)).toContainText('Kedaluwarsa');
  await expect(page.getByText('nama domain yang Anda ketik dikirim ke server situs ini').first()).toBeVisible();
});

test('a Cert Spotter answer shows the SHA-256 fingerprint and links each certificate', async ({ page }) => {
  const sha = 'bb22'.repeat(16);
  await open(page, '/tools/ssl-checker/', h => ({
    json: {
      ...answer(h, [cert({ id: 0, serial: '', sha256: sha, commonName: null, loggedAt: null }), cert({ id: 0, serial: '', sha256: 'aa11'.repeat(16), notBefore: iso(-110), notAfter: iso(-20) })]),
      ct: { status: 'ok', source: 'certspotter', certs: [cert({ id: 0, serial: '', sha256: sha, commonName: null, loggedAt: null }), cert({ id: 0, serial: '', sha256: 'aa11'.repeat(16), notBefore: iso(-110), notAfter: iso(-20) })], total: 2, truncated: false },
    },
  }));
  await checkHost(page, 'example.com');
  await expect(page.getByTestId('ssl-current')).toContainText('SHA-256 fingerprint');
  await expect(page.getByTestId('ssl-current')).toContainText(sha);
  await expect(page.getByTestId('ssl-current')).not.toContainText('Serial');
  const rows = page.getByTestId('ssl-history').locator('tbody tr');
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByRole('link', { name: 'View on crt.sh' })).toHaveAttribute('href', `https://crt.sh/?q=${sha}`);
  await expect(page.getByTestId('ssl-source')).toContainText('Cert Spotter');
});
