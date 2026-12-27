import { test, expect } from '@playwright/test';
import { gzipSync, unzipSync } from 'fflate';
import { colorName, fitsPhone, openTool, pixels, saved } from '../images';

// No viewBox on purpose: the drawing has to grow with the picture.
const PLAIN = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="20" height="20" fill="#f00"/><circle cx="30" cy="10" r="8" fill="#00f"/></svg>';
const file = (name: string, text: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(text) });

test('draws at any size, see-through or on a colour', async ({ page }) => {
  await openTool(page, '/tools/svg-to-png/');
  await page.locator('#file-input').setInputFiles(file('icon.svg', PLAIN));
  await page.getByRole('button', { name: '16×', exact: true }).click();
  await expect(page.getByTestId('svgpng-size')).toHaveText('Picture: 640×320 px');
  let out = await saved(page, 'Download');
  expect(out.name).toBe('icon.png');
  let p = await pixels(page, out.data);
  expect([p.width, p.height]).toEqual([640, 320]);
  expect([p.at(310, 310), p.at(480, 160), p.at(635, 5)].map(colorName)).toEqual(['red', 'blue', 'clear']);

  await page.getByRole('button', { name: 'Width' }).click();
  await page.getByLabel('Pixels').fill('300');
  await page.getByRole('button', { name: 'JPG' }).click();
  await page.getByRole('button', { name: 'Colour', exact: true }).click();
  await page.getByLabel('Background colour').fill('#ffff00');
  out = await saved(page, 'Download'); p = await pixels(page, out.data, 'image/jpeg');
  expect(out.name).toBe('icon.jpg'); expect([p.width, p.height]).toEqual([300, 150]); expect(colorName(p.at(295, 5))).toBe('yellow');
  await page.getByLabel('Pixels').fill('999999');
  await expect(page.getByText('limited to 8192 px')).toBeVisible();
});

test('many files, a compressed one and a bad one', async ({ page }) => {
  await openTool(page, '/tools/svg-to-png/');
  await page.locator('#file-input').setInputFiles([
    file('a.svg', '<svg viewBox="0 0 10 10"><rect width="10" height="10" fill="lime"/></svg>'), // no xmlns, no size
    { name: 'b.svgz', mimeType: 'image/svg+xml', buffer: Buffer.from(gzipSync(Buffer.from(PLAIN))) }, file('c.svg', '<svg'), file('d.svg', 'hello')]);
  await expect(page.getByRole('alert')).toHaveCount(2);
  const files = unzipSync(new Uint8Array((await saved(page, /Download all 2/)).data));
  expect(Object.keys(files)).toEqual(['a.png', 'b.png']);
  expect(colorName((await pixels(page, Buffer.from(files['a.png']))).at(5, 5))).toBe('green');
});

test('pasted code works, other text gets a message', async ({ page }) => {
  await openTool(page, '/tools/svg-to-png/');
  await page.getByLabel('Or paste SVG code').fill('hello');
  await page.getByRole('button', { name: 'Use this code' }).click();
  await expect(page.getByRole('alert')).toContainText('doesn’t look like SVG');
  await page.getByLabel('Or paste SVG code').fill(PLAIN);
  await page.getByRole('button', { name: 'Use this code' }).click();
  await expect(page.getByTestId('svgpng-size')).toHaveText('Picture: 40×20 px');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/svg-to-png/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('SVG ke PNG');
    await page.locator('#file-input').setInputFiles(file('ikon.svg', PLAIN));
    await page.getByLabel('Kali ukuran asli').fill('2,5');
    await expect(page.getByTestId('svgpng-size')).toHaveText('Gambar: 100×50 px');
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/svgpng.png`, fullPage: true });
  });
});
