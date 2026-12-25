import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { GIFEncoder } from 'gifenc';
import { waitForHydration } from '../hydration';
import { composite, decodeGif } from '../../src/tools/image/gif.lib';

// GIF Editor: live result with before/after size; downloads are decoded and checked.
test.describe.configure({ timeout: 90_000 });

/** 10 frames of 80×60 at 0.1 s: a red square walking right over a see-through background, over a noisy strip. */
function fixture(): Buffer {
  const gif = GIFEncoder();
  const palette = [[0, 0, 0], [255, 0, 0], ...Array.from({ length: 62 }, (_, i) => [i * 4, 120 + i, 250 - i * 3])];
  let seed = 5;
  for (let f = 0; f < 10; f++) {
    const px = new Uint8Array(80 * 60);
    for (let y = 0; y < 60; y++) {
      for (let x = 0; x < 80; x++) {
        seed = (seed * 16807) % 2147483647;
        px[y * 80 + x] = y >= 40 ? 2 + (seed % 62) : y >= 10 && y < 20 && x >= f * 7 && x < f * 7 + 10 ? 1 : 0;
      }
    }
    gif.writeFrame(px, 80, 60, { palette, delay: 100, transparent: true, transparentIndex: 0, dispose: 2, repeat: 0 });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

async function open(page: Page, url = '/tools/gif-editor/', buffer = fixture()) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  await waitForHydration(page.locator('#file-input'));
  await page.locator('#file-input').setInputFiles({ name: 'walk.gif', mimeType: 'image/gif', buffer });
}
async function download(page: Page) {
  const btn = page.getByRole('button', { name: /walk-edited\.gif/ });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const gif = decodeGif(new Uint8Array(readFileSync(await dl.path())));
  return { gif, frames: [...composite(gif)] };
}
/** x of the left edge of the red square on row 15 (scaled), or -1. */
const redAt = (data: Uint8ClampedArray, width: number, row: number) => {
  for (let x = 0; x < width; x++) { const o = (row * width + x) * 4; if (data[o] > 200 && data[o + 1] < 60 && data[o + 3] === 255) return x; }
  return -1;
};

test('compressing shows a smaller size, keeps transparency and the animation', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('gif-before')).toContainText('80×60 px · 10 frames · 1 s', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Strong', exact: true }).click();
  await expect(page.getByTestId('gif-after')).toContainText(/\d+% smaller.*5 frames · 1 s/, { timeout: 30_000 });
  await expect.poll(() => page.getByTestId('gif-result').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(80);
  const { gif, frames } = await download(page);
  expect(gif.plays).toBe(0);
  expect(frames.map(f => redAt(f.data, 80, 15))).toEqual([0, 14, 28, 42, 56]);
  for (const f of frames) expect(f.data[(30 * 80 + 40) * 4 + 3]).toBe(0); // still see-through
});

test('trim, reverse, speed, repeat, resize and crop', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('gif-after')).toBeVisible({ timeout: 30_000 });
  await page.getByLabel('First frame').fill('2');
  await page.getByLabel('Last frame').fill('5');
  await page.getByLabel('Play backwards').check();
  await page.getByLabel('Speed').selectOption('2');
  await page.getByLabel('Repeat: Forever').uncheck();
  await page.getByLabel('Times to play').fill('3');
  await page.getByRole('button', { name: '50%' }).click();
  await expect(page.getByLabel('Height (px)')).toHaveValue('30');
  await expect(page.getByTestId('gif-after')).toContainText('40×30 px · 4 frames · 0.2 s', { timeout: 30_000 });
  const { gif, frames } = await download(page);
  expect(gif.plays).toBe(3);
  expect(gif.frames.map(f => f.delay)).toEqual([5, 5, 5, 5]);
  const xs = frames.map(f => redAt(f.data, 40, 7));
  expect(xs[0]).toBeGreaterThan(xs[3]); // walks left now

  await page.getByRole('button', { name: 'Undo all changes' }).click();
  await page.getByLabel('Crop the picture').check();
  await page.getByTestId('gif-stage').scrollIntoViewIfNeeded();
  const se = (await page.locator('[data-corner="se"]').boundingBox())!, stage = (await page.getByTestId('gif-stage').boundingBox())!;
  await page.mouse.move(se.x + 10, se.y + 10);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2, { steps: 4 });
  await page.mouse.up();
  const w = Number(await page.getByLabel('Crop width').inputValue());
  expect(w).toBeGreaterThan(28); expect(w).toBeLessThan(36); // from 10% to about half of 80
  await page.getByLabel('Crop width').fill('20');
  await page.getByLabel('Crop height').fill('30');
  await expect(page.getByTestId('gif-after')).toContainText('20×30 px · 10 frames', { timeout: 30_000 });
});

test('a file that is not a GIF gives a clear message', async ({ page }) => {
  await open(page, undefined, Buffer.from('hello'));
  await expect(page.getByRole('alert')).toContainText('not a GIF');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await open(page, '/id/tools/gif-editor/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Edit GIF');
    await page.getByRole('button', { name: 'Kuat', exact: true }).click();
    await expect(page.getByTestId('gif-after')).toContainText(/lebih kecil.*5 frame · 1 dtk/, { timeout: 30_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
