import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// SSL Certificate & CSR tool UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real OpenSSL on the real kernel is covered by the task report.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/openssl-tool/') {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  await waitForHydration(page.getByTestId('ossl-tab-csr'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);

const KEY = '-----BEGIN PRIVATE KEY-----\nFAKEKEY\n-----END PRIVATE KEY-----\n';
const CSR = '-----BEGIN CERTIFICATE REQUEST-----\nFAKECSR\n-----END CERTIFICATE REQUEST-----\n';
const CERT = '-----BEGIN CERTIFICATE-----\nFAKECERT\n-----END CERTIFICATE-----\n';
const TEXT = 'Certificate:\n    Data:\n        Subject: CN=example.com\n';

test('creates a CSR and key, with SANs, and downloads the CSR', async ({ page }) => {
  await open(page, [{ match: '^openssl req -new ', files: { 'key.pem': bytes(KEY), 'req.csr': bytes(CSR) } }]);
  await expect(page.getByText('gone when you switch tabs or close the page. Download it first.')).toBeVisible();
  await page.getByTestId('ossl-cn').fill('example.com');
  await page.getByTestId('ossl-sans').fill('www.example.com, 192.0.2.10');
  await page.getByTestId('ossl-org').fill('Example Corp');
  await page.getByTestId('ossl-country').fill('id');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByTestId('ossl-status')).toHaveText('CSR and private key created.');
  await expect(page.getByTestId('ossl-csr-out')).toHaveValue(CSR);
  await expect(page.getByTestId('ossl-key-out')).toHaveValue(KEY);
  await expect(page.getByText('Keep the private key secret.')).toBeVisible();
  expect((await calls(page))[0]).toBe('openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -noenc -utf8 -keyout key.pem -out req.csr -subj /CN=example.com/O=Example Corp/C=ID -addext subjectAltName=DNS:example.com,DNS:www.example.com,IP:192.0.2.10');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download request.csr' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('request.csr');
  expect(readFileSync(await file.path()).toString()).toBe(CSR);
});

test('rejects subject injection before starting Linux', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('ossl-cn').fill('a/O=evil');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('Enter a domain name');
  expect(await calls(page)).toBeUndefined();
  await page.getByTestId('ossl-cn').fill('example.com');
  await page.getByTestId('ossl-sans').fill('a.com,DNS:evil.com');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('Each alternative name');
  await page.getByTestId('ossl-sans').fill('');
  await page.getByTestId('ossl-country').fill('IDN');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('two-letter country code');
  expect(await calls(page)).toBeUndefined();
});

test('creates a self-signed certificate and clears the key when leaving the tab', async ({ page }) => {
  await open(page, [{ match: '^openssl req -x509 ', files: { 'key.pem': bytes(KEY), 'cert.pem': bytes(CERT) } }]);
  await page.getByTestId('ossl-tab-self').click();
  await page.getByTestId('ossl-cn').fill('*.example.com');
  await page.getByTestId('ossl-key').selectOption('rsa-4096');
  await expect(page.getByText('An RSA 4096 key can take 10 seconds or more')).toBeVisible();
  await page.getByTestId('ossl-days').fill('90');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByTestId('ossl-status')).toHaveText('Certificate and private key created.');
  await expect(page.getByTestId('ossl-cert-out')).toHaveValue(CERT);
  await expect(page.getByTestId('ossl-key-out')).toHaveValue(KEY);
  expect((await calls(page))[0]).toContain('-newkey rsa:4096 -noenc -utf8 -keyout key.pem -days 90 -out cert.pem -subj /CN=*.example.com -addext subjectAltName=DNS:*.example.com');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download private.key' }).click();
  expect(readFileSync(await (await dl).path()).toString()).toBe(KEY);
  await page.getByTestId('ossl-tab-decode').click();
  await page.getByTestId('ossl-tab-self').click();
  await expect(page.getByTestId('ossl-key-out')).toHaveCount(0);
});

test('rejects a bad number of days', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('ossl-tab-self').click();
  await page.getByTestId('ossl-cn').fill('example.com');
  await page.getByTestId('ossl-days').fill('5000');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('from 1 to 3650');
  expect(await calls(page)).toBeUndefined();
});

test('decodes a pasted certificate and a CSR (auto-detected)', async ({ page }) => {
  await open(page, [
    { match: '^openssl x509 -noout -text -in in\\.pem$', stdout: TEXT },
    { match: '^openssl req -noout -text -in in\\.pem$', stdout: 'Certificate Request:\n    Data:\n        Subject: CN=example.com\n' },
  ]);
  await page.getByTestId('ossl-tab-decode').click();
  await page.getByTestId('ossl-decode-in').fill(CERT);
  await page.getByTestId('ossl-run').click();
  await expect(page.getByTestId('ossl-status')).toHaveText('Decoded.');
  await expect(page.getByTestId('ossl-decoded')).toContainText('Subject: CN=example.com');
  await page.getByTestId('ossl-decode-in').fill(CSR);
  await page.getByTestId('ossl-run').click();
  await expect(page.getByTestId('ossl-decoded')).toContainText('Certificate Request:');
});

test('decodes a DER .cer upload with -inform DER, and refuses a private key', async ({ page }) => {
  await open(page, [{ match: '^openssl x509 -noout -text -inform DER -in in\\.pem$', stdout: TEXT }]);
  await page.getByTestId('ossl-tab-decode').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'site.cer', mimeType: 'application/pkix-cert', buffer: Buffer.from([0x30, 0x82, 0x01, 0x0a, 0x30]) });
  await expect(page.getByTestId('ossl-file')).toHaveText('site.cer');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByTestId('ossl-decoded')).toContainText('Subject: CN=example.com');
  await page.getByTestId('ossl-decode-in').fill(KEY);
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('Private keys are not decoded here.');
});

test('shows the stderr tail when OpenSSL fails', async ({ page }) => {
  await open(page, [{ match: '^openssl x509 ', exitCode: 1, stderr: '.+*\nCould not read certificate from in.pem\nUnable to load certificate\n' }]);
  await page.getByTestId('ossl-tab-decode').click();
  await page.getByTestId('ossl-decode-in').fill('-----BEGIN CERTIFICATE-----\nbroken\n-----END CERTIFICATE-----\n');
  await page.getByTestId('ossl-run').click();
  await expect(page.getByRole('alert')).toContainText('OpenSSL could not read this.');
  await expect(page.getByTestId('ossl-stderr')).toContainText('Unable to load certificate');
  await expect(page.getByTestId('ossl-decoded')).toHaveCount(0);
});

test('the Indonesian page is translated', async ({ page }) => {
  await open(page, [], '/id/tools/openssl-tool/');
  await expect(page.getByText('Unduh terlebih dahulu.')).toBeVisible();
  await expect(page.getByTestId('ossl-run')).toHaveText('Buat CSR dan kunci');
  await page.getByTestId('ossl-tab-decode').click();
  await expect(page.getByTestId('ossl-run')).toHaveText('Baca isi');
});
