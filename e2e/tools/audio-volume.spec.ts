import { test, expect } from '@playwright/test';
import { downloadMedia, forceCompatibilityMode, openWithFile, readWav, wavOf } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Volume Booster & Normalizer: files with a known level in, measured level out.
const tone = (seconds: number, amp: number) => ({ name: 'quiet.wav', mimeType: 'audio/wav', buffer: wavOf(seconds, t => amp * Math.sin(2 * Math.PI * 1000 * t)) });
const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const url = '/tools/audio-volume/';

test('boosts a quiet WAV by exactly 12 dB', async ({ page }) => {
  await openWithFile(page, url, tone(2, 0.05));
  // 0.05 is -26 dBFS; one channel at 1 kHz reads 3 LU lower.
  await expect(page.getByTestId('loudness-now')).toContainText('−29.0 LUFS, peak −26.0 dB');
  await page.getByLabel('Change').fill('12');
  await expect(page.getByTestId('boost-value')).toHaveText('+12.0 dB (398%)');
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  await page.getByRole('button', { name: 'Save the result' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('quiet-louder.wav');
  const w = readWav(r.file);
  expect(peakOf(w.data)).toBeCloseTo(0.05 * 3.981, 2);
  expect(w.data.length / w.rate).toBeCloseTo(2, 3);
});

test('a huge boost stays under the ceiling', async ({ page }) => {
  await openWithFile(page, url, tone(2, 0.5));
  await page.getByLabel('Change').fill('30');
  await expect(page.getByText('held back by the limiter')).toBeVisible();
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  await page.getByRole('button', { name: 'Save the result' }).click();
  const p = peakOf(readWav((await downloadMedia(page)).file).data);
  expect(p).toBeLessThan(0.892);
  expect(p).toBeGreaterThan(0.85);
});

test('normalizes to −14 LUFS as an MP3, and the preview plays', async ({ page }) => {
  await openWithFile(page, url, tone(3, 0.05));
  await page.getByRole('button', { name: 'Normalize' }).click();
  await expect(page.getByTestId('loudness-after')).toContainText('−14.0 LUFS (+15.0 dB)');
  await page.getByLabel('Preview').evaluate(a => (a as HTMLAudioElement).play());
  await expect.poll(() => page.getByLabel('Preview').evaluate(a => (a as HTMLAudioElement).currentTime)).toBeGreaterThan(0.3);
  await page.getByRole('button', { name: 'Save the result' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('quiet-normalized.mp3');
  expect(r.audio!.codec).toBe('mp3');
});

test('a video keeps its picture untouched', async ({ page }) => {
  await openWithFile(page, url, 'clip-h264-aac.mp4');
  await expect(page.getByText('The picture is copied as it is')).toBeVisible();
  await expect(page.getByTestId('loudness-now')).toBeVisible();
  await page.getByRole('button', { name: 'Save the result' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('clip-h264-aac-louder.mp4');
  expect(r.video).toMatchObject({ codec: 'avc', width: 640, height: 360 });
  expect(Math.abs(r.audio!.duration - 3)).toBeLessThan(0.1);
});

test('says so for silence and for a video without sound', async ({ page }) => {
  await openWithFile(page, url, tone(1, 0));
  await expect(page.getByText('This file is silent')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save the result' })).toBeDisabled();
  await page.getByRole('button', { name: 'Choose another file' }).click();
  await page.locator('main input[type="file"]').first().setInputFiles('e2e/fixtures/media/clip-noaudio.mp4');
  await expect(page.getByText('This file has no sound.')).toBeVisible();
});

test('compatibility mode boosts too', async ({ page }) => {
  test.setTimeout(240_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, url, tone(2, 0.05));
  await page.getByRole('button', { name: 'M4A', exact: true }).click();
  await page.getByRole('button', { name: 'Save the result' }).click();
  const r = await downloadMedia(page, 200_000);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(r.audio!.codec).toBe('aac');
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/audio-volume/', tone(1, 0.05));
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Perbesar Volume Audio');
  await expect(page.getByTestId('loudness-now')).toContainText('−29,0 LUFS');
  await expect(page.getByRole('button', { name: 'Simpan hasilnya' })).toBeEnabled();
});
