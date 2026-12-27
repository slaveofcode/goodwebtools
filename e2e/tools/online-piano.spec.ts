import { test, expect, type Page } from '@playwright/test';
import { readWav } from '../media-helpers';

// Online Piano: keyboard, mouse and several fingers; recordings are saved and their pitch measured.
const url = '/tools/online-piano/';
async function open(page: Page, path = url) {
  // The save dialog can't be driven from a test: use the plain download.
  await page.addInitScript(() => { Reflect.deleteProperty(window, 'showSaveFilePicker'); });
  await page.goto(path);
  await page.waitForFunction(() => { const b = document.querySelector('[data-testid="keyboard"]'); return !!b && Object.keys(b).some(k => k.startsWith('__reactProps')); });
}
/** The repeat length of a sound with many harmonics (80–1000 Hz), as a frequency. */
function periodHz(x: Float32Array, rate: number): number {
  const first = Math.floor(rate / 1000), fit: number[] = [];
  for (let lag = first; lag <= rate / 80; lag++) {
    let s = 0;
    for (let i = 0; i < 8000; i++) s += x[i] * x[i + lag];
    fit.push(s);
  }
  // Two or three periods fit just as well: take the first peak that does.
  const top = Math.max(...fit);
  return rate / (first + fit.findIndex((v, i) => v > 0.95 * top && v >= (fit[i + 1] ?? -Infinity)));
}
const now = (page: Page) => page.getByTestId('now');

test('the computer keyboard plays chords, and sustain rings on', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('range')).toHaveText(/^C3–C[56]$/);
  await page.keyboard.down('z'); await page.keyboard.down('c'); await page.keyboard.down('b');
  await expect(now(page)).toHaveText('Playing: C3 E3 G3');
  await expect(page.getByRole('button', { name: 'E3', exact: true })).toHaveAttribute('data-on', 'true');
  await page.keyboard.up('z'); await page.keyboard.up('c'); await page.keyboard.up('b');
  await expect(now(page)).toHaveText('Press a key');
  await page.keyboard.down('Space');
  await expect(page.getByRole('button', { name: 'Sustain' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.up('Space');
  await expect(page.getByRole('button', { name: 'Sustain' })).toHaveAttribute('aria-pressed', 'false');
});

test('records, replays and saves what was played', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(page.getByText('Recording starts with your first note.')).toBeVisible();
  await page.waitForTimeout(500);
  // N in the C3 octave is A3, 220 Hz.
  await page.keyboard.press('n', { delay: 900 });
  await expect(page.getByText('Recording…')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('song')).toContainText('Notes: 1 · 0:0');
  await page.getByRole('button', { name: 'Play recording' }).click();
  await expect(now(page)).toHaveText('Playing: A3');
  await expect(page.getByRole('button', { name: 'Play recording' })).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save WAV' }).click()]);
  expect(dl.suggestedFilename()).toBe('piano.wav');
  const w = readWav((await dl.path())!);
  const note = w.data.subarray(Math.round(w.rate * 0.1), Math.round(w.rate * 0.8));
  expect(Math.abs(periodHz(note, w.rate) - 220)).toBeLessThan(2);
  // The wait before the first note is not part of it: the sound starts at once.
  expect(w.data.subarray(0, w.rate / 20).reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeGreaterThan(0.05);
  expect(w.data.length / w.rate).toBeLessThan(2.6);
  await page.getByRole('button', { name: 'Delete recording' }).click();
  await expect(page.getByTestId('song')).toHaveCount(0);
});

test('on a phone: one octave, two fingers at once, a slide, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await open(page);
  await expect(page.getByTestId('range')).toHaveText('C4–C5');
  await page.getByTestId('keyboard').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const finger = (type: string, id: number, note: string) => page.evaluate(([type, id, note]) => {
    const b = document.querySelector(`[aria-label="${note}"]`)!.getBoundingClientRect();
    document.querySelector('[data-testid="keyboard"]')!.dispatchEvent(new PointerEvent(type as string, { bubbles: true, pointerId: id as number, pointerType: 'touch', button: 0, clientX: b.left + b.width / 2, clientY: b.bottom - 8 }));
  }, [type, id, note]);
  await finger('pointerdown', 11, 'C4'); await finger('pointerdown', 12, 'E4');
  await expect(now(page)).toHaveText('Playing: C4 E4');
  await finger('pointermove', 12, 'F♯4');
  await expect(now(page)).toHaveText('Playing: C4 F♯4');
  await finger('pointerup', 11, 'C4'); await finger('pointerup', 12, 'F♯4');
  await expect(now(page)).toHaveText('Press a key');
  await page.getByRole('button', { name: 'Octave higher' }).click();
  await expect(page.getByRole('button', { name: 'C6', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('Indonesian page plays with the mouse and shows Do Re Mi', async ({ page }) => {
  await open(page, '/id/tools/online-piano/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Piano Online');
  await page.getByRole('button', { name: 'Do Re Mi' }).click();
  const g = page.getByRole('button', { name: 'G4', exact: true });
  await g.scrollIntoViewIfNeeded();
  const b = (await g.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 10);
  await page.mouse.down();
  await expect(now(page)).toHaveText('Berbunyi: Sol');
  await page.mouse.up();
  await expect(now(page)).toHaveText('Tekan salah satu tuts');
});
