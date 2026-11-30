import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Input, BlobSource, ALL_FORMATS } from 'mediabunny';

// Merge Videos: same-format clips are copied (lossless); mixed clips are re-encoded.
const FIX = path.join(__dirname, '..', 'fixtures', 'media');

async function merge(page: Page, files: string[]) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto('/tools/video-merge/');
  await page.waitForFunction(() => {
    const i = document.querySelector('input[type="file"]');
    return !!i && Object.keys(i).some(k => k.startsWith('__reactProps'));
  });
  await page.locator('input[type="file"]').setInputFiles(files.map(f => path.join(FIX, f)));
  await expect(page.getByTestId('clip-list').locator('li')).toHaveCount(files.length, { timeout: 20_000 });
}

async function result(page: Page) {
  await page.getByRole('button', { name: 'Join videos' }).click();
  await expect(page.getByRole('button', { name: 'Download' })).toBeVisible({ timeout: 150_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download' }).click()]);
  const input = new Input({ source: new BlobSource(new Blob([fs.readFileSync(await dl.path())])), formats: ALL_FORMATS });
  return { name: dl.suggestedFilename(), duration: await input.computeDuration(), video: await (await input.getPrimaryVideoTrack())?.getDisplayWidth(), audio: await (await input.getPrimaryAudioTrack())?.getCodec() };
}

test('joins same-format clips without re-encoding', async ({ page }) => {
  test.setTimeout(120_000);
  await merge(page, ['clip-h264-aac.mp4', 'clip-h264-aac.mp4']);
  await expect(page.getByTestId('merge-mode')).toContainText('joined without re-encoding');
  const r = await result(page);
  expect(r.name).toBe('clip-h264-aac-merged.mp4');
  expect(r.duration).toBeCloseTo(6, 0);
  expect(r.audio).toBe('aac');
});

test('re-encodes mixed clips into one MP4 the size of the first, sound in sync', async ({ page }) => {
  test.setTimeout(240_000);
  await merge(page, ['clip-h264-aac.mp4', 'clip-vp9-opus.webm', 'clip-noaudio.mp4']);
  await expect(page.getByTestId('merge-mode')).toContainText('re-encoded');
  const r = await result(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.video).toBe(640);
  expect(r.audio).toBe('aac');
  expect(Math.abs(r.duration - 9)).toBeLessThan(0.4);
});

test('reorders clips', async ({ page }) => {
  await merge(page, ['clip-h264-aac.mp4', 'clip-vp9-opus.webm']);
  await page.getByRole('button', { name: 'Move up: clip-vp9-opus.webm' }).click();
  await expect(page.getByTestId('clip-list').locator('li').first()).toContainText('clip-vp9-opus.webm');
});

test('in a browser without fast mode, compatibility mode joins them (silence for the silent clip)', async ({ page }) => {
  test.setTimeout(400_000);
  const CORE = path.join(__dirname, '..', '..', 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  await page.route('**/models/ffmpeg/*', r => r.fulfill({ path: path.join(CORE, new URL(r.request().url()).pathname.split('/').pop()!) }));
  await page.addInitScript(() => { for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder']) delete (window as unknown as Record<string, unknown>)[k]; });
  await merge(page, ['clip-h264-aac.mp4', 'clip-noaudio.mp4']);
  const r = await result(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Compatibility mode — slower in this browser');
  expect(r.audio).toBe('aac');
  expect(Math.abs(r.duration - 6)).toBeLessThan(0.4);
});
