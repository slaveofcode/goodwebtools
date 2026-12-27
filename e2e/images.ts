import { expect, type Download, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForHydration } from './hydration';

/** Make a picture inside the browser. `draw` is the body of a function (ctx, w, h). */
export async function makeImage(page: Page, w: number, h: number, draw: string, type = 'image/png'): Promise<Buffer> {
  const b64 = await page.evaluate(async ({ w, h, draw, type }) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    new Function('ctx', 'w', 'h', draw)(c.getContext('2d'), w, h);
    return c.toDataURL(type, 0.95).split(',')[1];
  }, { w, h, draw, type });
  return Buffer.from(b64, 'base64');
}

/** The picture's four quarters are red, green / blue, yellow. */
export const QUARTERS = `
  ctx.fillStyle = '#f00'; ctx.fillRect(0, 0, w / 2, h / 2); ctx.fillStyle = '#0f0'; ctx.fillRect(w / 2, 0, w / 2, h / 2);
  ctx.fillStyle = '#00f'; ctx.fillRect(0, h / 2, w / 2, h / 2); ctx.fillStyle = '#ff0'; ctx.fillRect(w / 2, h / 2, w / 2, h / 2);`;

/** Write the camera's "turn me" note (EXIF orientation 1–8) into a JPEG. */
export function withOrientation(jpeg: Buffer, orientation: number): Buffer {
  const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body, jpeg.subarray(2)]);
}

export interface Pixels { width: number; height: number; at(x: number, y: number): [number, number, number, number] }
/** Decode a picture without applying any orientation note, so stored pixels are what is checked. */
export async function pixels(page: Page, data: Buffer, type = 'image/png'): Promise<Pixels> {
  const r = await page.evaluate(async ({ b64, type }) => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type }));
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let s = '';
    for (let i = 0; i < d.length; i += 8192) s += String.fromCharCode(...d.subarray(i, i + 8192));
    return { width: c.width, height: c.height, data: btoa(s) };
  }, { b64: data.toString('base64'), type });
  const px = Buffer.from(r.data, 'base64');
  return { width: r.width, height: r.height, at: (x, y) => { const o = (Math.floor(y) * r.width + Math.floor(x)) * 4; return [px[o], px[o + 1], px[o + 2], px[o + 3]]; } };
}
/** A readable name for a strong colour. */
export function colorName([r, g, b, a]: number[]): string {
  if (a < 30) return 'clear';
  const k = `${+(r > 128)}${+(g > 128)}${+(b > 128)}`;
  return ({ '100': 'red', '010': 'green', '001': 'blue', '110': 'yellow', '111': 'white', '000': 'black' } as Record<string, string>)[k] ?? k;
}

/** Open a tool page that takes files, ready to be given one. */
export async function openTool(page: Page, url: string, input = '#file-input') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  await waitForHydration(page.locator(input));
}
export async function saved(page: Page, button: string | RegExp): Promise<{ name: string; data: Buffer; download: Download }> {
  const b = page.getByRole('button', { name: button });
  await expect(b).toBeEnabled({ timeout: 30_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), b.click()]);
  return { name: download.suggestedFilename(), data: readFileSync(await download.path()), download };
}
/** No sideways scrolling on a phone. */
export const fitsPhone = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
