import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';
import { execArgv, stopArgv } from '../../src/tools/dev/dockerrun.lib';

// Running the built image (RunPanel) with the DEV-only scripted engine. The real
// driver on the real kernel is covered by scripts/unkernel/check-docker-run.mjs.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number; delayMs?: number; lines?: string[]; files?: Record<string, number[]> };

const bytes = (s: string) => [...Buffer.from(s)];
const RUN = '^sh /usr/share/gwt/run\\.sh';
const BUILD: Rule = {
  match: '^sh /usr/share/gwt/build\\.sh',
  lines: ['STEP 1/1: FROM busybox\n', 'GWT-RESULT {"size":4349440,"digest":"sha256:abc","arch":"amd64","os":"linux","tag":"gwt-build:latest"}\n'],
  files: { 'out/image.tar': bytes('FAKE-DOCKER-TAR'), 'out/image.oci.tar': bytes('FAKE-OCI-TAR') },
};
const INSPECT = {
  Manifest: '{"layers":[{"size":4341760}]}',
  OCIv1: {
    architecture: 'amd64', os: 'linux',
    config: { ExposedPorts: { '8080/tcp': {} }, Env: ['PATH=/bin', 'A=1'], Cmd: ['httpd', '-f', '-p', '8080'], WorkingDir: '/www', Labels: { 'org.example.k': 'v' } },
    rootfs: { diff_ids: ['sha256:1'] },
  },
};
const LIFECYCLE: Rule[] = [
  { match: `${RUN} load image\\.tar gwt-build:latest$`, stdout: 'GWT-RUN {"container":"gwt-run","arch":"amd64","os":"linux"}\n' },
  { match: `${RUN} inspect$`, stdout: `GWT-INSPECT ${JSON.stringify(INSPECT)}\n` },
  { match: `${RUN} stop$`, stdout: 'GWT-STOPPED\n' },
];
const ls = (path: string, entries: object[]): Rule => ({
  match: `${RUN} ls ${path.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}$`,
  stdout: entries.map(e => `GWT-LS ${JSON.stringify(e)}`).join('\n') + '\n',
});
const ROOT = ls('/', [
  { name: 'www', type: 'dir', size: 4096, mode: '0755', target: null },
  { name: 'bin', type: 'dir', size: 4096, mode: '0755', target: null },
  { name: 'note.txt', type: 'file', size: 6, mode: '0644', target: null },
]);

const calls = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);

async function built(page: Page, rules: Rule[]) {
  await page.addInitScript((r) => {
    const rules = (r as Rule[]).map(x => ({ ...x, files: x.files && Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, new Uint8Array(v)])) }));
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = rules;
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  }, [BUILD, ...LIFECYCLE, ...rules]);
  await page.goto('/tools/dockerfile-build/');
  await waitForHydration(page.getByTestId('dfb-run'));
  await page.getByTestId('dfb-ack').check();
  await page.getByTestId('dfb-run').click();
  await expect(page.getByTestId('dfb-result')).toBeVisible();
  await expect(page.getByTestId('dfr-panel')).toBeVisible();
}

async function start(page: Page) {
  await page.getByTestId('dfr-start').click();
  await expect(page.getByTestId('dfr-tab-run')).toBeVisible();
}

test('start shows the tabs and the image config', async ({ page }) => {
  await built(page, []);
  await expect(page.getByTestId('dfr-tab-run')).toHaveCount(0);
  await start(page);
  for (const tab of ['run', 'terminal', 'server', 'files', 'inspect']) await expect(page.getByTestId(`dfr-tab-${tab}`)).toBeVisible();
  await page.getByTestId('dfr-tab-inspect').click();
  await expect(page.getByTestId('dfr-inspect')).toContainText('8080');
  await expect(page.getByTestId('dfr-inspect')).toContainText('httpd -f -p 8080');
  await expect(page.getByTestId('dfr-inspect')).toContainText('/www');
  // amd64 runs emulated on the arm64 guest.
  await expect(page.getByTestId('dfr-panel')).toContainText('emulated');
});

