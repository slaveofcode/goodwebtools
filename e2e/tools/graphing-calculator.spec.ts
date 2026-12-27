import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { waitForHydration } from '../hydration';

// Graphing calculator: curves, points, tracing, zoom and pan, unreadable input, exports.
async function open(page: Page, path = '/tools/graphing-calculator/') {
  await page.goto(path);
  await waitForHydration(page.getByTestId('functions').locator('input').first());
}

test('draws functions and lists roots, turning points and crossings', async ({ page }) => {
  await open(page);
  const points = page.getByTestId('points');
  await expect(points.locator('tr', { hasText: 'Crossing' })).toHaveCount(2);
  await expect(points.locator('tr', { hasText: 'Root' }).first()).toContainText('-2');
  await expect(points.locator('tr', { hasText: 'Minimum' })).toContainText('-4');
  await page.getByTestId('trace').fill('3');
  await expect(page.getByTestId('values')).toContainText('x^2 - 4= 5');
  await page.getByRole('textbox', { name: 'Function 1' }).fill('sqrt(x)');
  await page.getByTestId('trace').fill('-1');
  await expect(page.getByTestId('values')).toContainText('no value');
  await page.getByRole('textbox', { name: 'Function 1' }).fill('alert(1)');
  await expect(page.getByRole('alert')).toContainText('This cannot be read');
  await expect(page.locator('[data-curve]')).toHaveCount(1);
});

test('drags, zooms with the wheel and resets', async ({ page }) => {
  await open(page);
  const graph = page.getByTestId('graph'), curve = page.locator('[data-curve="0"]'), d = () => curve.getAttribute('d');
  await expect(graph).toBeVisible();
  await page.getByRole('button', { name: 'Reset view' }).click();
  const start = await d();
  await graph.scrollIntoViewIfNeeded();
  const box = (await graph.boundingBox())!;
  await page.mouse.move(box.x + 200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 170, { steps: 4 });
  await page.mouse.up();
  await expect.poll(d).not.toBe(start);
  const dragged = await d();
  await page.mouse.wheel(0, -300);
  await expect.poll(d).not.toBe(dragged);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await expect.poll(d).toBe(start);
});

test('exports PNG, SVG and CSV', async ({ page }) => {
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await open(page);
  const save = async (name: string) => { const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name, exact: true }).click()]); return { name: dl.suggestedFilename(), data: await readFile((await dl.path())!) }; };
  const png = await save('PNG');
  expect(png.name).toBe('graph.png');
  expect(png.data.subarray(1, 4).toString()).toBe('PNG');
  expect(png.data.length).toBeGreaterThan(5000);
  const svg = (await save('SVG')).data.toString();
  expect(svg).toContain('<svg');
  expect(svg).toContain('y = x^2 - 4');
  expect((await save('Table (CSV)')).data.toString()).toContain('\r\n0,-4,2\r\n');
});

test('the Indonesian page keeps the functions after a reload', async ({ page }) => {
  await open(page, '/id/tools/graphing-calculator/');
  await page.getByRole('textbox', { name: 'Fungsi 1' }).fill('0,5x^2');
  await page.getByRole('button', { name: 'Hapus fungsi 2' }).click();
  await page.getByTestId('trace').fill('1,5');
  await expect(page.getByTestId('values')).toContainText('= 1,125');
  await expect(page.getByTestId('points')).toContainText('Akar');
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Fungsi 1' })).toHaveValue('0,5x^2');
  await expect(page.getByRole('textbox', { name: 'Fungsi 2' })).toHaveCount(0);
});
