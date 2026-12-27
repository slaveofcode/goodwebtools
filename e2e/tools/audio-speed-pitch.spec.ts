import { test, expect } from '@playwright/test';
import { downloadMedia, forceCompatibilityMode, openWithFile, pitchOf, readWav, wavOf } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Change Audio Speed & Pitch: a 440 Hz tone in, measured length and frequency out.
const url = '/tools/audio-speed-pitch/';
const a440 = { name: 'a.wav', mimeType: 'audio/wav', buffer: wavOf(3, t => 0.4 * Math.sin(2 * Math.PI * 440 * t)) };

test('raises the pitch an octave and keeps the length', async ({ page }) => {
  await openWithFile(page, url, a440);
  await expect(page.getByRole('button', { name: 'Save audio' })).toBeDisabled();
  await page.getByRole('slider', { name: 'Pitch' }).fill('12');
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  await page.getByRole('button', { name: 'Save audio' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('a+12st.wav');
  const w = readWav(r.file);
  expect(Math.abs(w.data.length / w.rate - 3)).toBeLessThan(0.01);
  expect(Math.abs(pitchOf(w.data, w.rate) - 880)).toBeLessThan(9);
});

test('slows down without changing the pitch', async ({ page }) => {
  await openWithFile(page, url, a440);
  await page.getByRole('button', { name: '0.5×' }).click();
  await expect(page.getByTestId('new-length')).toHaveText('0:06.00');
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  await page.getByRole('button', { name: 'Save audio' }).click();
  const w = readWav((await downloadMedia(page)).file);
  expect(Math.abs(w.data.length / w.rate - 6)).toBeLessThan(0.01);
  expect(Math.abs(pitchOf(w.data, w.rate) - 440)).toBeLessThan(5);
});

test('the live preview plays at the chosen speed; MP3 takes the sound of a video', async ({ page }) => {
  await openWithFile(page, url, 'clip-h264-aac.mp4');
  await page.getByRole('button', { name: 'One semitone lower' }).click();
  await page.getByRole('button', { name: '1.5×' }).click();
  await expect(page.getByTestId('pitch-value')).toHaveText('−1');
  const player = page.getByLabel('Preview');
  await player.evaluate(a => (a as HTMLAudioElement).play());
  expect(await player.evaluate(a => (a as HTMLAudioElement).playbackRate)).toBe(1.5);
  await expect.poll(() => player.evaluate(a => (a as HTMLAudioElement).currentTime)).toBeGreaterThan(0.3);
  await page.getByRole('button', { name: 'Save audio' }).click();
  const r = await downloadMedia(page);
  expect(r.name).toBe('clip-h264-aac-1.5x-1st.mp3');
  expect(r.video).toBeNull();
  expect(Math.abs(r.audio!.duration - 2)).toBeLessThan(0.12);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('tempo-value')).toHaveText('1×');
});

test('compatibility mode gives the same length and pitch', async ({ page }) => {
  test.setTimeout(240_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, url, a440);
  await page.getByRole('slider', { name: 'Pitch' }).fill('-12');
  await page.getByRole('button', { name: '1.5×' }).click();
  await page.getByRole('button', { name: 'WAV', exact: true }).click();
  await page.getByRole('button', { name: 'Save audio' }).click();
  const w = readWav((await downloadMedia(page, 200_000)).file);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(Math.abs(w.data.length / w.rate - 2)).toBeLessThan(0.1);
  expect(Math.abs(pitchOf(w.data, w.rate) - 220)).toBeLessThan(5);
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/audio-speed-pitch/', a440);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ubah Kecepatan & Nada Audio');
  await page.getByRole('slider', { name: 'Nada' }).fill('2.5');
  await expect(page.getByTestId('pitch-value')).toHaveText('+2,5');
  await expect(page.getByRole('button', { name: 'Simpan audio' })).toBeEnabled();
});
