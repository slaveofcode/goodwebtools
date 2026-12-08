import { test, expect, type Locator, type Page } from '@playwright/test';

// Android ADB & Fastboot UI with the DEV-only scripted engine (window.__E2E_UNKERNEL__) and a
// stubbed navigator.usb. Real adb/fastboot need a phone; the argv builder is unit-tested.
test.describe.configure({ timeout: 120_000 });

type Rule = { match: string; stdout?: string; stderr?: string; exitCode?: number };

async function open(page: Page, rules: Rule[], opts: { usb?: boolean; cancelPicker?: boolean; path?: string } = {}) {
  const { usb = true, cancelPicker = false, path = '/tools/adb-fastboot/' } = opts;
  await page.addInitScript(({ r, usb, cancelPicker }) => {
    (window as unknown as { __E2E_UNKERNEL__: unknown }).__E2E_UNKERNEL__ = r;
    if (usb) {
      const device = { vendorId: 0x18d1, productId: 0x4ee7, productName: 'Pixel' };
      (window as unknown as { __usbDevice: unknown }).__usbDevice = device;
      Object.defineProperty(navigator, 'usb', {
        configurable: true,
        value: Object.assign(new EventTarget(), {
          requestDevice: async () => { if (cancelPicker) throw new DOMException('No device selected', 'NotFoundError'); return device; },
          getDevices: async () => [],
        }),
      });
    } else {
      Object.defineProperty(navigator, 'usb', { configurable: true, value: undefined });
    }
  }, { r: rules, usb, cancelPicker });
  await page.goto(path);
  await expect(page.getByTestId('unkernel-info')).toBeVisible();
  // Server-rendered markup shows before React owns it; a click or file set in that window is lost.
  await hydrated(page.getByTestId('adb-conn'));
}

/** Wait until React has attached to the element (hydration puts a __reactProps key on its nodes). */
async function hydrated(el: Locator) {
  await expect.poll(
    () => el.evaluate(n => Object.keys(n).some(k => k.startsWith('__reactProps')), undefined, { timeout: 1_000 }).catch(() => false),
    { timeout: 60_000, message: 'island never hydrated' },
  ).toBe(true);
}

const apk = (name: string) => ({ name, mimeType: 'application/vnd.android.package-archive', buffer: Buffer.from('PK\x03\x04') });
const connect = async (page: Page) => {
  await page.getByRole('button', { name: 'Connect phone' }).click();
  await expect(page.getByTestId('adb-conn')).toHaveText('Phone connected.');
};

test('lists the device with adb devices, with the warning shown up front', async ({ page }) => {
  await open(page, [{ match: '^adb devices$', stdout: 'List of devices attached\nR58M123ABC\tdevice\n\n' }]);
  await expect(page.getByTestId('adb-warning')).toContainText('adb kill-server');
  await expect(page.getByRole('button', { name: 'adb devices' })).toBeDisabled();
  await connect(page);
  await page.getByRole('button', { name: 'adb devices' }).click();
  await expect(page.getByTestId('adb-status')).toHaveText('Done.');
  await expect(page.getByTestId('adb-log')).toContainText('R58M123ABC');
});

test('installs an APK from /mnt/io with a safe name', async ({ page }) => {
  await open(page, [{ match: '^adb install my_app_v1\\.apk$', stdout: 'Performing Streamed Install\nSuccess\n' }]);
  await connect(page);
  await expect(page.getByRole('button', { name: 'Install APK' })).toBeDisabled();
  await page.locator('input[type=file]').setInputFiles(apk('my app:v1.apk'));
  await expect(page.getByTestId('adb-file')).toContainText('my app:v1.apk');
  await page.getByRole('button', { name: 'Install APK' }).click();
  await expect(page.getByTestId('adb-status')).toHaveText('Done.');
  await expect(page.getByTestId('adb-log')).toContainText('Success');
});

test('runs the model and fastboot devices quick actions', async ({ page }) => {
  await open(page, [
    { match: '^adb shell getprop ro\\.product\\.model$', stdout: 'Pixel 7\n' },
    { match: '^fastboot devices$', stdout: '1A2B3C\tfastboot\n' },
  ]);
  await connect(page);
  await page.getByRole('button', { name: 'Read phone model' }).click();
  await expect(page.getByTestId('adb-log')).toContainText('Pixel 7');
  await page.getByRole('button', { name: 'fastboot devices' }).click();
  await expect(page.getByTestId('adb-log')).toContainText('1A2B3C');
});

for (const [label, rule, out] of [
  ['Reboot to bootloader', '^adb reboot bootloader$', ''],
  ['fastboot reboot', '^fastboot reboot$', 'Rebooting\n'],
] as const) {
  test(`${label} resets to Connect with the reconnect message`, async ({ page }) => {
    await open(page, [{ match: rule, stderr: out }]);
    await connect(page);
    await page.getByRole('button', { name: label }).click();
    await expect(page.getByRole('button', { name: 'Connect phone' })).toBeEnabled();
    await expect(page.getByTestId('adb-status')).toContainText('press Connect phone again');
    await expect(page.getByTestId('adb-conn')).toHaveText('');
    await connect(page);
  });
}

