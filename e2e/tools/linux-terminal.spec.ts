import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Linux Terminal UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__):
// its shell echoes typed input like a pty and answers `echo`, `ls` and the rules.
// The real kernel is covered in e2e/unkernel-engine.spec.ts.

async function open(page: Page, path = '/tools/linux-terminal/') {
  await page.addInitScript(() => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = [
      { match: '^uname', stdout: 'Linux gwt 6.1 aarch64\n' },
      { match: '^apk add curl$', stdout: 'WARNING: updating and opening https://dl-cdn.alpinelinux.org/alpine/v3.24/main/aarch64/APKINDEX.tar.gz: DNS: transient error (try again later)\nERROR: unable to select packages:\n  curl (no such package):\n' },
    ];
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  await page.goto(path);
  const start = page.getByRole('button', { name: /Start Linux|Mulai Linux/ });
  await expect(start).toBeEnabled();
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => /Start Linux|Mulai Linux/.test(x.textContent ?? ''));
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
  await start.click();
  await expect(page.locator('.xterm-rows')).toContainText('/mnt/io #');
}

/** Type a command line into the terminal and press Enter. */
async function type(page: Page, line: string) {
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
}

const row = (page: Page, text: string) =>
  page.locator('.xterm-rows > div').filter({ hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) });

test('typing echo hi shows hi', async ({ page }) => {
  await open(page);
  await expect(page.getByText('No internet inside the terminal; the programs listed below are installed.')).toBeVisible();
  await expect(page.getByTestId('programs')).toContainText('Python 3');
  await type(page, 'echo hi');
  await expect(row(page, 'hi')).toHaveCount(1);
  await type(page, 'uname -a');
  await expect(row(page, 'Linux gwt 6.1 aarch64')).toHaveCount(1);
});

test('uploads into /mnt/io, lists and downloads a file, and resets', async ({ page }) => {
  await open(page);
  await page.getByTestId('terminal-upload').setInputFiles({ name: 'notes one.txt', mimeType: 'text/plain', buffer: Buffer.from('hello from host') });
  await expect(page.getByTestId('terminal-status')).toHaveText('Added to /mnt/io: notes_one.txt');
  await page.locator('.xterm-helper-textarea').focus();
  await type(page, 'ls');
  await expect(row(page, 'notes_one.txt')).toHaveCount(1);

  await page.getByRole('button', { name: 'Download a file from /mnt/io' }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download notes_one.txt' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('notes_one.txt');
  expect(readFileSync(await file.path()).toString()).toBe('hello from host');

  await page.getByRole('button', { name: 'Reset: restart Linux and empty /mnt/io' }).click();
  await expect(page.locator('.xterm-rows')).toContainText('/mnt/io #');
  await expect(row(page, 'notes_one.txt')).toHaveCount(0);
  await page.getByRole('button', { name: 'Download a file from /mnt/io' }).click();
  await expect(page.getByText('No files in /mnt/io yet.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('No files in /mnt/io yet.')).toBeHidden();
});

test('shows the exit message after exit, in Indonesian', async ({ page }) => {
  await open(page, '/id/tools/linux-terminal/');
  await expect(page.getByText('Tidak ada internet di dalam terminal; program yang tercantum di bawah sudah terpasang.')).toBeVisible();
  await type(page, 'exit');
  await expect(page.getByTestId('terminal-status')).toHaveText('Shell sudah keluar. Tekan Reset untuk memulai lagi.');
});

test('says there is no internet at the start, and once when apk fails for it', async ({ page }) => {
  await open(page);
  const rows = page.locator('.xterm-rows');
  await expect(rows).toContainText('No internet here: apk add, curl and wget');
  const hint = 'This terminal has no internet, so apk cannot install packages';
  await expect(rows).not.toContainText(hint);
  await type(page, 'apk add curl');
  await expect(rows).toContainText(hint);
  await type(page, 'apk add curl');
  await expect(page.locator('.xterm-rows > div').filter({ hasText: hint })).toHaveCount(1);
});
