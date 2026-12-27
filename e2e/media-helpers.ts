import { expect, type Page } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Input, BlobSource, ALL_FORMATS } from 'mediabunny';
import { waitForHydration } from './hydration';

export const MEDIA_FIX = path.join(__dirname, 'fixtures', 'media');

/** Open a media tool and give it a file once React listens. */
export async function openWithFile(page: Page, url: string, file: string | { name: string; mimeType: string; buffer: Buffer }) {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  const input = page.locator('main input[type="file"]').first();
  await waitForHydration(input);
  await input.setInputFiles(typeof file === 'string' ? path.join(MEDIA_FIX, file) : file);
}

/** Serve ffmpeg.wasm from node_modules and hide WebCodecs, so a job runs in compatibility mode. */
export async function forceCompatibilityMode(page: Page) {
  const core = path.join(__dirname, '..', 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  await page.route('**/models/ffmpeg/*', r => r.fulfill({ path: path.join(core, new URL(r.request().url()).pathname.split('/').pop()!) }));
  await page.addInitScript(() => { for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder']) delete (window as unknown as Record<string, unknown>)[k]; });
}

/** Press Download and read the file back. */
export async function downloadMedia(page: Page, timeout = 120_000) {
  const button = page.getByTestId('job-result').getByRole('button', { name: /^(Download|Unduh)$/ });
  await expect(button).toBeVisible({ timeout });
  const [dl] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const file = await dl.path();
  const input = new Input({ source: new BlobSource(new Blob([fs.readFileSync(file)])), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack();
  const audio = await input.getPrimaryAudioTrack();
  return {
    name: dl.suggestedFilename(), file, duration: await input.computeDuration(),
    video: video && { codec: await video.getCodec(), width: await video.getDisplayWidth(), height: await video.getDisplayHeight(), duration: await video.computeDuration(), fps: (await video.computePacketStats()).averagePacketRate },
    audio: audio && { codec: await audio.getCodec(), channels: await audio.getNumberOfChannels(), rate: await audio.getSampleRate(), duration: await audio.computeDuration() },
  };
}

/** A 16-bit mono WAV made from a function of time. */
export function wavOf(seconds: number, f: (t: number) => number, rate = 44_100): Buffer {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f(i / rate))) * 32767), 44 + i * 2);
  return b;
}

/** Samples of a 16-bit PCM WAV, channel 0. */
export function readWav(file: string): { rate: number; data: Float32Array } {
  const b = fs.readFileSync(file);
  const channels = b.readUInt16LE(22), rate = b.readUInt32LE(24);
  let at = 12;
  while (b.toString('latin1', at, at + 4) !== 'data') at += 8 + b.readUInt32LE(at + 4);
  const bytes = Math.min(b.readUInt32LE(at + 4), b.length - at - 8);
  const n = Math.floor(bytes / 2 / channels);
  return { rate, data: Float32Array.from({ length: n }, (_, i) => b.readInt16LE(at + 8 + i * 2 * channels) / 32768) };
}

/** Frequency from zero crossings in the middle of a signal. */
export function pitchOf(x: Float32Array, rate: number): number {
  const a = Math.floor(x.length * 0.25), z = Math.floor(x.length * 0.75);
  let first = -1, last = -1, n = 0;
  for (let i = a + 1; i < z; i++) if (x[i - 1] < 0 && x[i] >= 0) { if (first < 0) first = i; else n++; last = i; }
  return n ? (n * rate) / (last - first) : 0;
}
