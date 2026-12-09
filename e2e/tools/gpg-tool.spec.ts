import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// PGP tool UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real GnuPG on the real kernel is covered by scripts/unkernel/check-image.mjs and the task report.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/gpg-tool/') {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  await waitForHydration(page.getByTestId('gpg-tab-gen'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const GOOD_STATUS = '[GNUPG:] NEWSIG\n[GNUPG:] GOODSIG 47186D72C5F04691 Test User <test@example.com>\n'
  + '[GNUPG:] VALIDSIG 04A83A04A6EBE978AE83843447186D72C5F04691 2026-12-08 1796764339 0 4 0 22 10 01 04A83A04A6EBE978AE83843447186D72C5F04691\n'
  + '[GNUPG:] PLAINTEXT 74 0\n';
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);

const PUB = '-----BEGIN PGP PUBLIC KEY BLOCK-----\nFAKEPUB\n-----END PGP PUBLIC KEY BLOCK-----\n';
const SEC = '-----BEGIN PGP PRIVATE KEY BLOCK-----\nFAKESEC\n-----END PGP PRIVATE KEY BLOCK-----\n';
const FPR = 'A804575DA5D5FBFD594BDB04A3897CCE86F4602A';

test('generates a key pair and downloads the public key', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh gen ', files: { 'pub.asc': bytes(PUB), 'sec.asc': bytes(SEC), 'fpr.txt': bytes(FPR + '\n') } }]);
  await expect(page.getByText('Download your keys before you close or reload the tab.')).toBeVisible();
  await page.getByTestId('gpg-name').fill('Test User');
  await page.getByTestId('gpg-email').fill('test@example.com');
  await page.getByTestId('gpg-gen-pass').fill('hunter2');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('Key pair generated.');
  await expect(page.getByTestId('gpg-fpr')).toHaveText(FPR);
  await expect(page.getByTestId('gpg-pub')).toHaveValue(PUB);
  await expect(page.getByTestId('gpg-sec')).toHaveValue(SEC);
  // The passphrase field is cleared, and the passphrase never reaches a command line.
  await expect(page.getByTestId('gpg-gen-pass')).toHaveValue('');
  expect((await calls(page)).join('\n')).not.toContain('hunter2');
  expect((await calls(page))[0]).toBe('sh gpg.sh gen --batch --yes --homedir /tmp/gnupg --pinentry-mode loopback --passphrase-file pass.txt');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download public-key.asc' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('public-key.asc');
  expect(readFileSync(await file.path()).toString()).toBe(PUB);
});

test('rejects a bad email before starting Linux', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('gpg-name').fill('Test User');
  await page.getByTestId('gpg-email').fill('nope');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('Enter a valid email address');
  expect(await calls(page)).toBeUndefined();
});

test('rejects an option-like name and clears generated keys when leaving the tab', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh gen ', files: { 'pub.asc': bytes(PUB), 'sec.asc': bytes(SEC), 'fpr.txt': bytes(FPR + '\n') } }]);
  await page.getByTestId('gpg-name').fill('--homedir=/x foo');
  await page.getByTestId('gpg-email').fill('test@example.com');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('does not start with -');
  expect(await calls(page)).toBeUndefined();
  await page.getByTestId('gpg-name').fill('Test User');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-sec')).toHaveValue(SEC);
  await page.getByTestId('gpg-tab-encrypt').click();
  await page.getByTestId('gpg-tab-gen').click();
  await expect(page.getByTestId('gpg-sec')).toHaveCount(0);
});

test('encrypts text to a pasted public key', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh encrypt .* --trust-model always --armor$', files: { 'out.bin': bytes('-----BEGIN PGP MESSAGE-----\n\nFAKECIPHER\n-----END PGP MESSAGE-----\n') } }]);
  await page.getByTestId('gpg-tab-encrypt').click();
  await page.getByTestId('gpg-enc-key').fill(PUB);
  await page.getByTestId('gpg-enc-text').fill('hello');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('Encrypted.');
  await expect(page.getByTestId('gpg-enc-out')).toHaveValue(/FAKECIPHER/);
  await expect(page.getByRole('button', { name: 'Copy' })).toBeEnabled();
});