test('a disconnect while a command runs shows the reconnect hint, not Cancelled', async ({ page }) => {
  await open(page, [{ match: '^adb reboot bootloader$', delayMs: 10_000 }]);
  await connect(page);
  await page.getByRole('button', { name: 'Reboot to bootloader' }).click();
  await expect(page.getByText('Running…')).toBeVisible();
  await page.evaluate(() => {
    const ev = Object.assign(new Event('disconnect'), { device: (window as unknown as { __usbDevice: unknown }).__usbDevice });
    (navigator as unknown as { usb: EventTarget }).usb.dispatchEvent(ev);
  });
  await expect(page.getByRole('button', { name: 'Connect phone' })).toBeEnabled();
  await expect(page.getByText('Running…')).toHaveCount(0);
  await expect(page.getByTestId('adb-status')).toContainText('press Connect phone again');
  await expect(page.getByTestId('adb-status')).not.toContainText('Cancelled');
});

test('restarts the adb server once before the first adb command after each attach, never for fastboot', async ({ page }) => {
  const calls = () => page.evaluate(() => (window as unknown as { __E2E_UNKERNEL_CALLS__: string[] }).__E2E_UNKERNEL_CALLS__);
  await open(page, [{ match: '^adb kill-server$' }, { match: '^adb devices$', stdout: 'List of devices attached\nABC\tdevice\n' }, { match: '^fastboot devices$', stdout: 'X\tfastboot\n' }, { match: '^adb shell ' , stdout: 'm\n' }]);
  await connect(page);
  await page.getByRole('button', { name: 'fastboot devices' }).click();
  await expect(page.getByTestId('adb-log')).toContainText('fastboot');
  expect(await calls()).toEqual(['fastboot devices']);
  await page.getByRole('button', { name: 'adb devices' }).click();
  await expect(page.getByTestId('adb-status')).toHaveText('Done.');
  await page.getByRole('button', { name: 'Read phone model' }).click();
  await expect(page.getByTestId('adb-log')).toContainText('m');
  expect(await calls()).toEqual(['fastboot devices', 'adb kill-server', 'adb devices', 'adb shell getprop ro.product.model']);
  // Disconnect then Connect again: a new attach, so the server is restarted again.
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await connect(page);
  await page.getByRole('button', { name: 'adb devices' }).click();
  await expect(page.getByTestId('adb-status')).toHaveText('Done.');
  expect(await calls()).toContain('adb kill-server');
});

test('shows an error and the adb output when a command fails', async ({ page }) => {
  await open(page, [{ match: '^adb ', exitCode: 1, stderr: 'adb: device unauthorized.\n' }]);
  await connect(page);
  await page.getByRole('button', { name: 'Read phone model' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'The command reported an error.' })).toBeVisible();
  await expect(page.getByTestId('adb-log')).toContainText('device unauthorized');
});

test('hints when the phone is unauthorized or not listed', async ({ page }) => {
  await open(page, [{ match: '^adb devices$', stdout: 'List of devices attached\nABC123\tunauthorized\n' }, { match: '^fastboot', stdout: '' }]);
  await connect(page);
  await page.getByRole('button', { name: 'adb devices' }).click();
  await expect(page.getByTestId('adb-status')).toContainText('Allow USB debugging');
});

test('a phone that disconnects returns to Connect with a reconnect hint', async ({ page }) => {
  await open(page, []);
  await connect(page);
  await page.evaluate(() => {
    const ev = Object.assign(new Event('disconnect'), { device: (window as unknown as { __usbDevice: unknown }).__usbDevice });
    (navigator as unknown as { usb: EventTarget }).usb.dispatchEvent(ev);
  });
  await expect(page.getByRole('button', { name: 'Connect phone' })).toBeEnabled();
  await expect(page.getByTestId('adb-status')).toContainText('press Connect phone again');
  await connect(page);
});

test('disconnect returns to the connect state', async ({ page }) => {
  await open(page, []);
  await connect(page);
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Connect phone' })).toBeEnabled();
});

test('rejects a non-apk file', async ({ page }) => {
  await open(page, []);
  await page.locator('input[type=file]').setInputFiles({ name: 'a.zip', mimeType: 'application/zip', buffer: Buffer.from('x') });
  await expect(page.getByRole('alert').filter({ hasText: 'Only .apk files' })).toBeVisible();
  await expect(page.getByTestId('adb-file')).toHaveCount(0);
});

test('cancelling the device picker is not an error', async ({ page }) => {
  await open(page, [], { cancelPicker: true });
  await page.getByRole('button', { name: 'Connect phone' }).click();
  await expect(page.getByTestId('adb-status')).toHaveText('No phone was selected.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('explains when the browser has no WebUSB, in Indonesian', async ({ page }) => {
  await open(page, [], { usb: false, path: '/id/tools/adb-fastboot/' });
  await expect(page.getByRole('alert').filter({ hasText: 'tidak punya WebUSB' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hubungkan ponsel' })).toBeDisabled();
});
