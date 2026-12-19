import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Linux Terminal UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__):
// its shell echoes typed input like a pty and answers `echo`, `ls` and the rules.
// The real kernel is covered in e2e/unkernel-engine.spec.ts.

async function open(page: Page, path = '/tools/linux-terminal/', network?: 'off' | 'packages') {
  if (network) await page.addInitScript(n => { try { localStorage.setItem('gwt:linux-terminal:network', n); } catch { /* */ } }, network);
  await page.addInitScript(() => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = [
      { match: '^uname', stdout: 'Linux gwt 6.1 aarch64\n' },
      { match: '^curl -s https://example.com$', stdout: 'curl: (56) Recv failure: Connection reset by peer\n' },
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
  await open(page, undefined, 'off');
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
  await open(page, '/id/tools/linux-terminal/', 'off');
  await expect(page.getByText('Tidak ada internet di dalam terminal; program yang tercantum di bawah sudah terpasang.')).toBeVisible();
  await type(page, 'exit');
  await expect(page.getByTestId('terminal-status')).toHaveText('Shell sudah keluar. Tekan Reset untuk memulai lagi.');
});

test('says there is no internet at the start, and once when apk fails for it', async ({ page }) => {
  await open(page, undefined, 'off');
  const rows = page.locator('.xterm-rows');
  await expect(rows).toContainText('No internet here: apk add, curl and wget');
  const hint = 'This terminal has no internet, so apk cannot install packages';
  await expect(rows).not.toContainText(hint);
  await type(page, 'apk add curl');
  await expect(rows).toContainText(hint);
  await type(page, 'apk add curl');
  await expect(page.locator('.xterm-rows > div').filter({ hasText: hint })).toHaveCount(1);
});

const profile = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_PROFILE__?: string }).__E2E_UNKERNEL_PROFILE__);

test('package sources are on by default: banner, source buttons, and a hint for blocked sites', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('radio', { name: 'Package sources' })).toBeChecked();
  await expect(page.getByText(/^Package sources: apk update, apk add, pip and npm work/)).toBeVisible();
  expect(await profile(page)).toBe('net-pkg');
  const rows = page.locator('.xterm-rows');
  await expect(rows).toContainText('Package sources are on: try apk update');

  await page.getByRole('button', { name: 'Set up npm' }).click();
  await expect(rows).toContainText('npm config set registry http://registry.npmjs.org.pkg.gwt/');
  await page.getByRole('button', { name: 'Add Alpine edge' }).click();
  await expect(rows).toContainText('@edge https://dl-cdn.alpinelinux.org/alpine/edge/main');

  const hint = 'That site is outside the package sources.';
  await page.locator('.xterm-helper-textarea').focus();
  await type(page, 'curl -s https://example.com');
  await expect(rows).toContainText(hint);
  await type(page, 'curl -s https://example.com');
  await expect(page.locator('.xterm-rows > div').filter({ hasText: hint })).toHaveCount(1);
});

test('Open web restarts Linux with the open relay, warns, and is not remembered', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Open web' }).check();
  await page.getByTestId('terminal').scrollIntoViewIfNeeded();
  await expect(page.getByText(/Traffic goes through goodwebtools.com, up to 512 MB per session/)).toBeVisible();
  await expect(page.locator('.xterm-rows')).toContainText('Open web is on: curl, wget and apk');
  await expect(page.locator('.xterm-rows')).not.toContainText('Package sources are on');
  expect(await profile(page)).toBe('net-web');
  await page.locator('.xterm-helper-textarea').focus();
  await type(page, 'curl -s https://example.com');
  await expect(page.locator('.xterm-rows')).toContainText('sites hosted on Cloudflare');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Package sources' })).toBeChecked();
});

