import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Arduino Uploader UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__) and a
// stubbed navigator.serial. Real avrdude needs a board; the argument builder is unit-tested.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number };

async function open(page: Page, rules: Rule[], opts: { serial?: boolean; cancelPicker?: boolean; path?: string } = {}) {
  const { serial = true, cancelPicker = false, path = '/tools/arduino-uploader/' } = opts;
  await page.addInitScript(({ r, serial, cancelPicker }) => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = r;
    if (serial) {
      const port = Object.assign(new EventTarget(), { getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x0043 }) });
      Object.defineProperty(navigator, 'serial', {
        configurable: true,
        value: Object.assign(new EventTarget(), {
          requestPort: async () => { if (cancelPicker) throw new DOMException('No port selected', 'NotFoundError'); return port; },
          getPorts: async () => [],
        }),
      });
    } else {
      Object.defineProperty(navigator, 'serial', { configurable: true, value: undefined });
    }
  }, { r: rules, serial, cancelPicker });
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  // Server-rendered: a click on Connect before hydration does nothing.
  await waitForHydration(page.getByRole('button', { name: /Connect board|Hubungkan board/ }));
}

const hex = (name: string) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(':00000001FF\n') });
const connect = async (page: Page) => {
  await page.getByRole('button', { name: 'Connect board' }).click();
  await expect(page.getByTestId('avr-conn')).toHaveText('Board connected.');
};

test('uploads a hex to an Uno with the live log', async ({ page }) => {
  await open(page, [{ match: '^avrdude -p atmega328p -c arduino -P /dev/ttyACM0 -b 115200 -D -U flash:w:blink\\.hex:i$', stderr: 'avrdude: 1234 bytes of flash verified\n\navrdude done.  Thank you.\n' }]);
  await expect(page.getByRole('button', { name: 'Upload sketch' })).toBeDisabled();
  await connect(page);
  await page.locator('input[type=file]').setInputFiles(hex('blink.hex'));
  await expect(page.getByTestId('avr-file')).toContainText('blink.hex');
  await page.getByRole('button', { name: 'Upload sketch' }).click();
  await expect(page.getByTestId('avr-status')).toHaveText('Upload finished.');
  await expect(page.getByTestId('avr-log')).toContainText('1234 bytes of flash verified');
});

test('mega uses the wiring programmer; the name is made safe', async ({ page }) => {
  await open(page, [{ match: '^avrdude -p atmega2560 -c wiring -P /dev/ttyACM0 -b 115200 -D -U flash:w:my_sketch_v1\\.ino\\.hex:i$', stderr: 'avrdude: verified\n' }]);
  await connect(page);
  await page.getByLabel('Board').selectOption('mega');
  await page.locator('input[type=file]').setInputFiles(hex('my sketch:v1.ino.hex'));
  await page.getByRole('button', { name: 'Upload sketch' }).click();
  await expect(page.getByTestId('avr-status')).toHaveText('Upload finished.');
});

test('leonardo shows the double-reset note and uses avr109 at 57600', async ({ page }) => {
  await open(page, [{ match: '^avrdude -p atmega32u4 -c avr109 -P /dev/ttyACM0 -b 57600 -D ', stderr: 'ok\n' }]);
  await expect(page.getByTestId('avr-leonardo')).toHaveCount(0);
  await page.getByLabel('Board').selectOption('leonardo');
  await expect(page.getByTestId('avr-leonardo')).toContainText('reset button twice');
  await connect(page);
  await page.locator('input[type=file]').setInputFiles(hex('a.hex'));
  await page.getByRole('button', { name: 'Upload sketch' }).click();
  await expect(page.getByTestId('avr-status')).toHaveText('Upload finished.');
});

test('rejects a non-hex file', async ({ page }) => {
  await open(page, []);
  await page.locator('input[type=file]').setInputFiles({ name: 'a.ino', mimeType: 'text/plain', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'Only .hex files' })).toBeVisible();
  await expect(page.getByTestId('avr-file')).toHaveCount(0);
});

test('shows an error and the avrdude output when it fails', async ({ page }) => {
  await open(page, [{ match: '^avrdude ', exitCode: 1, stderr: 'avrdude: stk500_recv(): programmer is not responding\n' }]);
  await connect(page);
  await page.locator('input[type=file]').setInputFiles(hex('a.hex'));
  await page.getByRole('button', { name: 'Upload sketch' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'avrdude reported an error.' })).toBeVisible();
  await expect(page.getByTestId('avr-log')).toContainText('programmer is not responding');
});

test('disconnect returns to the connect state', async ({ page }) => {
  await open(page, []);
  await connect(page);
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Connect board' })).toBeEnabled();
});

test('cancelling the port picker is not an error', async ({ page }) => {
  await open(page, [], { cancelPicker: true });
  await page.getByRole('button', { name: 'Connect board' }).click();
  await expect(page.getByTestId('avr-status')).toHaveText('No board was selected.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('explains when the browser has no Web Serial, in Indonesian', async ({ page }) => {
  await open(page, [], { serial: false, path: '/id/tools/arduino-uploader/' });
  await expect(page.getByRole('alert').filter({ hasText: 'tidak punya Web Serial' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hubungkan board' })).toBeDisabled();
});
