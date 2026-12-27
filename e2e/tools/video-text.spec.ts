import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { downloadMedia, forceCompatibilityMode, openWithFile } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Add Text or Logo: the logo's colour must be in the chosen corner at the chosen time.
/** A flat pink square; the test clip has no such colour there. */
async function pinkPng(page: Page): Promise<Buffer> {
  const b64 = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 40; const g = c.getContext('2d')!; g.fillStyle = '#ff8080'; g.fillRect(0, 0, 40, 40); return c.toDataURL('image/png').split(',')[1]; });
  return Buffer.from(b64, 'base64');
}

/** The average colour of a box (in fractions) of a saved video at a time. */
async function colourAt(page: Page, file: string, time: number, box: [number, number, number, number]): Promise<number[]> {
  return page.evaluate(async ([data, t, [x, y, w, h]]) => {
    const v = document.createElement('video');
    v.muted = true;
    v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: 'video/mp4' }));
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });
    v.currentTime = t;
    await new Promise(r => { v.onseeked = r; });
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d')!;
    g.drawImage(v, 0, 0);
    const d = g.getImageData(Math.round(x * c.width), Math.round(y * c.height), Math.round(w * c.width), Math.round(h * c.height)).data;
    const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k];
    return s.map(n => Math.round(n / (d.length / 4)));
  }, [fs.readFileSync(file).toString('base64'), time, box] as const);
}
const isPink = ([r, g, b]: number[]) => r > 225 && Math.abs(g - 128) < 30 && Math.abs(b - 128) < 30;
// 20% wide logo in the bottom left corner of 640×360, a margin of 3% of the short side: its middle.
const SPOT: [number, number, number, number] = [0.06, 0.75, 0.08, 0.1];

async function addPinkLogo(page: Page) {
  await page.getByRole('button', { name: 'Remove this' }).click();
  await page.getByLabel('Add logo / image').last().setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: await pinkPng(page) });
  await expect(page.getByTestId('layers').getByRole('button', { name: 'logo.png' })).toBeVisible();
  await page.getByRole('button', { name: 'Bottom left' }).click();
  await page.getByLabel(/^Size/).fill('20');
  await page.getByLabel(/^Opacity/).fill('100');
  await page.getByLabel('Show from').fill('0:01');
  await page.getByLabel('until').fill('0:02');
  await page.getByLabel('until').press('Enter');
}

test('puts a logo in a corner for part of the video', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-text/', 'clip-h264-aac.mp4');
  await addPinkLogo(page);
  await page.getByRole('button', { name: 'Save video' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('clip-h264-aac-text.mp4');
  expect(r.video).toMatchObject({ codec: 'avc', width: 640, height: 360 });
  expect(r.audio!.codec).toBe('aac');
  expect(isPink(await colourAt(page, r.file, 0.5, SPOT))).toBe(false);
  expect(isPink(await colourAt(page, r.file, 1.5, SPOT))).toBe(true);
  expect(isPink(await colourAt(page, r.file, 2.5, SPOT))).toBe(false);
});

test('text can be typed, dragged on the preview and saved', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-text/', 'clip-h264-aac.mp4');
  await page.getByLabel('Text', { exact: true }).fill('HELLO');
  await page.getByRole('button', { name: 'Centre', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Centre', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const canvas = page.getByTestId('overlay-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const b = (await canvas.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x - 50, b.y - 50, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Top left' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Save video' }).click();
  const r = await downloadMedia(page);
  expect(Math.abs(r.duration - 3)).toBeLessThan(0.1);
});

test('refuses an end before the start and a broken picture', async ({ page }) => {
  await openWithFile(page, '/tools/video-text/', 'clip-h264-aac.mp4');
  await page.getByLabel('Show from').fill('5');
  await page.getByLabel('until').fill('2');
  await page.getByLabel('until').press('Enter');
  await expect(page.getByText('The end must come after the start.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save video' })).toBeDisabled();
  await page.getByLabel('Add logo / image').last().setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await expect(page.getByText('This picture can’t be opened')).toBeVisible();
});

test('compatibility mode gives the same picture', async ({ page }) => {
  test.setTimeout(300_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, '/tools/video-text/', 'clip-h264-aac.mp4');
  await addPinkLogo(page);
  await page.getByRole('button', { name: 'Save video' }).click();
  const r = await downloadMedia(page, 240_000);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(isPink(await colourAt(page, r.file, 0.5, SPOT))).toBe(false);
  expect(isPink(await colourAt(page, r.file, 1.5, SPOT))).toBe(true);
  expect(isPink(await colourAt(page, r.file, 2.5, SPOT))).toBe(false);
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/video-text/', 'clip-h264-aac.mp4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tambah Teks / Logo ke Video');
  await expect(page.getByRole('button', { name: 'Simpan video' })).toBeVisible();
  await expect(page.getByTestId('layers')).toContainText('Teks Anda');
});
