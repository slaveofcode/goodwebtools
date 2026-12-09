import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';

// Dockerfile Build UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__).
// A real buildah build on the real kernel is covered by the task report.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; delayMs?: number; lines?: string[]; files?: Record<string, number[]> };

async function open(page: Page, rules: Rule[]) {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, rules);
  await page.goto('/tools/dockerfile-build/');
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  await waitForHydration(page.getByTestId('dfb-run'));
}

const bytes = (s: string) => [...Buffer.from(s)];
const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);
const DOCKER_TAR = 'FAKE-DOCKER-TAR';
const OCI_TAR = 'FAKE-OCI-TAR';
const RESULT = 'GWT-RESULT {"size":7340032,"digest":"sha256:abc123","arch":"amd64","os":"linux","tag":"gwt-build:latest"}';
const okRule = (over: Partial<Rule> = {}): Rule => ({
  match: '^sh /usr/share/gwt/build\\.sh',
  // Chunks are a raw stream, so each line carries its own newline.
  lines: ['STEP 1/3: FROM alpine:3.20', 'Getting image source signatures', 'STEP 3/3: CMD ["curl", "--version"]', RESULT].map(l => `${l}\n`),
  files: { 'out/image.tar': bytes(DOCKER_TAR), 'out/image.oci.tar': bytes(OCI_TAR) },
  ...over,
});

test('Build is disabled until the acknowledgement is ticked, and the tick survives a reload', async ({ page }) => {
  await open(page, [okRule()]);
  await expect(page.getByTestId('dfb-run')).toBeDisabled();
  await page.getByTestId('dfb-hosts-toggle').click();
  await expect(page.getByTestId('dfb-hosts')).toContainText('dl-cdn.alpinelinux.org');
  await page.getByTestId('dfb-ack').check();
  await expect(page.getByTestId('dfb-run')).toBeEnabled();
  await page.reload();
  await waitForHydration(page.getByTestId('dfb-run'));
  await expect(page.getByTestId('dfb-ack')).toBeChecked();
  await expect(page.getByTestId('dfb-run')).toBeEnabled();
});

test('streams the log, shows the result and downloads both tars under the tag name', async ({ page }) => {
  await open(page, [okRule({ delayMs: 400 })]);
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-tag').fill('myapp:1.0');
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-log')).toContainText('STEP 1/3: FROM alpine:3.20');
  await expect(page.getByTestId('dfb-result')).toBeVisible();
  await expect(page.getByTestId('dfb-arch')).toHaveText('amd64');
  await expect(page.getByTestId('dfb-digest')).toHaveText('sha256:abc123');
  await expect(page.getByTestId('dfb-load')).toHaveText('docker load -i myapp-1.0.tar');
  let dl = page.waitForEvent('download');
  await page.getByTestId('dfb-dl-docker').click();
  let file = await dl;
  expect(file.suggestedFilename()).toBe('myapp-1.0.tar');
  expect(readFileSync(await file.path()).toString()).toBe(DOCKER_TAR);
  dl = page.waitForEvent('download');
  await page.getByTestId('dfb-dl-oci').click();
  file = await dl;
  expect(file.suggestedFilename()).toBe('myapp-1.0.oci.tar');
  expect(readFileSync(await file.path()).toString()).toBe(OCI_TAR);
});

test('names a host that is not on the relay list', async ({ page }) => {
  await open(page, [okRule({
    lines: ['STEP 2/3: RUN curl https://example.com', 'curl: (56) Recv failure: Connection reset by peer', 'Error: building at STEP "RUN curl https://example.com": exit status 56'].map(l => `${l}\n`),
    exitCode: 1, files: undefined,
  })]);
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-error')).toContainText('example.com');
  await expect(page.getByTestId('dfb-error')).toContainText('not on the build relay');
  await expect(page.getByTestId('dfb-result')).toHaveCount(0);
});

test('cancel returns to idle and a second build works without reloading', async ({ page }) => {
  await open(page, [okRule({ delayMs: 8_000 })]);
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-cancel')).toBeVisible();
  await expect(page.getByTestId('dfb-log')).toContainText('STEP 1/3');
  await page.getByTestId('dfb-cancel').click();
  await expect(page.getByTestId('dfb-status')).toHaveText('Build cancelled.');
  await expect(page.getByTestId('dfb-cancel')).toHaveCount(0);
  await expect(page.getByTestId('dfb-run')).toBeEnabled();
  // Same rule list, now fast: reopen is not needed, so swap the delay in place.
  await page.evaluate(() => {
    const rules = (window as unknown as { __E2E_UNKERNEL__: { delayMs?: number }[] }).__E2E_UNKERNEL__;
    for (const r of rules) r.delayMs = 0;
  });
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-result')).toBeVisible();
  await expect(page.getByTestId('dfb-status')).toHaveText('Build finished.');
});

test('passes the chosen platform and tag to the driver', async ({ page }) => {
  await open(page, [okRule()]);
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-platform').selectOption('linux/arm64');
  await page.getByTestId('dfb-args').fill('VERSION=1.0');
  await page.getByTestId('dfb-target').fill('final');
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-result')).toBeVisible();
  expect(await calls(page)).toEqual([
    'sh /usr/share/gwt/build.sh linux/arm64 gwt-build:latest Dockerfile ctx out --target final --build-arg VERSION=1.0',
  ]);
});

test('rejects an invalid tag before starting Linux', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-tag').fill('Bad Tag');
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-error')).toContainText('image tag is not valid');
  expect(await calls(page) ?? []).toEqual([]);
});

test('refuses a single archive over 200 MB without reading it', async ({ page }) => {
  await open(page, []);
  await page.getByTestId('dfb-ack').check();
  await page.evaluate(() => {
    const f = new File(['x'], 'big.tar.gz');
    Object.defineProperty(f, 'size', { value: 300 * 1024 * 1024 });
    const dt = new DataTransfer();
    dt.items.add(f);
    const input = document.getElementById('file-input') as HTMLInputElement;
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.getByTestId('dfb-context')).toContainText('big.tar.gz');
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-error')).toContainText('larger than 200 MB');
  expect(await calls(page) ?? []).toEqual([]);
});
