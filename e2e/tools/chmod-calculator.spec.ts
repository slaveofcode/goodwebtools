import { test, expect, type Page } from '@playwright/test';
import { waitForHydration } from '../hydration';

// Linux file modes in every notation.
async function open(page: Page, path = '/tools/chmod-calculator/', label = 'Type a mode') {
  await page.goto(path);
  await waitForHydration(page.getByLabel(label));
}

test('boxes, typed modes and commands agree', async ({ page }) => {
  await open(page);
  const result = page.getByTestId('result');
  await expect(result).toContainText('-rw-r--r--');
  for (const who of ['Owner (u)', 'Group (g)', 'Others (o)']) await page.getByLabel(`${who}: Execute (x)`).check();
  await expect(result).toContainText('755');
  await expect(page.getByLabel('Type a mode')).toHaveValue('755');
  await page.getByLabel('Type a mode').fill('drwxrwx---');
  await expect(result).toContainText('770');
  await page.getByLabel('Type a mode').fill('g-w,o+r');
  await page.getByLabel('Type a mode').press('Enter');
  await expect(result).toContainText('754');
  await page.getByLabel('File or folder name').fill("my 'new' file");
  await expect(page.getByTestId('commands')).toContainText(`chmod 754 'my '\\''new'\\'' file'`);
  await page.getByLabel('Type a mode').fill('999');
  await expect(page.getByRole('alert')).toContainText('not a file mode');
});

test('folders, warnings and umask', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Folder', exact: true }).click();
  await page.getByRole('button', { name: /^777/ }).click();
  await expect(page.getByTestId('risk')).toBeVisible();
  await page.getByLabel('sticky (1000)').check();
  await expect(page.getByTestId('result')).toContainText('drwxrwxrwt');
  await expect(page.getByTestId('risk')).toHaveCount(0);
  await page.getByRole('button', { name: /^755/ }).click();
  await expect(page.getByTestId('commands')).toContainText('find folder -type d -exec chmod 755 {} +');
  await expect(page.getByTestId('commands')).toContainText('find folder -type f -exec chmod 644 {} +');
  await page.getByLabel('umask').fill('077');
  await expect(page.getByTestId('umask')).toContainText('New files get 600');
  await page.getByLabel('umask').fill('9');
  await expect(page.getByTestId('umask')).toContainText('three octal digits');
});

test('the Indonesian page reads in Bahasa', async ({ page }) => {
  await open(page, '/id/tools/chmod-calculator/', 'Ketik mode');
  await page.getByLabel('Ketik mode').fill('640');
  await expect(page.getByTestId('means')).toContainText('Pemilik bisa membaca dan mengubah.');
  await expect(page.getByTestId('means')).toContainText('Pengguna lain tidak punya akses.');
});
