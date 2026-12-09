import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// SSH Key Generator UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// Real ssh-keygen on the real kernel is covered by the task report.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[], path = '/tools/ssh-keygen/') {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  await waitForHydration(page.getByTestId('ssh-run'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);

const PRIV = '-----BEGIN OPENSSH PRIVATE KEY-----\nFAKEKEY\n-----END OPENSSH PRIVATE KEY-----\n';
const PUB = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAKEFAK me@example.com';
const FPR = 'SHA256:PDNcuV+gSfeiqDpCl6jF4PPmUjMOlJXWAyEx+JbH5yI';
const gen = (base: string) => ({ match: `^ssh-keygen -t `, files: { [base]: bytes(PRIV), [`${base}.pub`]: bytes(PUB + '\n') } });
const fprRule = (base: string): Rule => ({ match: `^ssh-keygen -l -E sha256 -f ${base}\\.pub$`, stdout: `256 ${FPR} me@example.com (ED25519)\n` });

test('generates an ed25519 key, shows the fingerprint and downloads both files', async ({ page }) => {
  await open(page, [fprRule('id_ed25519'), gen('id_ed25519')]);
  await expect(page.getByTestId('ssh-nopass')).toBeVisible();
  await page.getByTestId('ssh-comment').fill('me@example.com');
  await page.getByTestId('ssh-run').click();
  await expect(page.getByTestId('ssh-status')).toHaveText('Key pair created.');
  await expect(page.getByTestId('ssh-pub-out')).toHaveValue(PUB);
  await expect(page.getByTestId('ssh-fpr')).toHaveText(FPR);
  await expect(page.getByTestId('ssh-howto')).toContainText('chmod 600 ~/.ssh/id_ed25519');
  expect(await calls(page)).toEqual([
    'ssh-keygen -t ed25519 -C me@example.com -N  -f id_ed25519',
    'ssh-keygen -l -E sha256 -f id_ed25519.pub',
  ]);
  let dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download id_ed25519', exact: true }).click();
  let file = await dl;
  expect(file.suggestedFilename()).toBe('id_ed25519');
  expect(readFileSync(await file.path()).toString()).toBe(PRIV);
  dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download id_ed25519.pub' }).click();
  file = await dl;
  expect(file.suggestedFilename()).toBe('id_ed25519.pub');
  expect(readFileSync(await file.path()).toString()).toBe(PUB + '\n');
});

test('rsa-4096 passes -b 4096, names the files id_rsa, and clears the key when the type changes', async ({ page }) => {
  await open(page, [fprRule('id_rsa'), gen('id_rsa')]);
  await page.getByTestId('ssh-type').selectOption('rsa-4096');
  await expect(page.getByText('An RSA 4096 key can take 10 seconds or more')).toBeVisible();
  await page.getByTestId('ssh-run').click();
  await expect(page.getByTestId('ssh-status')).toHaveText('Key pair created.');
  expect((await calls(page))[0]).toBe('ssh-keygen -t rsa -b 4096 -C  -N  -f id_rsa');
  await expect(page.getByRole('button', { name: 'Download id_rsa', exact: true })).toBeVisible();
  await page.getByTestId('ssh-type').selectOption('ecdsa');
  await expect(page.getByTestId('ssh-pub-out')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download id_rsa', exact: true })).toHaveCount(0);
});

test('reset clears the form and the private key', async ({ page }) => {
  await open(page, [fprRule('id_ed25519'), gen('id_ed25519')]);
  await page.getByTestId('ssh-comment').fill('me@example.com');
  await page.getByTestId('ssh-run').click();
  await expect(page.getByTestId('ssh-pub-out')).toBeVisible();
  await page.getByTestId('ssh-reset').click();
  await expect(page.getByTestId('ssh-pub-out')).toHaveCount(0);
  await expect(page.getByTestId('ssh-comment')).toHaveValue('');
});

test('validates the passphrase and the comment before starting Linux', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('ssh-pass').fill('abcde');
  await page.getByTestId('ssh-confirm').fill('abcdf');
  await page.getByTestId('ssh-run').click();
  await expect(page.getByRole('alert')).toContainText('do not match');
  await page.getByTestId('ssh-pass').fill('abcd');
  await page.getByTestId('ssh-confirm').fill('abcd');
  await page.getByTestId('ssh-run').click();
  await expect(page.getByRole('alert')).toContainText('at least 5 characters');
  await page.getByTestId('ssh-pass').fill('');
  await page.getByTestId('ssh-confirm').fill('');
  await page.getByTestId('ssh-comment').fill('x'.repeat(201));
  await page.getByTestId('ssh-run').click();
  await expect(page.getByRole('alert')).toContainText('single line');
  expect(await calls(page)).toBeUndefined();
});

test('a passphrase is only sent as the -N value and is never rendered or kept in the form', async ({ page }) => {
  const SECRET = 'correct horse battery';
  await open(page, [fprRule('id_ed25519'), gen('id_ed25519')]);
  await page.getByTestId('ssh-pass').fill(SECRET);
  await page.getByTestId('ssh-confirm').fill(SECRET);
  await expect(page.getByTestId('ssh-nopass')).toHaveCount(0);
  await page.getByTestId('ssh-run').click();
  await expect(page.getByTestId('ssh-status')).toHaveText('Key pair created.');
  const c = await calls(page);
  expect(c[0]).toBe(`ssh-keygen -t ed25519 -C  -N ${SECRET} -f id_ed25519`);
  expect(c.slice(1).join('\n')).not.toContain(SECRET);
  await expect(page.getByTestId('ssh-pass')).toHaveValue('');
  await expect(page.getByTestId('ssh-confirm')).toHaveValue('');
  expect(await page.locator('body').innerText()).not.toContain(SECRET);
  expect(await page.content()).not.toContain(SECRET);
});

test('shows the stderr tail when ssh-keygen fails, without the passphrase', async ({ page }) => {
  const SECRET = 'hunter2hunter2';
  await open(page, [{ match: '^ssh-keygen -t ', exitCode: 1, stderr: `Saving key "id_ed25519" failed: Permission denied (${SECRET})\n` }]);
  await page.getByTestId('ssh-pass').fill(SECRET);
  await page.getByTestId('ssh-confirm').fill(SECRET);
  await page.getByTestId('ssh-run').click();
  await expect(page.getByRole('alert')).toContainText('ssh-keygen could not create the key pair.');
  await expect(page.getByTestId('ssh-stderr')).toContainText('Permission denied');
  expect(await page.locator('body').innerText()).not.toContain(SECRET);
  await expect(page.getByTestId('ssh-pub-out')).toHaveCount(0);
});

test('the Indonesian page is translated', async ({ page }) => {
  await open(page, [], '/id/tools/ssh-keygen/');
  await expect(page.getByText('Unduh terlebih dahulu.')).toBeVisible();
  await expect(page.getByTestId('ssh-run')).toHaveText('Buat pasangan kunci');
  await expect(page.getByTestId('ssh-nopass')).toContainText('Tanpa frasa sandi');
});
