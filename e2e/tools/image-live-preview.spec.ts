import { test, expect, type Page } from '@playwright/test';
import zlib from 'node:zlib';

// Image tools whose result follows the options as they change (useLivePreview):
// dropping an image shows a result with no button to press, and changing an option
// replaces it with a new one.

function png(width: number, height: number, rgb: [number, number, number]): Buffer {
  const crc = (buf: Buffer) => {
    let c = ~0;
    for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
    return (~c) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + width * 3);
  for (let i = 1; i < row.length; i += 3) { row[i] = rgb[0]; row[i + 1] = rgb[1]; row[i + 2] = rgb[2]; }
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const RED = { name: 'red.png', mimeType: 'image/png', buffer: png(320, 200, [200, 40, 40]) };
const BLUE = { name: 'blue.png', mimeType: 'image/png', buffer: png(160, 200, [40, 40, 200]) };

async function open(page: Page, route: string) {
  await page.goto(route);
  await page.waitForFunction(() => {
    const el = document.querySelector('input[type=file]');
    return !!el && Object.keys(el).some(k => k.startsWith('__react'));
  }, undefined, { timeout: 60_000 });
}

const result = (page: Page) => page.getByAltText('Result preview');
const src = (page: Page) => result(page).getAttribute('src');

/** A result appears without a click; after `change`, a different one replaces it. */
async function followsOptions(page: Page, change: () => Promise<void>) {
  await expect(result(page)).toBeVisible({ timeout: 30_000 });
  const first = await src(page);
  await change();
  await expect.poll(() => src(page), { timeout: 30_000 }).not.toBe(first);
  await expect(result(page)).toBeVisible();
}

test('watermark: text and opacity apply as they change', async ({ page }) => {
  await open(page, '/tools/image-watermark');
  await page.locator('input[type=file]').setInputFiles(RED);
  await expect(page.getByRole('button', { name: 'Add watermark' })).toHaveCount(0);
  await followsOptions(page, () => page.getByRole('textbox', { name: 'Watermark text' }).fill('DRAFT'));
  await followsOptions(page, () => page.getByRole('slider').nth(1).fill('20'));
  await followsOptions(page, () => page.getByRole('button', { name: 'Tiled' }).click());
});

test('watermark: an empty text shows no result', async ({ page }) => {
  await open(page, '/tools/image-watermark');
  await page.locator('input[type=file]').setInputFiles(RED);
  await expect(result(page)).toBeVisible({ timeout: 30_000 });
  await page.getByRole('textbox', { name: 'Watermark text' }).fill('');
  await expect(result(page)).toHaveCount(0);
});

test('stamp: placement applies as it changes', async ({ page }) => {
  await open(page, '/tools/image-stamp');
  await page.locator('input[type=file]').setInputFiles(RED);
  await followsOptions(page, () => page.getByRole('textbox').first().fill('APPROVED'));
});

test('add QR: content applies as it changes', async ({ page }) => {
  await open(page, '/tools/image-qr');
  await page.locator('input[type=file]').setInputFiles(RED);
  await page.getByRole('textbox').first().fill('https://example.com/a');
  await followsOptions(page, () => page.getByRole('textbox').first().fill('https://example.com/b'));
});

test('resize: the output follows the width', async ({ page }) => {
  await open(page, '/tools/image-resize');
  await page.locator('input[type=file]').setInputFiles(RED);
  await expect(result(page)).toHaveJSProperty('naturalWidth', 320, { timeout: 30_000 });
  await page.getByRole('spinbutton').first().fill('100');
  await expect(result(page)).toHaveJSProperty('naturalWidth', 100, { timeout: 30_000 });
});

test('merge: two images merge on their own and follow the direction', async ({ page }) => {
  await open(page, '/tools/image-merge');
  await page.locator('input[type=file]').setInputFiles(RED);
  await expect(page.getByTestId('merge-need-more')).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(BLUE);
  await expect(page.getByTestId('merge-need-more')).toHaveCount(0);
  await followsOptions(page, () => page.getByRole('button', { name: /horizontal/i }).first().click());
});

test('collage: the collage follows the columns', async ({ page }) => {
  await open(page, '/tools/photo-collage');
  await page.locator('input[type=file]').setInputFiles([RED, BLUE]);
  await followsOptions(page, () => page.getByRole('combobox').selectOption('1'));
});
