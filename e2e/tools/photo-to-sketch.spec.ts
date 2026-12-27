import { test, expect, type Page } from '@playwright/test';
import { fitsPhone, makeImage, openTool, pixels, saved } from '../images';

const PHOTO = "const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#8ecae6');g.addColorStop(1,'#457b9d');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.fillStyle='#c0392b';ctx.beginPath();ctx.arc(w/2,h/2,h*0.3,0,7);ctx.fill();";
const ready = (page: Page) => expect(page.getByTestId('sketch-view')).toHaveAttribute('data-ready', 'true', { timeout: 20_000 });

test('a photo becomes a grey pencil drawing at full size', async ({ page }) => {
  await openTool(page, '/tools/photo-to-sketch/');
  await page.locator('#file-input').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 1600, 1200, PHOTO, 'image/jpeg') });
  await ready(page);
  await page.getByRole('button', { name: 'PNG' }).click();
  await page.getByRole('slider', { name: 'Shading' }).fill('0');
  await ready(page);
  const out = await saved(page, 'Download');
  expect(out.name).toBe('me-pencil.png');
  const p = await pixels(page, out.data);
  expect([p.width, p.height]).toEqual([1600, 1200]);
  const middle = p.at(800, 600); expect(middle[0]).toBeGreaterThan(235); expect(middle[0]).toBe(middle[2]); // even area: paper
  let dark = 255; for (let x = 420; x < 460; x++) dark = Math.min(dark, p.at(x, 600)[0]); // edge of the circle: a line
  expect(dark).toBeLessThan(200);
});

test('every style draws, and cartoon keeps colour', async ({ page }) => {
  await openTool(page, '/tools/photo-to-sketch/');
  await page.locator('#file-input').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 600, 400, PHOTO, 'image/jpeg') });
  const seen = new Set<string>();
  for (const name of ['Pencil', 'Colour pencil', 'Ink', 'Cartoon', 'Poster']) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('img', { name: `Preview: ${name}` })).toBeVisible();
    await expect.poll(async () => { await ready(page); const u = await page.getByTestId('sketch-view').evaluate((c: HTMLCanvasElement) => c.toDataURL()); return seen.has(u) ? '' : u; }).not.toBe('');
    seen.add(await page.getByTestId('sketch-view').evaluate((c: HTMLCanvasElement) => c.toDataURL()));
    if (name === 'Cartoon') {
      const out = await saved(page, 'Download'), c = (await pixels(page, out.data, 'image/jpeg')).at(300, 200);
      expect(out.name).toBe('me-cartoon.jpg'); expect(c[0]).toBeGreaterThan(c[1] + 60);
    }
  }
  expect(seen.size).toBe(5);
});

test('a file that is not a photo gets a message', async ({ page }) => {
  await openTool(page, '/tools/photo-to-sketch/');
  await page.locator('#file-input').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/photo-to-sketch/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Foto Jadi Sketsa');
    await page.locator('#file-input').setInputFiles({ name: 'me.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 900, 700, PHOTO, 'image/jpeg') });
    await ready(page);
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/sketch.png`, fullPage: true });
  });
});
