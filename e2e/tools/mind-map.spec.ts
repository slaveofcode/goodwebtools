import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

async function open(page: Page, path = '/tools/mind-map/', button = 'Add branch') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}
const item = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true });
const save = async (page: Page, button: string) => {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: button, exact: true }).click()]);
  return { name: dl.suggestedFilename(), bytes: fs.readFileSync(await dl.path()) };
};

test('builds a map with the keyboard only', async ({ page }) => {
  await open(page);
  page.on('dialog', d => void d.accept());
  await page.getByRole('button', { name: 'New map' }).click();
  await page.getByTestId('board').focus();
  await page.keyboard.type('Trip');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Food');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Rice');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Fruit');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('count')).toHaveText('Boxes: 4');
  expect((await save(page, 'Outline (.md)')).bytes.toString()).toBe('# Trip\n\n- Food\n  - Rice\n  - Fruit\n');
  await page.getByTestId('board').focus();
  await page.keyboard.press('Control+ArrowUp');
  await page.keyboard.press('Enter'); // a new box left empty goes away
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('count')).toHaveText('Boxes: 4');
  expect((await save(page, 'Outline (.md)')).bytes.toString()).toBe('# Trip\n\n- Food\n  - Fruit\n  - Rice\n');
  await page.getByTestId('board').focus();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('count')).toHaveText('Boxes: 3');
  await page.keyboard.press('Control+z');
  await expect(item(page, 'Fruit')).toBeVisible();
  await page.waitForTimeout(500); // saved shortly after the last change
  await page.reload();
  await expect(item(page, 'Fruit')).toBeVisible();
});

test('drags a branch, exports and opens files', async ({ page }) => {
  await open(page);
  await item(page, 'Biology').scrollIntoViewIfNeeded();
  await item(page, 'Biology').dragTo(item(page, 'Goal'));
  expect((await save(page, 'Outline (.md)')).bytes.toString()).toContain('- Goal\n  - Exam in June\n  - Biology\n');
  const png = await save(page, 'PNG');
  expect(png.name).toBe('study-plan.png');
  expect(png.bytes.subarray(1, 4).toString()).toBe('PNG');
  expect(png.bytes.readUInt32BE(16)).toBeGreaterThan(900);
  expect((await save(page, 'SVG')).bytes.toString()).toMatch(/^<svg .*Biology/s);
  const json = await save(page, 'Save map');
  const file = page.locator('main input[type=file]');
  await file.setInputFiles({ name: 'notes.md', mimeType: 'text/markdown', buffer: Buffer.from('# Kitchen\n- Pan\n- Pot') });
  await expect(page.getByTestId('count')).toHaveText('Boxes: 3');
  await file.setInputFiles({ name: 'map.json', mimeType: 'application/json', buffer: json.bytes });
  await expect(item(page, 'Exam in June')).toBeVisible();
  await file.setInputFiles({ name: 'map.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByRole('alert')).toContainText('no mind map');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true });
  test('the Indonesian page works by touch', async ({ page }) => {
    await open(page, '/id/tools/mind-map/', 'Tambah cabang');
    await expect(item(page, 'Rencana belajar')).toBeVisible();
    await item(page, 'Waktu').tap();
    await page.getByRole('button', { name: 'Tambah cabang' }).tap();
    await page.getByLabel('Teks cabang').fill('Istirahat');
    await page.getByLabel('Teks cabang').press('Enter');
    await expect(item(page, 'Istirahat')).toBeVisible();
    await page.getByRole('button', { name: 'Pindahkan ke…' }).tap();
    await item(page, 'Target').tap();
    expect((await save(page, 'Kerangka (.md)')).bytes.toString()).toContain('- Target\n  - Ujian bulan Juni\n  - Istirahat\n');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