test('runs the default command and a custom command with its exit code', async ({ page }) => {
  await built(page, [
    { match: `${RUN} exec --$`, stdout: 'hello from the default command\n' },
    { match: `${RUN} exec -- sh -c exit 3$`, stdout: 'bye\n', exitCode: 3 },
  ]);
  await start(page);
  await page.getByTestId('dfr-run-default').click();
  await expect(page.getByTestId('dfr-run-log')).toContainText('hello from the default command');
  await expect(page.getByTestId('dfr-exit')).toContainText('0');
  await page.getByTestId('dfr-test').check();
  await page.getByTestId('dfr-cmd').fill("sh -c 'exit 3'");
  await page.getByTestId('dfr-run-cmd').click();
  await expect(page.getByTestId('dfr-exit')).toContainText('3');
  await expect(page.getByTestId('dfr-verdict')).toHaveText(/fail/i);
  expect(await calls(page)).toContain(['sh', ...execArgv({ cmd: ['sh', '-c', 'exit 3'] })].join(' '));
});

test('an unbalanced quote is caught before running', async ({ page }) => {
  await built(page, []);
  await start(page);
  await page.getByTestId('dfr-cmd').fill('echo "oops');
  await page.getByTestId('dfr-run-cmd').click();
  await expect(page.getByTestId('dfr-error')).toContainText('quote');
});

test('cancel a long run frees the queue', async ({ page }) => {
  await built(page, [{ match: `${RUN} exec -- sleep 1000$`, delayMs: 60_000 }, ROOT]);
  await start(page);
  await page.getByTestId('dfr-cmd').fill('sleep 1000');
  await page.getByTestId('dfr-run-cmd').click();
  await expect(page.getByTestId('dfr-cancel')).toBeVisible();
  await expect(page.getByTestId('dfr-run-default')).toBeDisabled();
  await page.getByTestId('dfr-cancel').click();
  await page.getByTestId('dfr-tab-files').click();
  await expect(page.getByTestId('dfr-file-download').first()).toBeEnabled({ timeout: 2_000 });
});

test('files: browse into a dir and download a file', async ({ page }) => {
  await built(page, [
    ROOT,
    ls('/www', [{ name: 'index.html', type: 'file', size: 18, mode: '0644', target: null }, { name: 'env', type: 'link', size: 15, mode: '0777', target: '/proc/1/environ' }]),
    { match: `${RUN} get /www/index\\.html out/file$`, files: { 'out/file': bytes('hi-from-the-image\n') } },
  ]);
  await start(page);
  await page.getByTestId('dfr-tab-files').click();
  const rows = page.getByTestId('dfr-file-row');
  // Directories first.
  await expect(rows.nth(0)).toContainText('bin');
  await expect(rows.nth(1)).toContainText('www');
  await rows.nth(1).getByRole('button', { name: 'www' }).click();
  await expect(page.getByTestId('dfr-files')).toContainText('index.html');
  await expect(page.getByTestId('dfr-files')).toContainText('/proc/1/environ');
  await page.getByTestId('dfr-file-preview').first().click();
  await expect(page.getByTestId('dfr-preview')).toContainText('hi-from-the-image');
  const dl = page.waitForEvent('download');
  await page.getByTestId('dfr-file-download').first().click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('index.html');
  expect(readFileSync(await file.path()).toString()).toBe('hi-from-the-image\n');
});

test('rebuild stops the container', async ({ page }) => {
  await built(page, []);
  await start(page);
  await page.getByTestId('dfb-run').click();
  // The status still says "Build finished." from the first build until the second ends.
  await expect.poll(async () => (await calls(page)).filter(l => l.startsWith('sh /usr/share/gwt/build.sh')).length).toBe(2);
  await expect(page.getByTestId('dfb-result')).toBeVisible();
  const c = await calls(page);
  const stop = c.lastIndexOf(['sh', ...stopArgv()].join(' '));
  const build = c.findLastIndex(l => l.startsWith('sh /usr/share/gwt/build.sh'));
  expect(stop).toBeGreaterThan(-1);
  expect(stop).toBeLessThan(build);
  await expect(page.getByTestId('dfr-tab-run')).toHaveCount(0);
  await expect(page.getByTestId('dfr-start')).toBeVisible();
});

test('an image with no default command shows a clear message', async ({ page }) => {
  await built(page, [{ match: `${RUN} exec --$`, stderr: 'GWT-ERROR 2 the image has no default command\n', exitCode: 2 }]);
  await start(page);
  await page.getByTestId('dfr-run-default').click();
  await expect(page.getByTestId('dfr-error')).toContainText('no default command');
});

test('stop hides the tabs', async ({ page }) => {
  await built(page, []);
  await start(page);
  await page.getByTestId('dfr-stop').click();
  await expect(page.getByTestId('dfr-tab-run')).toHaveCount(0);
  expect(await calls(page)).toContain(['sh', ...stopArgv()].join(' '));
});
