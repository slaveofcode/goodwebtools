import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Sound level from a made-up microphone: a steady 1 kHz tone.
async function open(page: Page, path = '/tools/decibel-meter/', start = 'Start measuring', amplitude = 0.1) {
  await page.addInitScript(amp => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext(), osc = ctx.createOscillator(), gain = ctx.createGain(), out = ctx.createMediaStreamDestination();
      osc.frequency.value = 1000;
      gain.gain.value = amp;
      osc.connect(gain).connect(out);
      osc.start();
      return out.stream;
    };
  }, amplitude);
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: start }));
}

test('a known tone gives the right level, and the correction moves it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start measuring' }).click();
  // Amplitude 0.1 is −23.01 dBFS RMS, so 112.35 − 23.01 = 89.3 dBA.
  await expect(page.getByTestId('now')).toHaveText('89 dBA', { timeout: 10_000 });
  await expect(page.getByTestId('stats')).toContainText(/Average8[89]/);
  // 8 h ÷ 2^((89.3 − 85) / 3) is just under 3 hours.
  await expect(page.getByTestId('limit')).toContainText(/no more than (2\.9|3|3\.0|3\.1) hours/, { timeout: 10_000 });
  await page.getByLabel('Correction').fill('-30');
  await expect(page.getByTestId('now')).toHaveText('59 dBA');
  await expect(page.getByText('Adjusted by -30 dB')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.reload();
  await expect(page.getByLabel('Correction')).toHaveValue('-30');
});

test('a refused microphone is explained', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await page.getByRole('button', { name: 'Start measuring' }).click();
  await expect(page.getByRole('alert')).toContainText('microphone was refused');
});

test('the Indonesian page notices a muted microphone', async ({ page }) => {
  await open(page, '/id/tools/decibel-meter/', 'Mulai mengukur', 0);
  await page.getByRole('button', { name: 'Mulai mengukur' }).click();
  await expect(page.getByRole('alert')).toContainText('tidak mengirim suara sama sekali', { timeout: 10_000 });
});
