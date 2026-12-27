import { test, expect } from '@playwright/test';
import { colorName, fitsPhone, makeImage, openTool, pixels, saved } from '../images';

const LOGO = `ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.fillStyle='#e11d48';ctx.beginPath();ctx.arc(w/2,h/2,h*0.4,0,7);ctx.fill();ctx.fillStyle='#ffffff';ctx.fillRect(w*0.4,h*0.4,w*0.2,h*0.2);`;

test('traces a logo into a few real shapes, and can drop the background', async ({ page }) => {
  await openTool(page, '/tools/image-to-svg/');
  await page.locator('#file-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: await makeImage(page, 200, 200, LOGO) });
  await expect(page.getByTestId('svg-facts')).toContainText(/^3 shapes · 2 colours/, { timeout: 20_000 });
  const a = await saved(page, 'Download SVG');
  expect(a.name).toBe('logo.svg');
  const svg = a.data.toString();
  expect(svg).toContain('viewBox="0 0 200 200"'); expect(svg).toContain('#e11d48'); expect(svg).not.toContain('<image');

  await page.getByLabel('Remove the background colour').check();
  await expect(page.getByTestId('svg-facts')).toContainText(/^2 shapes/);
  const b = await saved(page, 'Download SVG');
  // Draw the SVG four times bigger: edges stay where they belong.
  const png = await page.evaluate(async text => {
    const img = new Image(); img.src = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })); await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 800; c.getContext('2d')!.drawImage(img, 0, 0, 800, 800); return c.toDataURL().split(',')[1];
  }, b.data.toString());
  const p = await pixels(page, Buffer.from(png, 'base64'));
  expect([p.at(5, 5), p.at(400, 400), p.at(400, 90), p.at(325, 325), p.at(310, 310)].map(colorName)).toEqual(['clear', 'white', 'red', 'white', 'red']);
});

test('black and white mode, and an empty result says so', async ({ page }) => {
  await openTool(page, '/tools/image-to-svg/');
  await page.locator('#file-input').setInputFiles({ name: 'ttd.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 300, 150, "ctx.fillStyle='#ddd';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#223';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(20,100);ctx.bezierCurveTo(100,-60,180,200,280,40);ctx.stroke()", 'image/jpeg') });
  await page.getByRole('button', { name: 'Black & white' }).click();
  await page.getByLabel('Shape colour').fill('#0000ff');
  await expect(page.getByTestId('svg-facts')).toContainText(/^1 shape · 1 colour/, { timeout: 20_000 });
  expect((await saved(page, 'Download SVG')).data.toString()).toContain('fill="#0000ff"');
  await page.getByRole('slider', { name: 'Light or dark?' }).fill('1');
  await expect(page.getByText('Nothing was found to trace')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download SVG' })).toBeDisabled();
});

test('a photo-like picture gets a plain warning', async ({ page }) => {
  await openTool(page, '/tools/image-to-svg/');
  await page.locator('#file-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await makeImage(page, 500, 400, "const d=ctx.createImageData(w,h);let s=7;for(let i=0;i<d.data.length;i++){s=s*16807%2147483647;d.data[i]=i%4===3?255:s&255}ctx.putImageData(d,0,0)") });
  await page.getByRole('slider', { name: 'Remove specks' }).fill('0');
  await expect(page.getByText('This looks like a photo')).toBeVisible({ timeout: 25_000 });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/image-to-svg/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ubah Gambar ke SVG');
    await page.locator('#file-input').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: await makeImage(page, 800, 600, LOGO) });
    await expect(page.getByTestId('svg-facts')).toContainText(/3 bentuk · 2 warna/, { timeout: 20_000 });
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/svg.png`, fullPage: true });
  });
});
