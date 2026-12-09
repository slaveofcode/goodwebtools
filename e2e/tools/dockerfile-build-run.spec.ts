import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from '../hydration';
import { execArgv, requestArgv, stopArgv } from '../../src/tools/dev/dockerrun.lib';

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

// --- Terminal and Server (pty sessions on the fake shell).
const openShells = (page: Page) => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_ENGINE__: { engine: { openShells: () => number } } }).__E2E_UNKERNEL_ENGINE__.engine.openShells());
const SERVE: Rule = { match: '^exec sh /usr/share/gwt/run\\.sh serve$', stdout: '127.0.0.1:41234: response:200\nlistening on :8080\n' };
const reqRule = (match: string, response: object, headers: string, body: string): Rule => ({
  match: `${RUN} request ${match}`,
  stdout: `GWT-RESPONSE ${JSON.stringify(response)}\n`,
  files: { 'out/headers': bytes(headers), 'out/body': bytes(body) },
});
const GET_OK = reqRule('GET http://localhost:8080/ out --timeout 30$', { status: 200, time: 0.012, size: 11, truncated: false, curl: 0 },
  'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nX-Served-By: busybox\r\n\r\n', '{"ok":true}');

async function server(page: Page) {
  await page.getByTestId('dfr-tab-server').click();
  await page.getByTestId('dfr-serve-start').click();
  await expect(page.getByTestId('dfr-serve-log')).toContainText('listening on :8080');
}

test('terminal opens a shell in the container and keeps it across tabs', async ({ page }) => {
  await built(page, []);
  await start(page);
  await page.getByTestId('dfr-tab-terminal').click();
  const term = page.getByTestId('dfr-term');
  await expect(term.locator('.xterm-rows')).toContainText('/ #');
  await term.locator('.xterm-helper-textarea').focus();
  await page.keyboard.type('echo hi-there');
  await page.keyboard.press('Enter');
  await expect(term.locator('.xterm-rows')).toContainText('hi-there');
  await page.getByTestId('dfr-tab-files').click();
  await page.getByTestId('dfr-tab-terminal').click();
  await expect(term.locator('.xterm-rows')).toContainText('echo hi-there');
  expect(await openShells(page)).toBe(1);
});

test('server: start shows its log, a GET shows status, headers and the JSON body', async ({ page }) => {
  await built(page, [SERVE, GET_OK]);
  await start(page);
  await server(page);
  await expect(page.getByTestId('dfr-req-port')).toHaveValue('8080');
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-res-status')).toContainText('200');
  await expect(page.getByTestId('dfr-res-status')).toContainText('OK');
  await expect(page.getByTestId('dfr-res-headers')).toContainText('X-Served-By');
  await expect(page.getByTestId('dfr-res-body')).toContainText('"ok": true');
});

test('a POST sends the JSON body and the header', async ({ page }) => {
  await built(page, [SERVE, reqRule('POST ', { status: 201, time: 0.02, size: 2, truncated: false, curl: 0 }, 'HTTP/1.1 201 Created\r\n\r\n', '{}')]);
  await start(page);
  await server(page);
  await page.getByTestId('dfr-req-method').selectOption('POST');
  await page.getByTestId('dfr-req-path').fill('/api');
  await page.getByTestId('dfr-req-header-add').click();
  await page.getByTestId('dfr-req-header-name').last().fill('X-A');
  await page.getByTestId('dfr-req-header-value').last().fill('1');
  await page.getByTestId('dfr-req-body').fill('{"a":1}');
  await page.getByTestId('dfr-req-json').check();
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-res-status')).toContainText('201');
  expect(await calls(page)).toContain(['sh', ...requestArgv({
    method: 'POST', port: 8080, path: '/api', outDir: 'out',
    headers: [['Content-Type', 'application/json'], ['X-A', '1']], dataFile: 'req.body', timeoutS: 30,
  })].join(' '));
});

test('a refused connection shows a clear message', async ({ page }) => {
  await built(page, [reqRule('GET ', { status: 0, time: 0, size: 0, truncated: false, curl: 7 }, '', '')]);
  await start(page);
  await page.getByTestId('dfr-tab-server').click();
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-error')).toContainText('Nothing is listening on port 8080');
});

test('an invalid port is refused before sending', async ({ page }) => {
  await built(page, [GET_OK]);
  await start(page);
  await page.getByTestId('dfr-tab-server').click();
  await page.getByTestId('dfr-req-port').fill('0');
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-error')).toContainText('1 to 65535');
  expect((await calls(page)).some(l => l.includes(' request '))).toBe(false);
});