test('Off is remembered and hides the package sources, in Indonesian', async ({ page }) => {
  await open(page, '/id/tools/linux-terminal/');
  await page.getByRole('radio', { name: 'Mati' }).check();
  await expect(page.locator('.xterm-rows')).toContainText('Tidak ada internet di sini');
  expect(await profile(page)).toBe('default');
  await expect(page.getByRole('button', { name: 'Siapkan npm' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Mati' })).toBeChecked();
});

const termText = (page: Page) => page.evaluate(() => (window as unknown as { __GWT_TERMINAL_TEXT__?: () => string }).__GWT_TERMINAL_TEXT__?.() ?? '');

test('the Ghostty renderer runs the shell, and the choice is remembered', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Ghostty (beta)' }).check();
  await expect(page.getByTestId('terminal')).toHaveAttribute('data-renderer', 'ghostty');
  await expect(page.getByTestId('terminal').locator('canvas')).toBeVisible();
  await expect(page.locator('.xterm-rows')).toHaveCount(0);
  await expect.poll(() => termText(page)).toContain('/mnt/io #');
  await expect.poll(() => termText(page)).toContain('Package sources are on');
  await page.getByTestId('terminal').click();
  await type(page, 'echo hi');
  await expect.poll(() => termText(page)).toMatch(/^hi$/m);
  await page.getByRole('button', { name: 'Set up npm' }).click();
  await expect.poll(() => termText(page)).toContain('npm config set registry');

  await page.reload();
  await expect(page.getByRole('radio', { name: 'Ghostty (beta)' })).toBeChecked();
  await page.getByRole('radio', { name: 'Standard' }).check();
  await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
  await expect(page.locator('.xterm-rows')).toContainText('/mnt/io #');
});

// Phone keyboards (Android Gboard and others) send keydown with keyCode 229 and
// deliver the text through beforeinput/input or a composition, not through key events.
test('the Ghostty renderer takes typing from a phone keyboard', async ({ page }) => {
  await open(page);
  await page.getByRole('radio', { name: 'Ghostty (beta)' }).check();
  await expect.poll(() => termText(page)).toContain('/mnt/io #');
  await page.getByTestId('terminal').locator('canvas').click();
  const imeKey = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true } as KeyboardEventInit));
  });
  const imeInput = (inputType: string, data: string | null) => page.evaluate(([t, d]) => {
    const el = document.activeElement as HTMLElement;
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true } as KeyboardEventInit));
    el.dispatchEvent(new InputEvent('beforeinput', { inputType: t, data: d, bubbles: true, cancelable: true }));
  }, [inputType, data] as const);

  // Letters committed one by one, with no key events at all (CDP insertText).
  await page.keyboard.insertText('echo pho');
  // Letters sent as keyCode 229 + beforeinput, then a Backspace the same way.
  await imeInput('insertText', 'n');
  await imeInput('insertText', 'x');
  await imeInput('deleteContentBackward', null);
  await imeInput('insertText', 'e');
  await imeKey();
  await imeInput('insertLineBreak', null);
  await expect.poll(() => termText(page)).toMatch(/^phone$/m);

  // A word typed through a composition (underlined, with suggestions) shows letter by
  // letter while it is typed, and is sent once.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'echo wor', selectionStart: 8, selectionEnd: 8 });
  await expect.poll(() => termText(page)).toContain('# echo wor');
  await cdp.send('Input.imeSetComposition', { text: 'echo word', selectionStart: 9, selectionEnd: 9 });
  await cdp.send('Input.insertText', { text: 'echo word' });
  await page.keyboard.press('Enter');
  await expect.poll(() => termText(page)).toMatch(/^word$/m);
  expect(await termText(page)).not.toContain('echo wordecho word');

  // Autocorrect replaces the word being composed: the terminal gets the corrected word.
  await cdp.send('Input.imeSetComposition', { text: 'echo teh', selectionStart: 8, selectionEnd: 8 });
  await cdp.send('Input.insertText', { text: 'echo the' });
  await page.keyboard.press('Enter');
  await expect.poll(() => termText(page)).toMatch(/^the$/m);

  // Enter still works after a composition.
  await page.keyboard.insertText('echo after');
  await page.keyboard.press('Enter');
  await expect.poll(() => termText(page)).toMatch(/^after$/m);
});
