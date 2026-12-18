import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { unzipSync } from 'fflate';

// Video Frame Grabber: one frame as PNG, and a frame every N seconds as a zip.
const FIX = path.join(__dirname, '..', 'fixtures', 'media');

async function open(page: Page) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/video-frames/');
  await page.waitForFunction(() => {
    const i = document.querySelector('input[type="file"]');
    return !!i && Object.keys(i).some(k => k.startsWith('__reactProps'));
  });
  await page.locator('input[type="file"]').setInputFiles(path.join(FIX, 'clip-h264-aac.mp4'));
  await page.waitForFunction(() => (document.querySelector('video[controls]') as HTMLVideoElement | null)?.readyState! >= 1);
}

test('saves the current frame as a full-size PNG', async ({ page }) => {
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save this frame' }).click()]);
  expect(dl.suggestedFilename()).toBe('clip-h264-aac-00m00.000s.png');
  const png = fs.readFileSync(await dl.path());
  expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  expect(png.readUInt32BE(16)).toBe(640); // IHDR width
  expect(png.readUInt32BE(20)).toBe(360);
});

test('saves a frame every second as a zip', async ({ page }) => {
  await open(page);
  await page.getByLabel('Every (seconds)').fill('1');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save frames as zip' }).click()]);
  expect(dl.suggestedFilename()).toBe('clip-h264-aac-frames.zip');
  const files = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await dl.path())))).sort();
  expect(files).toEqual(['clip-h264-aac-00m00.000s.png', 'clip-h264-aac-00m01.000s.png', 'clip-h264-aac-00m02.000s.png']);
  await expect(page.getByRole('status').filter({ hasText: 'Saved 3 frames.' })).toBeVisible();
});

test('still works in a browser without WebCodecs (uses the video player)', async ({ page }) => {
  await page.addInitScript(() => { for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder']) delete (window as unknown as Record<string, unknown>)[k]; });
  await open(page);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save this frame' }).click()]);
  const png = fs.readFileSync(await dl.path());
  expect(png.readUInt32BE(16)).toBe(640);
});

test('a second zip in the same page still has every frame', async ({ page }) => {
  await open(page);
  await page.getByLabel('Every (seconds)').fill('1');
  for (let run = 0; run < 2; run++) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save frames as zip' }).click()]);
    expect(Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await dl.path()))))).toHaveLength(3);
  }
});

// ── Other sources: a direct video link, and another tab or window ──

const CLIP = 'https://media.example.test/videos/clip.mp4';

async function openPage(page: Page) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/video-frames/');
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent?.includes('Video link'));
    return !!b && Object.keys(b).some(k => k.startsWith('__reactProps'));
  });
}

test('loads a video from a direct link and saves a frame from it', async ({ page }) => {
  await page.route(CLIP, r => r.fulfill({ path: path.join(FIX, 'clip-h264-aac.mp4'), headers: { 'content-type': 'video/mp4', 'access-control-allow-origin': '*' } }));
  await openPage(page);
  await page.getByRole('radio', { name: 'Video link' }).click();
  await page.getByLabel('Link to a video file').fill(CLIP);
  await page.getByRole('button', { name: 'Load video' }).click();
  await page.waitForFunction(() => (document.querySelector('video[controls]') as HTMLVideoElement | null)?.readyState! >= 1);
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Save this frame' }).click()]);
  expect(dl.suggestedFilename()).toBe('clip-00m00.000s.png');
  expect(fs.readFileSync(await dl.path()).readUInt32BE(16)).toBe(640);
});

test('explains when a link’s server blocks other sites, or the link is a streaming site', async ({ page }) => {
  // A server that doesn't allow other sites makes fetch fail with a network error
  // (Playwright's fulfilled responses skip the browser's CORS check, so fail it here).
  await page.route(CLIP, r => r.abort('failed'));
  await openPage(page);
  await page.getByRole('radio', { name: 'Video link' }).click();
  const input = page.getByLabel('Link to a video file');
  await input.fill(CLIP);
  await page.getByRole('button', { name: 'Load video' }).click();
  await expect(page.getByRole('alert')).toContainText('doesn’t let other websites read the video');
  await input.fill('https://www.youtube.com/watch?v=abc');
  await page.getByRole('button', { name: 'Load video' }).click();
  await expect(page.getByText('YouTube doesn’t give out the video file')).toBeVisible();
});

test('saves frames from a shared tab: one frame, a cropped frame, and a zip every 0.2 s', async ({ page }) => {
  // Stand in for the browser's share picker: a 640×360 canvas that changes every frame.
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 640; c.height = 360;
      const ctx = c.getContext('2d')!;
      let n = 0;
      setInterval(() => { ctx.fillStyle = `hsl(${(n++ * 20) % 360} 80% 50%)`; ctx.fillRect(0, 0, 640, 360); }, 33);
      ctx.fillRect(0, 0, 640, 360);
      return c.captureStream(30);
    };
  });
  await openPage(page);
  await page.getByRole('radio', { name: 'Another tab or window' }).click();
  await page.getByRole('button', { name: 'Choose a tab or window' }).click();
  await expect(page.getByTestId('frame-size')).toHaveText('640 × 360');

  const [one] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save this frame' }).click()]);
  expect(one.suggestedFilename()).toMatch(/^screen-00m\d\d\.\d{3}s\.png$/);
  const png = fs.readFileSync(await one.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([640, 360]);

  await page.getByLabel('Crop to an area').check();
  await expect(page.getByTestId('crop-box')).toBeVisible();
  await expect(page.getByTestId('frame-size')).toHaveText('384 × 216');
  const [cropped] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save this frame' }).click()]);
  const cp = fs.readFileSync(await cropped.path());
  expect([cp.readUInt32BE(16), cp.readUInt32BE(20)]).toEqual([384, 216]);

  await page.getByLabel('Crop to an area').uncheck();
  await page.getByLabel('Every (seconds)').fill('0.2');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByTestId('frame-count')).toContainText(/^([3-9]|\d\d+) frames so far/, { timeout: 10_000 });
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stop and save as zip' }).click()]);
  expect(zip.suggestedFilename()).toBe('screen-frames.zip');
  const names = Object.keys(unzipSync(new Uint8Array(fs.readFileSync(await zip.path()))));
  expect(names.length).toBeGreaterThanOrEqual(3);
  expect(names.every(n => /^screen-00m\d\d\.\d{3}s\.png$/.test(n))).toBe(true);
  await expect(page.getByRole('status').filter({ hasText: /Saved \d+ frames\./ })).toBeVisible();

  await page.getByRole('button', { name: 'Stop sharing' }).click();
  await expect(page.getByRole('button', { name: 'Choose a tab or window' })).toBeVisible();
});
