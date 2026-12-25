import { test, expect, type Page, type Browser } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
import { Input, BlobSource, ALL_FORMATS } from 'mediabunny';
import { waitForHydration } from '../hydration';

// Photo to Video: photos (fit / crossfade / size preset) + optional music → H.264/AAC MP4.
const FIX = path.join(__dirname, '..', 'fixtures', 'media');

/** A solid-colour PNG of the given size, written to the test's output folder. */
async function png(browser: Browser, file: string, w: number, h: number, color: string) {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await p.setContent(`<body style="margin:0;background:${color}"></body>`);
  fs.writeFileSync(file, await p.screenshot());
  await p.close();
  return file;
}

async function load(page: Page, files: string[], url = '/tools/photo-slideshow/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  await waitForHydration(page.locator('input[type="file"]').first());
  await page.locator('input[type="file"]').first().setInputFiles(files);
  await expect(page.getByTestId('photo-list').locator('li')).toHaveCount(files.length);
}

async function make(page: Page) {
  await page.getByRole('button', { name: 'Make video' }).click();
  const btn = page.getByRole('button', { name: 'Download MP4' });
  await expect(btn).toBeVisible({ timeout: 150_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  const input = new Input({ source: new BlobSource(new Blob([fs.readFileSync(await dl.path())])), formats: ALL_FORMATS });
  const v = await input.getPrimaryVideoTrack();
  const a = await input.getPrimaryAudioTrack();
  return { name: dl.suggestedFilename(), duration: await input.computeDuration(), codec: await v?.getCodec(), w: await v?.getDisplayWidth(), h: await v?.getDisplayHeight(), audio: a ? await a.getCodec() : null };
}

/** RGB at (x, y) of the preview video at time `t`. */
function pixel(page: Page, t: number, x: number, y: number) {
  return page.getByLabel('Slideshow video').evaluate(async (el: HTMLVideoElement, [t, x, y]) => {
    await new Promise<void>(res => { el.onseeked = () => res(); el.currentTime = t; });
    const c = document.createElement('canvas');
    c.width = el.videoWidth; c.height = el.videoHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(el, 0, 0);
    return Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
  }, [t, x, y]);
}

test('makes a square crossfade slideshow with blurred backgrounds', async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const red = await png(browser, info.outputPath('red.png'), 800, 400, '#e00000');
  const blue = await png(browser, info.outputPath('blue.png'), 300, 600, '#0000e0');
  const green = await png(browser, info.outputPath('green.png'), 500, 500, '#00c000');
  await load(page, [red, blue, green]);
  await page.getByLabel('Seconds per photo').fill('1');
  await page.getByRole('button', { name: 'Apply to all' }).click();
  await page.getByRole('button', { name: /1080×1080 Square/ }).click();
  await expect(page.getByTestId('video-length')).toContainText('0:02'); // 3 × 1 s − 2 × 0.5 s crossfade
  const r = await make(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.name).toBe('red-slideshow.mp4');
  expect(r.codec).toBe('avc');
  expect([r.w, r.h]).toEqual([1080, 1080]);
  expect(r.audio).toBeNull();
  expect(Math.abs(r.duration - 2)).toBeLessThan(0.15);

  const [cr, cg, cb] = await pixel(page, 0.2, 540, 540);
  expect(cr).toBeGreaterThan(180); expect(cg).toBeLessThan(60); expect(cb).toBeLessThan(60);
  // above the contained landscape photo: its blurred, darkened copy (reddish, not black)
  const [tr, tg] = await pixel(page, 0.2, 540, 40);
  expect(tr).toBeGreaterThan(90); expect(tr).toBeLessThan(220); expect(tg).toBeLessThan(60);
  const [, gg] = await pixel(page, 1.9, 540, 540);
  expect(gg).toBeGreaterThan(150);
});

test('adds background music to a vertical Story video', async ({ page, browser }, info) => {
  test.setTimeout(180_000);
  const red = await png(browser, info.outputPath('red.png'), 400, 300, '#e00000');
  const blue = await png(browser, info.outputPath('blue.png'), 400, 300, '#0000e0');
  await load(page, [red, blue]);
  await page.getByLabel('Seconds: red.png').fill('1');
  await page.getByLabel('Seconds: blue.png').fill('1.5');
  await page.getByRole('button', { name: 'None', exact: true }).click();
  await page.getByRole('button', { name: 'Fill the frame (crop)' }).click();
  await page.getByTestId('music-input').setInputFiles(path.join(FIX, 'tone.wav'));
  await expect(page.getByTestId('music-name')).toHaveText('tone.wav');
  const r = await make(page);
  expect([r.w, r.h]).toEqual([1080, 1920]);
  expect(r.audio).toBe('aac');
  expect(Math.abs(r.duration - 2.5)).toBeLessThan(0.15);
  // cover: the photo fills the frame edge to edge
  const [er] = await pixel(page, 0.3, 5, 960);
  expect(er).toBeGreaterThan(180);
});

test('reorders photos', async ({ page, browser }, info) => {
  const a = await png(browser, info.outputPath('a.png'), 100, 100, '#e00000');
  const b = await png(browser, info.outputPath('b.png'), 100, 100, '#0000e0');
  await load(page, [a, b]);
  await page.getByRole('button', { name: 'Move up: b.png' }).click();
  await expect(page.getByTestId('photo-list').locator('li').first()).toContainText('b.png');
  await page.getByRole('button', { name: 'Remove: a.png' }).click();
  await expect(page.getByTestId('photo-list').locator('li')).toHaveCount(1);
});

test('in a browser without fast mode, compatibility mode makes the MP4', async ({ page, browser }, info) => {
  test.setTimeout(400_000);
  const CORE = path.join(__dirname, '..', '..', 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
  await page.route('**/models/ffmpeg/*', r => r.fulfill({ path: path.join(CORE, new URL(r.request().url()).pathname.split('/').pop()!) }));
  await page.addInitScript(() => { for (const k of ['VideoDecoder', 'VideoEncoder', 'AudioDecoder', 'AudioEncoder']) delete (window as unknown as Record<string, unknown>)[k]; });
  const red = await png(browser, info.outputPath('red.png'), 400, 300, '#e00000');
  const blue = await png(browser, info.outputPath('blue.png'), 300, 400, '#0000e0');
  await load(page, [red, blue]);
  await page.getByLabel('Seconds per photo').fill('1');
  await page.getByRole('button', { name: 'Apply to all' }).click();
  await page.getByRole('button', { name: /1080×1080 Square/ }).click();
  await page.getByTestId('music-input').setInputFiles(path.join(FIX, 'tone.wav'));
  const r = await make(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Compatibility mode — slower in this browser');
  expect(r.codec).toBe('avc');
  expect(r.audio).toBe('aac');
  expect(Math.abs(r.duration - 1.5)).toBeLessThan(0.2);
});

test('Indonesian page reads in Bahasa', async ({ page, browser }, info) => {
  const a = await png(browser, info.outputPath('a.png'), 100, 100, '#e00000');
  await load(page, [a], '/id/tools/photo-slideshow/');
  await expect(page.getByRole('button', { name: 'Buat video' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Foto utuh, latar diburamkan' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Foto Jadi Video');
});
