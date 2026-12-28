import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { waitForHydration } from '../hydration';

async function open(page: Page, path = '/tools/kanban-board/', button = 'Add column') {
  await page.clock.setFixedTime(new Date('2027-08-17T05:00:00Z'));
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(path);
  await waitForHydration(page.getByRole('button', { name: button }));
}
const col = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const cards = (page: Page, name: string) => col(page, name).locator('[data-card]');

test('adds, drags and moves cards by keyboard, and remembers them', async ({ page }) => {
  await open(page);
  await col(page, 'To do').getByRole('button', { name: 'Add card' }).click();
  await page.keyboard.type('Write chapter 1');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Print');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(cards(page, 'To do')).toHaveCount(4);
  await col(page, 'To do').getByRole('button', { name: 'Write chapter 1' }).dragTo(col(page, 'Done'), { steps: 8 });
  await expect(cards(page, 'Done')).toHaveText(['Write chapter 1']);
  await expect(page.getByRole('dialog')).toHaveCount(0); // a drag must not open the card
  await col(page, 'To do').getByRole('button', { name: 'Print' }).focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect(cards(page, 'To do')).toHaveText(['BlueOpen a card to edit it', 'Print', 'Drag me to the next column']);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(cards(page, 'In progress')).toHaveText(['Print']);
  await expect(col(page, 'In progress').getByRole('button', { name: 'Print' })).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(cards(page, 'In progress')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.reload();
  await expect(cards(page, 'In progress')).toHaveText(['Print']);
});

test('labels, due dates and export', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Drag me to the next column' }).click();
  const box = page.getByRole('dialog');
  await box.getByLabel('Title').fill('Pay the bill');
  await box.getByLabel('Due date').fill('2027-08-16');
  await box.getByRole('button', { name: 'Red' }).click();
  await box.getByText('Rename labels').click();
  await box.getByLabel('Name for red').fill('Urgent');
  await box.getByLabel('Column').selectOption({ label: 'In progress' });
  await box.getByRole('button', { name: 'Done' }).click();
  await expect(cards(page, 'In progress')).toHaveText(/Urgent.*Pay the bill.*Overdue: 16 August 2027/);
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV' }).click()]);
  expect(fs.readFileSync(await csv.path(), 'utf8')).toContain('In progress,Pay the bill,Urgent,2027-08-16,');
  const [json] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save board' }).click()]);
  page.on('dialog', d => void d.accept());
  await page.getByRole('button', { name: 'New board' }).click();
  await expect(page.locator('[data-card]')).toHaveCount(0);
  await page.locator('main input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: fs.readFileSync(await json.path()) });
  await expect(cards(page, 'In progress')).toHaveCount(1);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 800 }, hasTouch: true });
  test('the Indonesian page fits and cards move by touch', async ({ page }) => {
    await open(page, '/id/tools/kanban-board/', 'Tambah kolom');
    await page.getByRole('button', { name: 'Seret saya ke kolom berikutnya' }).tap();
    await page.getByRole('dialog').getByLabel('Kolom').selectOption({ label: 'Selesai' });
    await page.getByRole('dialog').getByRole('button', { name: 'Selesai' }).tap();
    await expect(cards(page, 'Selesai')).toHaveCount(1);
    // Drag by the grip with a finger.
    const grip = cards(page, 'Akan dikerjakan').first().getByTestId('grip');
    await grip.scrollIntoViewIfNeeded();
    const g = (await grip.boundingBox())!, cdp = await page.context().newCDPSession(page);
    const at = (x: number) => [{ x, y: g.y + 10 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(g.x + 10) });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(g.x + 10 + i * 13) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(cards(page, 'Akan dikerjakan')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
