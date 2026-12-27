import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { downloadMedia, forceCompatibilityMode, openWithFile } from '../media-helpers';

test.describe.configure({ timeout: 90_000 }); // encoding on a busy CI runner takes a while

// Add Subtitles to Video: the text must really be in the picture, at the right time.
const SRT = '1\n00:00:01,000 --> 00:00:02,000\n<i>Selamat</i> pagi\n';

/** Share of pure-white pixels in the lower part of a saved video's frame at each time. */
async function whiteAt(page: Page, file: string, times: number[]): Promise<number[]> {
  const b64 = fs.readFileSync(file).toString('base64');
  return page.evaluate(async ([data, ts]) => {
    const v = document.createElement('video');
    v.muted = true;
    v.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(data as string), c => c.charCodeAt(0))], { type: 'video/mp4' }));
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; });
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d')!;
    const out: number[] = [];
    for (const t of ts as number[]) {
      v.currentTime = t;
      await new Promise(r => { v.onseeked = r; });
      g.drawImage(v, 0, 0);
      const y = Math.round(c.height * 0.8), d = g.getImageData(0, y, c.width, c.height - y).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) n++;
      out.push(n / (d.length / 4));
    }
    return out;
  }, [b64, times] as const);
}

async function loadSrt(page: Page, label = 'Load .srt / .vtt') {
  await page.getByLabel(label).setInputFiles({ name: 'a.srt', mimeType: 'application/x-subrip', buffer: Buffer.from(SRT) });
}

test('burns an SRT line in only while it should show', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-subtitle/', 'clip-h264-aac.mp4');
  await loadSrt(page);
  await expect(page.getByTestId('cue-count')).toHaveText('(1 line)');
  await page.getByLabel('Size').fill('12');
  await expect(page.getByRole('button', { name: 'Burn in subtitles' })).toBeEnabled();
  await page.getByRole('button', { name: 'Burn in subtitles' }).click();
  const r = await downloadMedia(page);
  await expect(page.getByTestId('engine-line')).toHaveText('Fast mode (hardware)');
  expect(r.name).toBe('clip-h264-aac-subtitled.mp4');
  expect(r.video).toMatchObject({ codec: 'avc', width: 640, height: 360 });
  expect(r.audio!.codec).toBe('aac');
  expect(Math.abs(r.duration - 3)).toBeLessThan(0.1);
  const [before, during, after] = await whiteAt(page, r.file, [0.5, 1.5, 2.5]);
  expect(during).toBeGreaterThan(before + 0.01);
  expect(during).toBeGreaterThan(after + 0.01);
});

test('typed lines appear in the live preview, survive a reload, and can be removed', async ({ page }) => {
  await openWithFile(page, '/tools/video-subtitle/', 'clip-h264-aac.mp4');
  await expect(page.getByTestId('overlay-canvas')).toBeVisible();
  const inked = () => page.getByTestId('overlay-canvas').evaluate(c => { const k = c as HTMLCanvasElement; return k.getContext('2d')!.getImageData(0, 0, k.width, k.height).data.some((v, i) => i % 4 === 3 && v > 0); });
  expect(await inked()).toBe(false);
  await page.getByRole('button', { name: 'Add a line at this moment' }).click();
  await expect(page.getByLabel('Text 1')).toBeFocused();
  await page.keyboard.type('Halo');
  await expect.poll(inked).toBe(true);
  await page.getByLabel('Start 1').fill('0:01,5');
  await page.getByLabel('Start 1').press('Enter');
  await expect(page.getByLabel('Start 1')).toHaveValue('0:01.5');
  await expect.poll(inked).toBe(false); // the preview stands at 0:00
  await page.getByLabel('Start 1').fill('soon');
  await page.getByLabel('Start 1').press('Enter');
  await expect(page.getByLabel('Start 1')).toHaveValue('0:01.5');
  await page.reload();
  await expect(page.getByLabel('Text 1')).toHaveValue('Halo', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Remove 1' }).click();
  await expect(page.getByTestId('cue-list')).toHaveCount(0);
});

test('says so when the text holds no subtitles', async ({ page }) => {
  await openWithFile(page, '/tools/video-subtitle/', 'clip-h264-aac.mp4');
  await page.getByRole('button', { name: 'Paste subtitles' }).click();
  await page.getByLabel('Paste SRT or VTT text here').fill('just some words');
  await page.getByRole('button', { name: 'Use this text' }).click();
  await expect(page.getByText('No subtitles were found')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Burn in subtitles' })).toBeDisabled();
});

test('a phone’s sideways recording stays upright', async ({ page }) => {
  test.setTimeout(150_000);
  await openWithFile(page, '/tools/video-subtitle/', 'clip-portrait.mp4');
  await loadSrt(page);
  await page.getByRole('button', { name: 'Burn in subtitles' }).click();
  const r = await downloadMedia(page);
  expect(r.video).toMatchObject({ width: 360, height: 640 });
});

test('an AVI goes through compatibility mode with a still preview', async ({ page }) => {
  test.setTimeout(300_000);
  await forceCompatibilityMode(page);
  await openWithFile(page, '/tools/video-subtitle/', 'clip.avi');
  await expect(page.getByText('the preview is a still picture')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('overlay-canvas')).toBeVisible({ timeout: 60_000 });
  await loadSrt(page);
  await page.getByLabel('Size').fill('12');
  await page.getByRole('button', { name: 'Burn in subtitles' }).click();
  const r = await downloadMedia(page, 240_000);
  await expect(page.getByTestId('engine-line')).toContainText('Compatibility mode');
  expect(r.audio!.codec).toBe('aac');
  const [before, during, after] = await whiteAt(page, r.file, [0.5, 1.5, 2.5]);
  expect(during).toBeGreaterThan(before + 0.01);
  expect(during).toBeGreaterThan(after + 0.01);
});

test('Indonesian page reads in Bahasa', async ({ page }) => {
  await openWithFile(page, '/id/tools/video-subtitle/', 'clip-h264-aac.mp4');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tambah Subtitle ke Video');
  await expect(page.getByRole('button', { name: 'Tempelkan subtitle' })).toBeVisible();
  await loadSrt(page, 'Muat .srt / .vtt');
  await expect(page.getByTestId('cue-count')).toHaveText('(1 baris)');
});
