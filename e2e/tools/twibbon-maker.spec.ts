import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';

// Twibbon: photo behind a sample or custom frame, drag/zoom, PNG/JPG download, caption, Indonesian page.
async function open(page: Page, path = '/tools/twibbon-maker/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="twibbon-canvas"]');
    return !!c && Object.keys(c).some(k => k.startsWith('__reactProps'));
  });
}

/** A PNG made in the page: a solid square, or (frame) an opaque border with a transparent hole. */
async function png(page: Page, kind: 'photo' | 'frame' | 'opaque', size = 600): Promise<Buffer> {
  const b64 = await page.evaluate(([kind, size]) => {
    const c = document.createElement('canvas');
    c.width = size as number; c.height = size as number;
    const x = c.getContext('2d')!;
    if (kind === 'photo') { x.fillStyle = '#00ff00'; x.fillRect(0, 0, c.width, c.height); } else {
      x.fillStyle = '#ff0000'; x.fillRect(0, 0, c.width, c.height);
      if (kind === 'frame') x.clearRect(c.width * 0.2, c.height * 0.2, c.width * 0.6, c.height * 0.6);
    }
    return c.toDataURL('image/png').split(',')[1];
  }, [kind, size] as const);
  return Buffer.from(b64, 'base64');
}

/** RGBA of the canvas pixel at (x, y) in output pixels. */
const pixel = (page: Page, x: number, y: number) => page.getByTestId('twibbon-canvas').evaluate((c, [x, y]) =>
  [...(c as HTMLCanvasElement).getContext('2d')!.getImageData(x, y, 1, 1).data], [x, y]);

test('the photo shows through a sample frame and downloads as a 1080×1080 PNG', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await png(page, 'photo') });
  // Centre of the "Circle" sample frame is see-through: the green photo shows there.
  await expect.poll(() => pixel(page, 540, 490)).toEqual([0, 255, 0, 255]);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PNG' }).click()]);
  expect(dl.suggestedFilename()).toBe('twibbon.png');
  const buf = fs.readFileSync(await dl.path());
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  expect(buf.readUInt32BE(16)).toBe(1080);
  expect(buf.readUInt32BE(20)).toBe(1080);
});

test('a custom frame sits on top; drag and zoom move the photo; JPG and frame size work', async ({ page }) => {
  await open(page);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: await png(page, 'photo', 200) });
  await page.getByTestId('frame-input').setInputFiles({ name: 'frame.png', mimeType: 'image/png', buffer: await png(page, 'frame', 1200) });
  await expect(page.getByRole('combobox', { name: 'Output size' })).toHaveValue('frame');
  await expect.poll(() => page.getByTestId('twibbon-canvas').evaluate(c => (c as HTMLCanvasElement).width)).toBe(1200);
  await expect.poll(() => pixel(page, 600, 600)).toEqual([0, 255, 0, 255]);
  await expect.poll(() => pixel(page, 20, 20)).toEqual([255, 0, 0, 255]);

  // Zoom out with the slider, then the corner of the hole shows the white background.
  await page.getByRole('slider', { name: 'Zoom' }).fill('0.3');
  await expect.poll(() => pixel(page, 260, 260)).toEqual([255, 255, 255, 255]);
  // Drag the photo towards the top-left corner of the hole.
  const box = (await page.getByTestId('twibbon-canvas').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.25, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => pixel(page, 300, 300)).toEqual([0, 255, 0, 255]);

  await page.getByRole('combobox', { name: 'Format' }).selectOption('jpg');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JPG' }).click()]);
  expect(dl.suggestedFilename()).toBe('twibbon.jpg');
  expect([...fs.readFileSync(await dl.path()).subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
});

test('warns when a frame has no transparent area', async ({ page }) => {
  await open(page);
  await page.getByTestId('frame-input').setInputFiles({ name: 'solid.png', mimeType: 'image/png', buffer: await png(page, 'opaque', 300) });
  await expect(page.getByTestId('frame-warning')).toContainText('no transparent area');
});

test('the Indonesian page reads in Bahasa and fills the caption', async ({ page }) => {
  await open(page, '/id/tools/twibbon-maker/');
  await expect(page.getByRole('button', { name: 'Unduh PNG' })).toBeVisible();
  await page.getByLabel('Nama acara atau kampanye').fill('Hari Guru 2027');
  await expect(page.getByLabel('Caption untuk unggahan')).toHaveValue(/Saya ikut memeriahkan Hari Guru 2027!/);
  await expect(page.getByLabel('Caption untuk unggahan')).toHaveValue(/#HariGuru2027/);
});