test('history resend refills and sends again', async ({ page }) => {
  await built(page, [GET_OK, reqRule('GET http://localhost:8080/other ', { status: 404, time: 0.01, size: 0, truncated: false, curl: 0 }, 'HTTP/1.1 404 Not Found\r\n\r\n', '')]);
  await start(page);
  await page.getByTestId('dfr-tab-server').click();
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-res-status')).toContainText('200');
  await page.getByTestId('dfr-req-path').fill('/other');
  await page.getByTestId('dfr-req-send').click();
  await expect(page.getByTestId('dfr-res-status')).toContainText('404');
  await expect(page.getByTestId('dfr-history-row')).toHaveCount(2);
  // Newest first: the second row is the first GET /.
  await page.getByTestId('dfr-history-row').nth(1).getByTestId('dfr-resend').click();
  await expect(page.getByTestId('dfr-req-path')).toHaveValue('/');
  await expect(page.getByTestId('dfr-res-status')).toContainText('200');
  await expect(page.getByTestId('dfr-history-row')).toHaveCount(3);
});

test('stop closes the terminal and the server sessions', async ({ page }) => {
  await built(page, [SERVE]);
  await start(page);
  await page.getByTestId('dfr-tab-terminal').click();
  await expect(page.getByTestId('dfr-term').locator('.xterm-rows')).toContainText('/ #');
  await server(page);
  expect(await openShells(page)).toBe(2);
  await page.getByTestId('dfr-stop').click();
  await expect(page.getByTestId('dfr-tab-run')).toHaveCount(0);
  await expect.poll(() => openShells(page)).toBe(0);
});

// --- Final review fixes.
test('files: a failed first listing is not retried on its own', async ({ page }) => {
  await built(page, [{ match: `${RUN} ls /$`, stderr: 'GWT-ERROR 5 no container\n', exitCode: 5 }]);
  await start(page);
  await page.getByTestId('dfr-tab-files').click();
  await expect(page.getByTestId('dfr-error')).toBeVisible();
  await page.waitForTimeout(1500);
  expect((await calls(page)).filter(l => l === ['sh', '/usr/share/gwt/run.sh', 'ls', '/'].join(' '))).toHaveLength(1);
});

test('terminal on an image with no shell says so and offers no restart', async ({ page }) => {
  await built(page, [{ match: '^exec sh /usr/share/gwt/run\\.sh shell$', stderr: 'GWT-ERROR 2 no shell in the image\n', exitCode: 2 }]);
  await start(page);
  await page.getByTestId('dfr-tab-terminal').click();
  await expect(page.getByTestId('dfr-error')).toContainText('no shell');
  await expect(page.getByTestId('dfr-term-restart')).toHaveCount(0);
});

test('a run that prints too much is stopped with a note', async ({ page }) => {
  await built(page, [{ match: `${RUN} exec -- yes$`, stdout: 'y\n'.repeat(2.5 * 1024 * 1024) }]);
  await start(page);
  await page.getByTestId('dfr-cmd').fill('yes');
  await page.getByTestId('dfr-run-cmd').click();
  await expect(page.getByTestId('dfr-run-cut')).toBeVisible();
});

test('rebuild with the terminal and the server open closes both', async ({ page }) => {
  await built(page, [SERVE]);
  await start(page);
  await page.getByTestId('dfr-tab-terminal').click();
  await expect(page.getByTestId('dfr-term').locator('.xterm-rows')).toContainText('/ #');
  await server(page);
  expect(await openShells(page)).toBe(2);
  await page.getByTestId('dfb-run').click();
  await expect.poll(async () => (await calls(page)).filter(l => l.startsWith('sh /usr/share/gwt/build.sh')).length).toBe(2);
  await expect.poll(() => openShells(page)).toBe(0);
});

test('server on an image with no default command says so', async ({ page }) => {
  await built(page, [{ match: '^exec sh /usr/share/gwt/run\\.sh serve$', stderr: 'GWT-ERROR 2 the image has no default command\n', exitCode: 2 }]);
  await start(page);
  await page.getByTestId('dfr-tab-server').click();
  await page.getByTestId('dfr-serve-start').click();
  await expect(page.getByTestId('dfr-error')).toContainText('no default command');
});
