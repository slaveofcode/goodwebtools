import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

// Layer 2: fill-in links + the status signal. Layer 3: WebMCP tools, with a
// fake document.modelContext that records registrations (no browser ships it
// by default yet).

type Wm = { names: () => string[]; call: (name: string, input: Record<string, unknown>) => Promise<unknown> };

async function fakeModelContext(page: Page) {
  await page.addInitScript(() => {
    const tools = new Map<string, { execute: (i: unknown) => Promise<unknown> }>();
    (document as unknown as { modelContext: unknown }).modelContext = {
      registerTool(t: { name: string; execute: (i: unknown) => Promise<unknown> }, opts?: { signal?: AbortSignal }) {
        tools.set(t.name, t);
        opts?.signal?.addEventListener('abort', () => { if (tools.get(t.name) === t) tools.delete(t.name); });
      },
    };
    (window as unknown as { __wm: Wm }).__wm = {
      names: () => [...tools.keys()].sort(),
      call: async (name, input) => {
        const t = tools.get(name);
        if (!t) throw new Error(`no tool ${name}`);
        return t.execute(input);
      },
    };
  });
}

// The first visit to a page on a fresh dev server compiles it (and may reload
// once), which on CI can take well over the default waits.
test.describe.configure({ timeout: 120_000 });
const COLD = { timeout: 60_000 };

const names = (page: Page) => page.evaluate(() => (window as unknown as { __wm: Wm }).__wm.names());
const call = (page: Page, name: string, input: Record<string, unknown> = {}) =>
  page.evaluate(([n, i]) => (window as unknown as { __wm: Wm }).__wm.call(n as string, i as Record<string, unknown>), [name, input] as const);

test('?text= fills a tool’s text box', async ({ page }) => {
  await page.goto('/tools/case-converter/?text=' + encodeURIComponent('hello agent world'));
  await expect(page.locator('textarea').first()).toHaveValue('hello agent world', COLD);
});

test('site tools: search, instructions, status', async ({ page }) => {
  await fakeModelContext(page);
  await page.goto('/');
  await expect.poll(() => names(page), COLD).toEqual(expect.arrayContaining(['get_status', 'get_tool_instructions', 'open_tool', 'search_tools']));
  const hits = await call(page, 'search_tools', { query: 'merge pdf files', limit: 3 }) as { id: string; url: string }[];
  expect(hits[0].id).toBe('pdf-merge');
  expect(hits[0].url).toContain('/tools/pdf-merge/');
  const md = await call(page, 'get_tool_instructions', { tool_id: 'json-format' }) as string;
  expect(md).toContain('## How to use');
  expect(await call(page, 'get_status')).toMatchObject({ state: 'idle' });
});

test('open_tool navigates with the text filled in', async ({ page }) => {
  await fakeModelContext(page);
  await page.goto('/');
  await expect.poll(() => names(page), COLD).toContain('open_tool');
  await call(page, 'open_tool', { tool_id: 'base64', text: 'abc' });
  await page.waitForURL(/\/tools\/base64\/\?text=abc/, COLD);
  await expect(page.locator('textarea').first()).toHaveValue('abc', COLD);
});

test('page tool runs on text and returns the result', async ({ page }) => {
  await fakeModelContext(page);
  await page.goto('/tools/json-format/');
  await expect.poll(() => names(page), COLD).toContain('run_json_format');
  const out = await call(page, 'run_json_format', { text: '{"a":1}' }) as string;
  expect(out).toContain('"a": 1');
});

test('page tool runs on the files the user added and saves the result', async ({ page }) => {
  await fakeModelContext(page);
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/pdf-merge/');
  await expect.poll(() => names(page), COLD).toContain('run_pdf_merge');
  // Without files the agent is told to ask the user.
  await expect(call(page, 'run_pdf_merge')).rejects.toThrow(/Ask the user/);
  const input = page.locator('input[type=file]');
  // Added one at a time, as people often do; wait for each to be listed.
  // The tool's island may still be hydrating, so re-add until the page lists the
  // file. Clear first: re-setting the same file fires no change event.
  for (const name of ['a.pdf', 'b.pdf']) {
    await expect(async () => {
      await input.setInputFiles([]);
      await input.setInputFiles(path.join(__dirname, 'fixtures', name));
      await expect(page.getByText(name)).toBeVisible({ timeout: 1000 });
    }).toPass(COLD);
  }
  const [dl, out] = await Promise.all([page.waitForEvent('download'), call(page, 'run_pdf_merge')]);
  expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
  expect(out).toMatch(/Saved .*\.pdf/);
  await expect(page.locator('#gwt-agent-status')).toHaveAttribute('data-state', 'done');
  await expect(page.locator('#gwt-agent-status')).toContainText(/Done: Downloaded .*\.pdf/);
  await expect(page.locator('html')).toHaveAttribute('data-gwt-status', 'done');
});
