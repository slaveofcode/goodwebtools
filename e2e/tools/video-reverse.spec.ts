import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { downloadMedia, forceCompatibilityMode, openWithFile } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Reverse & Loop: the test clip is a moving pattern, so frames tell where in the original they come from.
/** How different frame `t1` of a saved video is from frame `t2` of the original on the page (0–255). */
async function difference(page: Page, file: string, pairs: [number, number][]): Promise<number[]> {
  return page.evaluate(async ([data, ps]) => {
    const load = async (src: string) => {
      const v = document.createElement('video');
      v.muted = true; v.src = src;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });
      return v;
    };
    const out = await load(URL.createObjectURL(new Blob([Uint8Array.from(atob(data as string), c => c.charCodeAt(0))], { type: 'video/mp4' })));
    const original = await load(document.querySelector<HTMLVideoElement>('video[aria-label="Original video"]')!.src);
    const c = document.createElement('canvas');
    c.width = 160; c.height = 90;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    const grab = async (v: HTMLVideoElement, t: number) => { v.currentTime = t; await new Promise(r => { v.onseeked = r; }); g.drawImage(v, 0, 0, 160, 90); return g.getImageData(0, 0, 160, 90).data.slice(); };
    const res: number[] = [];
    for (const [t1, t2] of ps as [number, number][]) {
      const a = await grab(out, t1), b = await grab(original, t2);
      let s = 0;
      for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
      res.push(s / a.length);
    }
    return res;
  }, [fs.readFileSync(file).toString('base64'), pairs] as const);
}

test('plays a clip backwards', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-reverse/', 'clip-h264-aac.mp4');
  await expect(page.getByTestId('result-length')).toHaveText('0:03.00');
  await page.getByRole('button', { name: 'Make video' }).click();
  const r = await downloadMedia(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.name).toBe('clip-h264-aac-reversed.mp4');
  expect(r.video).toMatchObject({ codec: 'avc', width: 640, height: 360 });
  expect(Math.round(r.video!.fps)).toBe(30);
  expect(r.audio).toBeNull();
  expect(Math.abs(r.duration - 3)).toBeLessThan(0.05);
  const [start, end, wrong] = await difference(page, r.file, [[0.02, 2.98], [2.98, 0.02], [0.02, 0.02]]);
  expect(start).toBeLessThan(wrong * 0.7);
  expect(end).toBeLessThan(wrong * 0.7);
});

test('a boomerang goes forth and back, twice, with sound', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-reverse/', 'clip-h264-aac.mp4');
  await page.getByRole('button', { name: 'Boomerang' }).click();
  await page.getByLabel('To', { exact: true }).fill('1');
  await page.getByLabel('To', { exact: true }).press('Enter');
  await page.getByLabel('Times').selectOption('2');
  await page.getByLabel(/^Keep the sound/).check();
  await expect(page.getByTestId('result-length')).toHaveText('0:04.00');
  await page.getByRole('button', { name: 'Make video' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('clip-h264-aac-boomerang.mp4');
  expect(Math.abs(r.video!.duration - 4)).toBeLessThan(0.05);
  expect(Math.abs(r.audio!.duration - 4)).toBeLessThan(0.1);
  const [forth, back, again, wrong] = await difference(page, r.file, [[0.9, 0.9], [1.98, 0.02], [2.02, 0.02], [1.98, 0.95]]);
  for (const d of [forth, back, again]) expect(d).toBeLessThan(wrong * 0.7);
});

test('explains the limits instead of trying', async ({ page }) => {
  await openWithFile(page, '/tools/video-reverse/', 'clip-h264-aac.mp4');
  await page.getByLabel('From', { exact: true }).fill('2');
  await page.getByLabel('To', { exact: true }).fill('1');
  await page.getByLabel('To', { exact: true }).press('Enter');
  await expect(page.getByText('The end must come after the start.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make video' })).toBeDisabled();
});

test('compatibility mode reverses and repeats too', async ({ page }) => {
  test.setTimeout(300_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, '/tools/video-reverse/', 'clip-h264-aac.mp4');
  await page.getByRole('button', { name: 'Boomerang' }).click();
  await page.getByLabel('Times').selectOption('2');
  await page.getByLabel(/^Keep the sound/).check();
  await page.getByRole('button', { name: 'Make video' }).click();
  const r = await downloadMedia(page, 240_000);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(Math.abs(r.duration - 12)).toBeLessThan(0.3);
  expect(r.audio!.codec).toBe('aac');
  const [back, wrong] = await difference(page, r.file, [[5.9, 0.06], [5.9, 2.9]]);
  expect(back).toBeLessThan(wrong * 0.7);
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/video-reverse/', 'clip-h264-aac.mp4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Balik Video');
  await expect(page.getByRole('button', { name: 'Mundur' })).toBeVisible();
  await expect(page.getByText('Durasi hasil')).toBeVisible();
});
