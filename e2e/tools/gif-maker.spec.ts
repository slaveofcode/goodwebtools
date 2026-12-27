import { test, expect } from '@playwright/test';
import { composite, decodeGif } from '../../src/tools/image/gif.lib';
import { colorName, fitsPhone, makeImage, openTool, saved } from '../images';

const fill = (c: string) => `ctx.fillStyle='${c}';ctx.fillRect(0,0,w,h)`;
const read = (data: Buffer) => { const g = decodeGif(new Uint8Array(data)); return { g, frames: [...composite(g)].map(f => ({ delay: f.delay, at: (x: number, y: number) => colorName([...f.data.slice((y * g.width + x) * 4, (y * g.width + x) * 4 + 4)] as never) })) }; };

test('pictures become a GIF in the chosen order, with their own times', async ({ page }) => {
  await openTool(page, '/tools/gif-maker/');
  const pic = async (name: string, c: string, w = 200, h = 100) => ({ name, mimeType: 'image/png', buffer: await makeImage(page, w, h, fill(c)) });
  await page.locator('#file-input').setInputFiles([await pic('b.png', 'red')]);
  await expect(page.getByText('Add at least one more picture')).toBeVisible();
  await page.getByLabel('Add more').setInputFiles([await pic('a.png', 'blue', 100, 100), await pic('c.png', 'lime')]);
  await expect(page.getByTestId('gif-facts')).toHaveText(/^3 frames · 1\.5 s · 480×240 px · /, { timeout: 20_000 });
  let { g, frames } = read((await saved(page, 'Download GIF')).data);
  expect([g.width, g.height, g.plays]).toEqual([480, 240, 0]);
  expect(frames.map(f => f.at(240, 120))).toEqual(['red', 'blue', 'green']);
  expect(frames[1].at(20, 120)).toBe('white'); // square picture in a wide frame

  await page.getByRole('button', { name: 'Sort by file name' }).click();
  await page.getByRole('button', { name: 'Show a.png' }).click();
  await page.getByLabel('Its own time').check();
  await page.getByLabel('Seconds for this picture').fill('2');
  await page.getByRole('button', { name: 'Move later' }).click();
  await expect(page.getByTestId('gif-picture')).toHaveText('Picture 2 of 3: a.png');
  await page.getByRole('button', { name: 'Fill (cut edges)' }).click();
  await page.getByRole('button', { name: 'A few times' }).click();
  await page.getByLabel('Play there and back').check();
  await expect(page.getByTestId('gif-facts')).toHaveText(/^4 frames · 5 s/, { timeout: 20_000 });
  const out = await saved(page, 'Download GIF');
  expect(out.name).toBe('b.gif');
  ({ g, frames } = read(out.data));
  expect(g.plays).toBe(3); expect(frames.map(f => f.delay)).toEqual([50, 200, 50, 200]);
  expect(frames.map(f => f.at(20, 120))).toEqual(['red', 'blue', 'green', 'blue']);
});

test('odd times and removing pictures do not break it', async ({ page }) => {
  await openTool(page, '/tools/gif-maker/');
  await page.locator('#file-input').setInputFiles([{ name: '1.png', mimeType: 'image/png', buffer: await makeImage(page, 60, 60, fill('red')) }, { name: '2.png', mimeType: 'image/png', buffer: await makeImage(page, 60, 60, fill('blue')) }]);
  for (const [text, total] of [['abc', '1'], ['0', '1'], ['0.001', '0.04'], ['999999', '120']]) {
    await page.getByLabel('Seconds per picture').fill(text);
    await expect(page.getByTestId('gif-facts')).toHaveText(new RegExp(`^2 frames · ${total} s`), { timeout: 20_000 });
  }
  await page.getByRole('button', { name: 'Remove 1.png' }).click();
  await expect(page.getByText('Add at least one more picture')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa, takes a comma, and fits', async ({ page }) => {
    await openTool(page, '/id/tools/gif-maker/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Buat GIF dari Foto');
    await page.locator('#file-input').setInputFiles([{ name: '1.png', mimeType: 'image/png', buffer: await makeImage(page, 400, 300, fill('red')) }, { name: '2.png', mimeType: 'image/png', buffer: await makeImage(page, 400, 300, fill('blue')) }]);
    await page.getByLabel('Detik per gambar').fill('0,25');
    await expect(page.getByTestId('gif-facts')).toHaveText(/^2 frame · 0,5 dtk · 480×360 px/, { timeout: 20_000 });
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/gif.png`, fullPage: true });
  });
});