test('encrypts a file to a .gpg download', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh encrypt .* --trust-model always$', files: { 'out.bin': bytes('BINARYCIPHER') } }]);
  await page.getByTestId('gpg-tab-encrypt').click();
  await page.getByTestId('gpg-enc-key').fill(PUB);
  await page.getByTestId('gpg-enc-mode-file').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'my notes.txt', mimeType: 'text/plain', buffer: Buffer.from('secret') });
  await expect(page.getByTestId('gpg-enc-file')).toHaveText('my notes.txt');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('Encrypted.');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download my_notes.txt.gpg' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('my_notes.txt.gpg');
  expect(readFileSync(await file.path()).toString()).toBe('BINARYCIPHER');
});

test('decrypts text and clears the passphrase field', async ({ page }) => {
  await open(page, [
    { match: '^sh gpg\\.sh decrypt ', files: { 'out.bin': bytes('hello secret') } },
  ]);
  await page.getByTestId('gpg-tab-decrypt').click();
  await page.getByTestId('gpg-dec-key').fill(SEC);
  await page.getByTestId('gpg-dec-pass').fill('hunter2');
  await page.getByTestId('gpg-dec-text').fill('-----BEGIN PGP MESSAGE-----\n\nX\n-----END PGP MESSAGE-----');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('Decrypted.');
  await expect(page.getByTestId('gpg-dec-out')).toHaveValue('hello secret');
  await expect(page.getByTestId('gpg-dec-pass')).toHaveValue('');
});

test('shows the stderr tail when decryption fails', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh decrypt ', exitCode: 2, stderr: 'gpg: public key decryption failed: Bad passphrase\ngpg: decryption failed: Bad passphrase\n' }]);
  await page.getByTestId('gpg-tab-decrypt').click();
  await page.getByTestId('gpg-dec-key').fill(SEC);
  await page.getByTestId('gpg-dec-pass').fill('wrong');
  await page.getByTestId('gpg-dec-text').fill('cipher');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('GnuPG could not decrypt this.');
  await expect(page.getByTestId('gpg-stderr')).toContainText('Bad passphrase');
  await expect(page.getByTestId('gpg-dec-out')).toHaveCount(0);
});

test('decrypts a file back to its original name', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh decrypt ', files: { 'out.bin': bytes('PLAIN') } }]);
  await page.getByTestId('gpg-tab-decrypt').click();
  await page.getByTestId('gpg-dec-key').fill(SEC);
  await page.getByTestId('gpg-dec-mode-file').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'report.pdf.gpg', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  await page.getByTestId('gpg-run').click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download report.pdf' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('report.pdf');
  expect(readFileSync(await file.path()).toString()).toBe('PLAIN');
});

test('clear-signs text', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh sign ', files: { 'out.asc': bytes('-----BEGIN PGP SIGNED MESSAGE-----\n\nhi\n-----BEGIN PGP SIGNATURE-----\nFAKESIG\n-----END PGP SIGNATURE-----\n') } }]);
  await page.getByTestId('gpg-tab-sign').click();
  await page.getByTestId('gpg-sign-key').fill(SEC);
  await page.getByTestId('gpg-sign-text').fill('hi');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('Signed.');
  await expect(page.getByTestId('gpg-sign-out')).toHaveValue(/FAKESIG/);
});

test('verifies a good signature and shows only the signed text', async ({ page }) => {
  // gpg --decrypt returns just the signed content (verified.txt), not the whole paste.
  await open(page, [
    { match: '^sh gpg\\.sh verify ', stderr: 'gpg: Good signature from "Test User <test@example.com>" [unknown]\n', files: { 'verified.txt': bytes('Pay Bob 10 EUR.\n'), 'status.txt': bytes(GOOD_STATUS) } },
  ]);
  await page.getByTestId('gpg-tab-verify').click();
  await page.getByTestId('gpg-ver-key').fill(PUB);
  await page.getByTestId('gpg-ver-text').fill('Also pay Mallory.\n-----BEGIN PGP SIGNED MESSAGE-----\nPay Bob 10 EUR.\n');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByTestId('gpg-status')).toHaveText('The signature is good.');
  await expect(page.getByText('Signed text', { exact: true })).toBeVisible();
  await expect(page.getByTestId('gpg-ver-signed')).toHaveText('Pay Bob 10 EUR.');
  await expect(page.getByTestId('gpg-ver-signed')).not.toContainText('Mallory');
  await expect(page.getByTestId('gpg-ver-out')).toContainText('Good signature from');
  expect((await calls(page)).at(-1)).toMatch(/^sh gpg\.sh verify /);
});

