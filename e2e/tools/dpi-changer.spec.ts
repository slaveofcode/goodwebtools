import { test, expect } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readDpi } from '../../src/tools/image/dpi.lib';
import { fitsPhone, makeImage, openTool, pixels, saved } from '../images';

const ART = "const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#f80');g.addColorStop(1,'#08f');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)";

test('a JPG gets 300 DPI without being compressed again', async ({ page }) => {
  await openTool(page, '/tools/dpi-changer/');
  const buffer = await makeImage(page, 1200, 800, ART, 'image/jpeg');
  await page.locator('#file-input').setInputFiles({ name: 'photo.jpeg', mimeType: 'image/jpeg', buffer });
  await expect(page.getByText('300 DPI → Prints at 10.2 × 6.8 cm')).toBeVisible();
  const out = await saved(page, 'Download');
  expect(out.name).toBe('photo-300dpi.jpg'); expect(readDpi(new Uint8Array(out.data))).toMatchObject({ x: 300, y: 300, width: 1200 });
  // Same picture bytes from the first table on.
  const tail = (b: Buffer) => b.subarray(b.indexOf(Buffer.from([0xff, 0xdb]))); expect(tail(out.data).equals(tail(buffer))).toBe(true);
  expect((await pixels(page, out.data, 'image/jpeg')).width).toBe(1200);
  await expect(page.getByRole('row', { name: /^A4 / })).toContainText('97'); // 800 / 8.27 in = 96.8, 1200 / 11.69 = 102.6
});

test('many files, an own number, and a wrong type', async ({ page }) => {
  await openTool(page, '/tools/dpi-changer/');
  await page.locator('#file-input').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: await makeImage(page, 100, 50, ART) }, { name: 'a.png', mimeType: 'image/png', buffer: await makeImage(page, 60, 50, ART) },
    { name: 'c.png', mimeType: 'image/png', buffer: await makeImage(page, 60, 50, ART, 'image/webp') }]);
  await expect(page.getByRole('alert')).toContainText('c.png is not a JPG or PNG');
  await page.getByLabel('Own number').fill('0');
  await expect(page.getByText('Type a DPI from 1 to 9999.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Download all/ })).toBeDisabled();
  await page.getByLabel('Own number').fill('240');
  const files = unzipSync(new Uint8Array((await saved(page, /Download all 2/)).data));
  expect(Object.keys(files)).toHaveLength(2);
  for (const f of Object.values(files)) { expect(readDpi(f)).toMatchObject({ x: 240, y: 240 }); await pixels(page, Buffer.from(f)); }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa, takes a comma, and fits', async ({ page }) => {
    await openTool(page, '/id/tools/dpi-changer/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ubah DPI Foto');
    await page.getByLabel('Lebar di kertas').fill('2,5'); await page.getByLabel('Tinggi di kertas').fill('29,7');
    await expect(page.getByTestId('dpi-need')).toContainText('295 × 3.508');
    await page.locator('#file-input').setInputFiles({ name: 'foto-keluarga-liburan-2026.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 1600, 1200, ART, 'image/jpeg') });
    await expect(page.getByText('300 DPI → Tercetak 13,5 × 10,2 cm')).toBeVisible();
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/dpi.png`, fullPage: true });
  });
});
