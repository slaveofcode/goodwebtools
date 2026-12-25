import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Input, BlobSource, ALL_FORMATS } from 'mediabunny';
import { waitForHydration } from '../hydration';

// Merge Audio: same-settings MP3s are joined frame by frame; anything else is
// decoded, joined (gap / crossfade) and encoded to MP3, M4A or WAV.
const FIX = path.join(__dirname, '..', 'fixtures', 'media');

async function load(page: Page, files: string[], url = '/tools/audio-merge/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  await waitForHydration(page.locator('input[type="file"]'));
  await page.locator('input[type="file"]').setInputFiles(files.map(f => path.join(FIX, f)));
  await expect(page.getByTestId('track-list').locator('li')).toHaveCount(files.length, { timeout: 20_000 });
}

async function result(page: Page, timeout = 120_000) {
  await page.getByRole('button', { name: 'Merge audio' }).click();
  await expect(page.getByRole('button', { name: 'Download', exact: true })).toBeVisible({ timeout });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download', exact: true }).click()]);
  const bytes = fs.readFileSync(await dl.path());
  const input = new Input({ source: new BlobSource(new Blob([bytes])), formats: ALL_FORMATS });
  const track = await input.getPrimaryAudioTrack();
  return { name: dl.suggestedFilename(), bytes, duration: await input.computeDuration(), codec: await track?.getCodec(), channels: await track?.getNumberOfChannels() };
}

test('joins same-settings MP3s without re-encoding', async ({ page }) => {
  test.setTimeout(90_000);
  await load(page, ['tone-a.mp3', 'tone-b.mp3']);
  await expect(page.getByTestId('merge-mode')).toContainText('joined without re-encoding');
  await expect(page.getByTestId('total-duration')).toContainText('0:03');
  const r = await result(page);
  expect(r.name).toBe('tone-a-merged.mp3');
  expect(r.codec).toBe('mp3');
  expect(Math.abs(r.duration - 3.08)).toBeLessThan(0.15);
  // frames are copied: the result is about the size of both files without their tags
  const size = fs.statSync(path.join(FIX, 'tone-a.mp3')).size + fs.statSync(path.join(FIX, 'tone-b.mp3')).size;
  expect(r.bytes.length).toBeLessThan(size);
  expect(r.bytes.length).toBeGreaterThan(size * 0.8);
});

test('crossfades mixed formats into one M4A', async ({ page }) => {
  test.setTimeout(150_000);
  await load(page, ['tone.wav', 'tagged.flac', 'tagged.m4a']);
  await page.getByRole('button', { name: 'Crossfade' }).click();
  await page.getByLabel('Seconds').fill('1');
  await page.getByRole('button', { name: 'M4A', exact: true }).click();
  await expect(page.getByTestId('merge-mode')).toContainText('encoded again');
  await expect(page.getByTestId('total-duration')).toContainText('0:05');
  const r = await result(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.name).toBe('tone-merged.m4a');
  expect(r.codec).toBe('aac');
  expect(r.channels).toBe(2);
  expect(Math.abs(r.duration - 5)).toBeLessThan(0.2);
});

test('puts a silence gap between tracks in a WAV', async ({ page }) => {
  test.setTimeout(120_000);
  await load(page, ['tone.wav', 'tone-a.mp3']);
  await page.getByRole('button', { name: 'Silence gap' }).click();
  await page.getByLabel('Seconds').fill('1');
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  const r = await result(page);
  expect(r.name).toBe('tone-merged.wav');
  expect(r.codec).toMatch(/^pcm-/);
  expect(Math.abs(r.duration - 6.04)).toBeLessThan(0.15);
});

test('reorders tracks with the buttons and by dragging', async ({ page }) => {
  await load(page, ['tone-a.mp3', 'tone-b.mp3', 'tone.wav']);
  const items = page.getByTestId('track-list').locator('li');
  await page.getByRole('button', { name: 'Move up: tone-b.mp3' }).click();
  await expect(items.first()).toContainText('tone-b.mp3');
  await items.nth(2).dragTo(items.first());
  await expect(items.first()).toContainText('tone.wav');
  await expect(page.getByTestId('merge-mode')).toContainText('encoded again');
});

test('in a browser without fast mode, compatibility mode merges to MP3', async ({ page }) => {
  test.setTimeout(300_000);
  const CORE = path.join(__dirname, '..', '..', 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  await page.route('**/models/ffmpeg/*', r => r.fulfill({ path: path.join(CORE, new URL(r.request().url()).pathname.split('/').pop()!) }));
  await page.addInitScript(() => { for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder']) delete (window as unknown as Record<string, unknown>)[k]; });
  await load(page, ['tone.wav', 'tagged.flac']);
  await page.getByRole('button', { name: 'Crossfade' }).click();
  await page.getByLabel('Seconds').fill('1');
  const r = await result(page, 240_000);
  await expect(page.getByTestId('engine-line')).toHaveText('Compatibility mode — slower in this browser');
  expect(r.codec).toBe('mp3');
  expect(Math.abs(r.duration - 4)).toBeLessThan(0.2);
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await load(page, ['tone-a.mp3', 'tone-b.mp3'], '/id/tools/audio-merge/');
  await expect(page.getByTestId('merge-mode')).toContainText('tanpa encode ulang');
  await expect(page.getByRole('button', { name: 'Gabungkan audio' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jeda hening' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Gabung Audio');
});
