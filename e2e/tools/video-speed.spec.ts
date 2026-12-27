import { test, expect } from '@playwright/test';
import { downloadMedia, forceCompatibilityMode, openWithFile } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Change Video Speed: a 3 s, 30 fps clip at several speeds, with and without sound.
test('speeds a video up 2× with the sound', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-speed/', 'clip-h264-aac.mp4');
  await expect(page.getByTestId('new-length')).toHaveText('0:03.00 → 0:01.50');
  await page.getByRole('button', { name: 'Change speed' }).click();
  const r = await downloadMedia(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.name).toBe('clip-h264-aac-2x.mp4');
  expect(r.video).toMatchObject({ codec: 'avc', width: 640, height: 360 });
  expect(Math.abs(r.video!.duration - 1.5)).toBeLessThan(0.06);
  expect(Math.round(r.video!.fps)).toBe(60);
  expect(r.audio!.codec).toBe('aac');
  expect(Math.abs(r.audio!.duration - 1.5)).toBeLessThan(0.08);
});

test('4× drops frames to 60 fps and can remove the sound', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-speed/', 'clip-vp9-opus.webm');
  await page.getByRole('button', { name: '4×', exact: true }).click();
  await page.getByLabel('Remove the sound').check();
  await expect(page.getByLabel('Keep the pitch of the sound')).toHaveCount(0);
  await page.getByRole('button', { name: 'Change speed' }).click();
  const r = await downloadMedia(page);
  expect(r.audio).toBeNull();
  expect(r.video!.fps).toBeLessThan(62);
});

test('half speed doubles the length and the preview follows', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-speed/', 'clip-noaudio.mp4');
  await page.getByRole('button', { name: '0.5×' }).click();
  expect(await page.getByLabel('Preview').evaluate(v => (v as HTMLVideoElement).playbackRate)).toBe(0.5);
  await page.getByRole('button', { name: 'Change speed' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toContain('-0.5x.mp4');
  expect(r.audio).toBeNull();
  await expect(page.getByTestId('new-length')).toContainText('→');
  const src = await page.getByLabel('Preview').evaluate(v => (v as HTMLVideoElement).duration);
  expect(Math.abs(r.duration - src * 2)).toBeLessThan(0.1);
});

test('compatibility mode does the same job', async ({ page }) => {
  test.setTimeout(300_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, '/tools/video-speed/', 'clip-h264-aac.mp4');
  await page.getByRole('button', { name: 'Change speed' }).click();
  const r = await downloadMedia(page, 240_000);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(Math.abs(r.duration - 1.5)).toBeLessThan(0.1);
  expect(r.audio!.codec).toBe('aac');
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/video-speed/', 'clip-h264-aac.mp4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ubah Kecepatan Video');
  await expect(page.getByRole('button', { name: 'Ubah kecepatan' })).toBeVisible();
  await expect(page.getByRole('button', { name: '0,5×' })).toBeVisible();
});
