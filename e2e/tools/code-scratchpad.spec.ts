import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Code Scratchpad Run (unkernel beta) with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; delayMs?: number };

async function open(page: Page, rules: Rule[], on: boolean) {
  await page.addInitScript(([r, enabled]) => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = r;
    try { localStorage.setItem('gwt-unkernel', enabled ? '1' : '0'); } catch { /* ignore */ }
  }, [rules, on] as const);
  await page.goto('/tools/code-scratchpad/');
  await waitForHydration(page.getByRole('button', { name: 'New file' }));
}

async function addFile(page: Page, name: string) {
  page.once('dialog', d => d.accept(name));
  await page.getByRole('button', { name: 'New file' }).click();
}

const runBtn = (page: Page) => page.getByRole('button', { name: 'Run', exact: true });

test('Run shows for .py and runs python3 with stdout, stderr and exit code', async ({ page }) => {
  await open(page, [{ match: '^python3 hello\\.py$', stdout: 'hi there\n', stderr: 'warn: oops\n', exitCode: 3 }], true);
  await addFile(page, 'hello.py');
  await runBtn(page).click();
  await expect(page.getByTestId('run-stdout')).toContainText('hi there');
  await expect(page.getByTestId('run-stderr')).toContainText('warn: oops');
  await expect(page.getByTestId('run-exit')).toContainText('Exit code 3');
});

test('Run shows for .sh and runs sh', async ({ page }) => {
  await open(page, [{ match: '^sh job\\.sh$', stdout: 'done\n' }], true);
  await addFile(page, 'job.sh');
  await runBtn(page).click();
  await expect(page.getByTestId('run-stdout')).toContainText('done');
  await expect(page.getByTestId('run-exit')).toContainText('Exit code 0');
});

test('Run is hidden for other extensions', async ({ page }) => {
  await open(page, [], true);
  await addFile(page, 'notes.txt');
  await expect(page.getByTestId('unkernel-toggle')).toBeVisible();
  await expect(runBtn(page)).toHaveCount(0);
});

test('Run is hidden when the switch is off', async ({ page }) => {
  await open(page, [], false);
  await addFile(page, 'hello.py');
  await expect(page.getByTestId('unkernel-toggle')).toBeVisible();
  await expect(runBtn(page)).toHaveCount(0);
});

test('Stop aborts a running script', async ({ page }) => {
  await open(page, [{ match: '^python3 slow\\.py$', stdout: 'never', delayMs: 60_000 }], true);
  await addFile(page, 'slow.py');
  await runBtn(page).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Stopped.');
  await expect(page.getByTestId('run-output')).toHaveCount(0);
  await expect(runBtn(page)).toBeVisible();
});

test('runaway output is cut off at 1 MB with a note', async ({ page }) => {
  await open(page, [{ match: '^python3 loop\\.py$', stdout: '1\n'.repeat(600_000) }], true);
  await addFile(page, 'loop.py');
  await runBtn(page).click();
  await expect(page.getByTestId('run-truncated')).toHaveText('The output passed 1 MB, so it was cut off here and the program was stopped.');
  expect((await page.getByTestId('run-stdout').textContent())?.length).toBe(1_000_000);
  await expect(page.getByTestId('run-exit')).toContainText('Stopped (killed)');
});
