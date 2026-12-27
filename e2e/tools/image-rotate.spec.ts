import { test, expect } from '@playwright/test';
import { unzipSync } from 'fflate';
import { colorName, fitsPhone, makeImage, openTool, pixels, QUARTERS, saved, withOrientation } from '../images';

// Quarters: red green / blue yellow. Downloads are decoded and their corners checked.
const corners = async (page: Parameters<typeof pixels>[0], data: Buffer, type: string) => {
  const p = await pixels(page, data, type), { width: w, height: h } = p;
  return { size: [w, h], colors: [p.at(w * 0.25, h * 0.25), p.at(w * 0.75, h * 0.25), p.at(w * 0.25, h * 0.75), p.at(w * 0.75, h * 0.75)].map(colorName) };
};

test('turns and mirrors, and applies the camera’s rotation note once', async ({ page }) => {
  await openTool(page, '/tools/image-rotate/');
  // Stored lying down with the note "turn me 90° right": people see it upright, 60×80.
  const jpg = withOrientation(await makeImage(page, 80, 60, QUARTERS, 'image/jpeg'), 6);
  await page.locator('#file-input').setInputFiles({ name: 'side.jpg', mimeType: 'image/jpeg', buffer: jpg });
  await expect(page.getByTestId('rotate-size')).toHaveText('New size: 60×80 px');
  const as = await saved(page, 'Download');
  expect(as.name).toBe('side-rotated.jpg');
  expect(as.data.includes(Buffer.from('Exif'))).toBe(false);
  expect(await corners(page, as.data, 'image/jpeg')).toEqual({ size: [60, 80], colors: ['blue', 'red', 'yellow', 'green'] });

  await page.getByRole('button', { name: 'Turn right' }).click();
  await expect(page.getByTestId('rotate-size')).toHaveText('New size: 80×60 px');
  expect((await corners(page, (await saved(page, 'Download')).data, 'image/jpeg')).colors).toEqual(['yellow', 'blue', 'green', 'red']);
  await page.getByRole('button', { name: 'Mirror left–right' }).click();
  expect((await corners(page, (await saved(page, 'Download')).data, 'image/jpeg')).colors).toEqual(['blue', 'yellow', 'red', 'green']);
  await page.getByRole('button', { name: 'Undo changes' }).click();
  await expect(page.getByTestId('rotate-size')).toHaveText('New size: 60×80 px');
});

test('any angle: see-through corners, or cut off', async ({ page }) => {
  await openTool(page, '/tools/image-rotate/');
  await page.locator('#file-input').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await makeImage(page, 200, 200, 'ctx.fillStyle="#f00";ctx.fillRect(0,0,w,h)') });
  await page.getByLabel('Angle in degrees').fill('30');
  await expect(page.getByTestId('rotate-size')).toHaveText('New size: 274×274 px'); // 200·(cos 30 + sin 30) = 273.2
  let p = await pixels(page, (await saved(page, 'Download')).data);
  expect(colorName(p.at(2, 2))).toBe('clear'); expect(colorName(p.at(137, 137))).toBe('red');
  await page.getByRole('button', { name: 'Cut the corners off' }).click();
  p = await pixels(page, (await saved(page, 'Download')).data);
  for (const [x, y] of [[1, 1], [p.width - 2, 1], [1, p.height - 2], [p.width - 2, p.height - 2]]) expect(colorName(p.at(x, y))).toBe('red');
  await page.getByLabel('Angle in degrees').fill('abc');
  await page.getByLabel('Angle in degrees').blur();
  await expect(page.getByLabel('Angle in degrees')).toHaveValue('30');
});

test('several pictures: one by one or all, saved as a ZIP', async ({ page }) => {
  await openTool(page, '/tools/image-rotate/');
  const png = await makeImage(page, 80, 60, QUARTERS);
  await page.locator('#file-input').setInputFiles(['x.png', 'x.png', 'bad.png'].map((name, i) => ({ name, mimeType: 'image/png', buffer: i === 2 ? Buffer.from('nope') : png })));
  await expect(page.getByRole('alert')).toContainText('bad.png');
  await page.getByRole('button', { name: 'Only this one' }).click();
  await page.getByRole('button', { name: 'Turn right' }).click();
  const zip = await saved(page, 'Download all 2 (ZIP)');
  const files = unzipSync(new Uint8Array(zip.data));
  expect(Object.keys(files)).toEqual(['x-rotated.png', 'x-rotated (2).png']);
  expect((await corners(page, Buffer.from(files['x-rotated.png']), 'image/png')).size).toEqual([60, 80]);
  expect((await corners(page, Buffer.from(files['x-rotated (2).png']), 'image/png')).size).toEqual([80, 60]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/image-rotate/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Putar & Balik Foto');
    await page.locator('#file-input').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await makeImage(page, 900, 600, QUARTERS) });
    await page.getByRole('button', { name: 'Putar kanan' }).click();
    await page.getByLabel('Sudut dalam derajat').fill('95,5');
    await expect(page.getByRole('button', { name: 'Potong sudutnya' })).toBeVisible();
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/rotate.png`, fullPage: true });
  });
});
