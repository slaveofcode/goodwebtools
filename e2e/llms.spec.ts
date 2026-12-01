import { test, expect } from '@playwright/test';

// Agent-friendly files: /llms.txt, /llms-full.txt, /tools/<id>.md, and the
// Markdown alternate link on tool pages.
test('llms.txt maps the site and links each tool’s Markdown page', async ({ request }) => {
  const res = await request.get('/llms.txt');
  expect(res.status()).toBe(200);
  const txt = await res.text();
  expect(txt.startsWith('# GoodWebTools\n\n> ')).toBe(true);
  expect(txt).toContain('- [JSON Formatter](https://goodwebtools.com/tools/json-format.md):');
  expect(txt).toContain('## Guides');
});

test('a tool’s Markdown page and the full file', async ({ request }) => {
  const md = await (await request.get('/tools/jadwal-sholat.md')).text();
  expect(md).toContain('URL: https://goodwebtools.com/tools/jadwal-sholat/');
  expect(md).toContain('## How to use');
  const full = await (await request.get('/llms-full.txt')).text();
  expect(full).toContain('# Excel to PDF Converter');
});

test('tool pages point agents at their Markdown version', async ({ page }) => {
  await page.goto('/tools/json-format/');
  await expect(page.locator('link[rel="alternate"][type="text/markdown"]')).toHaveAttribute('href', '/tools/json-format.md');
  await expect(page.locator('link[rel="alternate"][type="text/plain"]')).toHaveAttribute('href', '/llms.txt');
});
