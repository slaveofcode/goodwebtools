import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// ESP32 / ESP8266 Flasher UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__)
// and a stubbed navigator.serial. Real esptool on the real kernel is out of CI's reach
// (it needs a board); the argument builder is unit-tested.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number };

async function open(page: Page, rules: Rule[], opts: { serial?: boolean; cancelPicker?: boolean; path?: string } = {}) {
  const { serial = true, cancelPicker = false, path = '/tools/esp-flasher/' } = opts;
  await page.addInitScript(({ r, serial, cancelPicker }) => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = r;
    if (serial) {
      const port = Object.assign(new EventTarget(), { getInfo: () => ({ usbVendorId: 0x303a, usbProductId: 0x1001 }) });
      Object.defineProperty(navigator, 'serial', {
        configurable: true,
        value: Object.assign(new EventTarget(), {
          requestPort: async () => { if (cancelPicker) throw new DOMException('No port selected', 'NotFoundError'); return port; },
          getPorts: async () => [],
        }),
      });
    } else {
      try { delete (navigator as unknown as { serial?: unknown }).serial; } catch { /* ignore */ }
      Object.defineProperty(navigator, 'serial', { configurable: true, value: undefined });
    }
  }, { r: rules, serial, cancelPicker });
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  // Server-rendered: a click on Connect before hydration does nothing.
  await waitForHydration(page.getByRole('button', { name: /Connect board|Hubungkan board/ }));
}

const bin = (name: string, n = 8) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(n, 1) });
const connect = async (page: Page) => {
  await page.getByRole('button', { name: 'Connect board' }).click();
  await expect(page.getByTestId('esp-conn')).toHaveText('Board connected.');
};

test('reads the chip after connecting and shows the live log', async ({ page }) => {
  await open(page, [{ match: '^esptool --port /dev/ttyACM0 --baud 115200 chip-id$', stdout: 'esptool v5.7.0\nConnected to ESP32 on /dev/ttyACM0:\nChip type:          ESP32-D0WD-V3 (revision v3.1)\n' }]);
  await expect(page.getByRole('button', { name: 'Read chip info' })).toBeDisabled();
  await connect(page);
  await page.getByRole('button', { name: 'Read chip info' }).click();
  await expect(page.getByTestId('esp-status')).toHaveText('Detected chip: ESP32-D0WD-V3 (revision v3.1)');
  await expect(page.getByTestId('esp-log')).toContainText('Connected to ESP32');
});

test('flashes two files at their offsets and the chosen baud rate', async ({ page }) => {
  await open(page, [{ match: '^esptool --port /dev/ttyACM0 --baud 460800 write-flash 0x1000 boot\\.bin 0x10000 app\\.bin$', stdout: 'Writing at 0x00010000... (100 %)\nHard resetting via RTS pin...\n' }]);
  await connect(page);
  await page.locator('input[type=file]').setInputFiles([bin('boot.bin'), bin('app.bin')]);
  await expect(page.getByTestId('esp-image')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Flash firmware' })).toBeDisabled();
  await page.getByLabel('Baud rate').selectOption('460800');
  await page.getByLabel('Flash offset boot.bin').fill('0x1000');
  await page.getByLabel('Flash offset app.bin').fill('0x10000');
  await page.getByRole('button', { name: 'Flash firmware' }).click();
  await expect(page.getByTestId('esp-status')).toHaveText('Flashing finished.');
  await expect(page.getByTestId('esp-log')).toContainText('Hard resetting');
});

test('a single image defaults to 0x0; a bad offset blocks flashing', async ({ page }) => {
  await open(page, [{ match: '^esptool .* write-flash 0x0 fw\\.bin$', stdout: 'ok\n' }]);
  await connect(page);
  await page.locator('input[type=file]').setInputFiles(bin('fw.bin'));
  await expect(page.getByLabel('Flash offset fw.bin')).toHaveValue('0x0');
  await page.getByLabel('Flash offset fw.bin').fill('1000');
  await expect(page.getByRole('button', { name: 'Flash firmware' })).toBeDisabled();
  await expect(page.getByText('Each file needs an offset in hex')).toBeVisible();
  await page.getByLabel('Flash offset fw.bin').fill('0x0');
  await page.getByRole('button', { name: 'Flash firmware' }).click();
  await expect(page.getByTestId('esp-status')).toHaveText('Flashing finished.');
});

test('erase asks first', async ({ page }) => {
  await open(page, [{ match: ' erase-flash$', stdout: 'Chip erase completed successfully\n' }]);
  await connect(page);
  await page.getByRole('button', { name: 'Erase flash' }).click();
  await page.getByRole('button', { name: 'Keep my data' }).click();
  await expect(page.getByRole('button', { name: 'Yes, erase' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Erase flash' }).click();
  await page.getByRole('button', { name: 'Yes, erase' }).click();
  await expect(page.getByTestId('esp-status')).toHaveText('Flash erased.');
});

test('shows an error and the esptool output when it fails', async ({ page }) => {
  await open(page, [{ match: ' chip-id$', exitCode: 2, stdout: 'A fatal error occurred: Failed to connect to ESP32: No serial data received.\n' }]);
  await connect(page);
  await page.getByRole('button', { name: 'Read chip info' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'esptool reported an error.' })).toBeVisible();
  await expect(page.getByTestId('esp-log')).toContainText('No serial data received');
});

test('disconnect returns to the connect state', async ({ page }) => {
  await open(page, []);
  await connect(page);
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Connect board' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Read chip info' })).toBeDisabled();
});

test('cancelling the port picker is not an error', async ({ page }) => {
  await open(page, [], { cancelPicker: true });
  await page.getByRole('button', { name: 'Connect board' }).click();
  await expect(page.getByTestId('esp-status')).toHaveText('No board was selected.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('explains when the browser has no Web Serial, in Indonesian', async ({ page }) => {
  await open(page, [], { serial: false, path: '/id/tools/esp-flasher/' });
  await expect(page.getByRole('alert').filter({ hasText: 'tidak punya Web Serial' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hubungkan board' })).toBeDisabled();
});
