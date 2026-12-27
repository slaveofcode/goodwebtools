import { test, expect } from '@playwright/test';
import { colorName, fitsPhone, makeImage, openTool, pixels, QUARTERS, saved } from '../images';

test('circle: see-through outside, right part inside, with a border', async ({ page }) => {
  await openTool(page, '/tools/image-round/');
  await page.locator('#file-input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await makeImage(page, 400, 200, QUARTERS) });
  await expect(page.getByTestId('round-size')).toContainText('Result: 200×200 px');
  let out = await saved(page, 'Download');
  expect(out.name).toBe('me-round.png');
  let p = await pixels(page, out.data);
  expect([p.width, p.height]).toEqual([200, 200]);
  expect([p.at(5, 5), p.at(195, 195), p.at(60, 60), p.at(140, 60)].map(colorName)).toEqual(['clear', 'clear', 'red', 'green']);
  // Drag the picture to the right until only its left half shows.
  await page.getByTestId('round-preview').evaluate(e => e.scrollIntoView({ block: 'center' }));
  const box = (await page.getByTestId('round-preview').boundingBox())!;
  await page.mouse.move(box.x + 50, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width + 50, box.y + box.height / 2, { steps: 4 }); await page.mouse.up();
  await expect(page.getByRole('slider', { name: 'Left–right' })).toHaveValue('0');
  await page.getByRole('slider', { name: 'Border', exact: true }).fill('10');
  await page.getByLabel('Border colour').fill('#000000');
  out = await saved(page, 'Download'); p = await pixels(page, out.data);
  expect([p.at(140, 60), p.at(60, 140), p.at(100, 5), p.at(2, 2)].map(colorName)).toEqual(['red', 'blue', 'black', 'clear']);
});

test('rounded corners at a fixed size, JPG gets a white outside', async ({ page }) => {
  await openTool(page, '/tools/image-round/');
  await page.locator('#file-input').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: await makeImage(page, 400, 200, 'ctx.fillStyle="#f00";ctx.fillRect(0,0,w,h)', 'image/jpeg') });
  await page.getByRole('button', { name: 'Rounded corners' }).click();
  await page.getByRole('slider', { name: 'Corner roundness' }).fill('100');
  await page.getByRole('combobox', { name: 'Size' }).selectOption('800');
  await page.getByLabel('Save as').selectOption('jpg');
  const p = await pixels(page, (await saved(page, 'Download')).data, 'image/jpeg');
  expect([p.width, p.height]).toEqual([800, 400]);
  expect([p.at(10, 10), p.at(400, 5), p.at(5, 200), p.at(60, 60)].map(colorName)).toEqual(['white', 'red', 'red', 'red']);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/image-round/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Potong Foto Bulat');
    const png = await makeImage(page, 900, 600, QUARTERS);
    await page.locator('#file-input').setInputFiles([1, 2].map(i => ({ name: `foto${i}.png`, mimeType: 'image/png', buffer: png })));
    await page.getByRole('slider', { name: 'Bingkai' }).fill('4');
    await expect(page.getByText('Zoom dan posisi diatur per gambar')).toBeVisible();
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/round.png`, fullPage: true });
  });
});