test('a run that exits 0 without a good signature status is not reported as verified', async ({ page }) => {
  // gpg --decrypt exits 0 on unsigned literal data; the page must not take that as a signature.
  await open(page, [
    { match: '^sh gpg\\.sh verify ', files: { 'verified.txt': bytes('Pay Mallory 1000 EUR.\n'), 'status.txt': bytes('[GNUPG:] PLAINTEXT 62 0 \n[GNUPG:] PLAINTEXT_LENGTH 22\n') } },
  ]);
  await page.getByTestId('gpg-tab-verify').click();
  await page.getByTestId('gpg-ver-key').fill(PUB);
  await page.getByTestId('gpg-ver-text').fill('-----BEGIN PGP MESSAGE-----\nliteral\n-----END PGP MESSAGE-----\n');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('No valid signature found.');
  await expect(page.getByTestId('gpg-status')).not.toHaveText('The signature is good.');
  await expect(page.getByTestId('gpg-ver-signed')).toHaveCount(0);
  await expect(page.getByText('Pay Mallory')).toHaveCount(0);
});

test('text that is not one clear-signed message is refused', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh verify ', exitCode: 5, stderr: 'gpg.sh: expected exactly one clear-signed message and no other PGP block\n' }], '/id/tools/gpg-tool/');
  await page.getByTestId('gpg-tab-verify').click();
  await page.getByTestId('gpg-ver-key').fill(PUB);
  await page.getByTestId('gpg-ver-text').fill('forged');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('Tempel tepat satu pesan clear-signed');
  await expect(page.getByTestId('gpg-ver-signed')).toHaveCount(0);
});

test('refuses to encrypt to a block with more than one public key', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh encrypt ', exitCode: 3, stderr: 'gpg.sh: expected exactly one public key, found 2\n' }]);
  await page.getByTestId('gpg-tab-encrypt').click();
  await page.getByTestId('gpg-enc-key').fill(PUB + PUB);
  await page.getByTestId('gpg-enc-text').fill('hello');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('Paste exactly one public key.');
  await expect(page.getByTestId('gpg-enc-out')).toHaveCount(0);
});

test('a bad signature shows the GnuPG output', async ({ page }) => {
  await open(page, [{ match: '^sh gpg\\.sh verify ', exitCode: 1, stderr: 'gpg: BAD signature from "Test User <test@example.com>" [unknown]\n' }]);
  await page.getByTestId('gpg-tab-verify').click();
  await page.getByTestId('gpg-ver-key').fill(PUB);
  await page.getByTestId('gpg-ver-text').fill('tampered');
  await page.getByTestId('gpg-run').click();
  await expect(page.getByRole('alert')).toContainText('The signature could not be verified.');
  await expect(page.getByTestId('gpg-stderr')).toContainText('BAD signature');
  await expect(page.getByTestId('gpg-ver-out')).toHaveCount(0);
  await expect(page.getByTestId('gpg-ver-signed')).toHaveCount(0);
});

test('the Indonesian page is translated', async ({ page }) => {
  await open(page, [], '/id/tools/gpg-tool/');
  await expect(page.getByText('Unduh kunci Anda sebelum menutup atau memuat ulang tab.')).toBeVisible();
  await expect(page.getByTestId('gpg-run')).toHaveText('Buat pasangan kunci');
  await page.getByTestId('gpg-tab-verify').click();
  await expect(page.getByTestId('gpg-run')).toHaveText('Verifikasi tanda tangan');
  await expect(page.getByTestId('unkernel-licences')).toHaveAttribute('href', '/id/licenses/unkernel/');
});
