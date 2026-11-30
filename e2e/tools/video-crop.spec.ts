import { test, expect } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Input, BlobSource, ALL_FORMATS } from 'mediabunny';

// Crop Video: the default 9:16 box on a 640×360 clip, then a 1:1 crop.
const FIX = path.join(__dirname, '..', 'fixtures', 'media');

test('crops a landscape video to 9:16 and keeps the sound', async ({ page }) => {
  test.setTimeout(150_000);
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/video-crop/');
  await page.waitForFunction(() => {
    const i = document.querySelector('input[type="file"]');
    return !!i && Object.keys(i).some(k => k.startsWith('__reactProps'));
  });
  await page.locator('input[type="file"]').setInputFiles(path.join(FIX, 'clip-h264-aac.mp4'));
  await expect(page.getByTestId('crop-size')).toHaveText('202 × 360');
  // Drag the box right by 100 screen pixels; it stays inside the frame.
  const box = (await page.getByTestId('crop-box').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 100, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Crop video' }).click();
  await expect(page.getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 120_000 });
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  expect(dl.suggestedFilename()).toBe('clip-h264-aac-cropped.mp4');
  const input = new Input({ source: new BlobSource(new Blob([fs.readFileSync(await dl.path())])), formats: ALL_FORMATS });
  const v = (await input.getPrimaryVideoTrack())!;
  expect([await v.getDisplayWidth(), await v.getDisplayHeight()]).toEqual([202, 360]);
  expect(await (await input.getPrimaryAudioTrack())!.getCodec()).toBe('aac');
});

test('switching to 1:1 makes a square box', async ({ page }) => {
  await page.goto('/tools/video-crop/');
  await page.waitForFunction(() => {
    const i = document.querySelector('input[type="file"]');
    return !!i && Object.keys(i).some(k => k.startsWith('__reactProps'));
  });
  await page.locator('input[type="file"]').setInputFiles(path.join(FIX, 'clip-h264-aac.mp4'));
  await page.getByRole('button', { name: '1:1' }).click();
  await expect(page.getByTestId('crop-size')).toHaveText('360 × 360');
});
