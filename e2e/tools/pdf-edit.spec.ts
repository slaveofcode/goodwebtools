import { test, expect, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

// Edit PDF: items are placed on the page as shown and must land on the same spot in
// the saved file, whatever the page's rotation or CropBox.
test.describe.configure({ timeout: 90_000 });

const ROTATIONS = [0, 90, 180, 270];

/** One page per rotation, each cropped to 400×500 pt away from the origin. */
async function fixture(path: string) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const rot of ROTATIONS) {
    const p = doc.addPage([500, 700]);
    p.setCropBox(40, 90, 400, 500);
    p.setRotation(degrees(rot));
    p.drawText(`Original ${rot}`, { x: 100, y: 300, size: 12, font });
  }
  writeFileSync(path, await doc.save());
  return path;
}

async function open(page: Page, file: string, url = '/tools/pdf-edit/') {
  await page.addInitScript(() => { delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
  await page.goto(url);
  const input = page.locator('#file-input');
  await waitForHydration(input);
  await input.setInputFiles(file);
}

const stage = (page: Page) => page.getByTestId('edit-stage');
const items = (page: Page, kind?: string) => stage(page).locator(kind ? `[data-kind="${kind}"]` : '[data-item]');

/** Screen position of a point given as a fraction of the page. */
async function at(page: Page, fx: number, fy: number) {
  const b = (await stage(page).boundingBox())!;
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const a = await at(page, ...from), b = await at(page, ...to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await page.mouse.up();
}

async function save(page: Page, en = true) {
  await page.getByRole('button', { name: en ? 'Save PDF' : 'Simpan PDF' }).click();
  const btn = page.getByRole('button', { name: /-edited\.pdf/ });
  await expect(btn).toBeEnabled({ timeout: 30_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), btn.click()]);
  return new Uint8Array(readFileSync(await dl.path()));
}

test('text lands where it was typed on pages turned 0/90/180/270°, and the original text stays', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('rot.pdf')));
  await expect(page.getByTestId('thumbs').locator('button')).toHaveCount(4, { timeout: 30_000 });
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: `Page ${i + 1}`, exact: true }).click();
    await stage(page).scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: 'Text', exact: true }).click();
    const box = (await stage(page).boundingBox())!;
    const view = page.viewportSize()!;
    // near the top left, so it is on screen without scrolling the tall page
    const p = { x: box.width * 0.25, y: Math.min(box.height * 0.2, view.height * 0.5) };
    await stage(page).click({ position: p });
    await page.keyboard.type(`Baru ${ROTATIONS[i]}`);
    await page.keyboard.press('Escape');
    await expect(items(page, 'text')).toHaveCount(1);
  }
  const bytes = await save(page);
  for (let i = 0; i < 4; i++) {
    const turned = ROTATIONS[i] % 180 !== 0;
    const w = turned ? 500 : 400;
    const runs = await pdfTextAt(bytes, i + 1);
    expect(runs.some(r => r.str === `Original ${ROTATIONS[i]}`)).toBe(true);
    const added = runs.find(r => r.str === `Baru ${ROTATIONS[i]}`)!;
    expect(added.x, `page ${i + 1}`).toBeGreaterThan(w * 0.25 - 3);
    expect(added.x, `page ${i + 1}`).toBeLessThan(w * 0.25 + 3);
    expect(added.y).toBeGreaterThan(30);
    expect(added.y).toBeLessThan(150);
  }
});

test('shapes, marks and drawings can be added, moved, resized, duplicated, deleted and undone', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 1600 }); // the whole page on screen
  await open(page, await fixture(info.outputPath('rot.pdf')));
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await stage(page).scrollIntoViewIfNeeded();
  const tool = (name: string) => page.getByRole('button', { name, exact: true });

  await tool('Rectangle').click();
  await drag(page, [0.1, 0.1], [0.3, 0.2]);
  await tool('Arrow').click();
  await drag(page, [0.4, 0.1], [0.6, 0.2]);
  await tool('Highlight').click();
  await drag(page, [0.1, 0.25], [0.5, 0.28]);
  await tool('Draw').click();
  await drag(page, [0.6, 0.25], [0.8, 0.3]);
  await tool('Check mark').click();
  const c = await at(page, 0.8, 0.1);
  await page.mouse.click(c.x, c.y);
  await expect(items(page)).toHaveCount(5);

  // Move the rectangle, then resize it from its corner.
  await tool('Select').click();
  const rect = items(page, 'rect').locator('path').first();
  const before = (await rect.boundingBox())!;
  await drag(page, [0.2, 0.15], [0.25, 0.17]);
  const moved = (await rect.boundingBox())!;
  const stageBox = (await stage(page).boundingBox())!;
  expect(moved.x - before.x).toBeCloseTo(stageBox.width * 0.05, 0);
  expect(moved.width).toBeCloseTo(before.width, 0);
  const se = (await page.locator('g[data-handle="se"]').boundingBox())!;
  await page.mouse.move(se.x + se.width / 2, se.y + se.height / 2);
  await page.mouse.down();
  await page.mouse.move(se.x + se.width / 2 + 40, se.y + se.height / 2 + 30, { steps: 4 });
  await page.mouse.up();
  expect((await rect.boundingBox())!.width - moved.width).toBeCloseTo(40, 0);

  await tool('Duplicate').click();
  await expect(items(page, 'rect')).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(items(page, 'rect')).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(items(page, 'rect')).toHaveCount(2);
  await page.keyboard.press('Control+z'); // the duplicate
  await page.keyboard.press('Control+z'); // the resize, as one step
  expect((await rect.boundingBox())!.width).toBeCloseTo(moved.width, 0);
  await tool('Redo').click();
  expect((await rect.boundingBox())!.width - moved.width).toBeCloseTo(40, 0);

  const out = await PDFDocument.load(await save(page));
  expect(out.getPageCount()).toBe(4);
  expect(out.getPage(0).getCropBox()).toEqual({ x: 40, y: 90, width: 400, height: 500 });
});

test('a picture and a signature are embedded; text in other scripts is saved as a picture', async ({ page }, info) => {
  await open(page, await fixture(info.outputPath('rot.pdf')));
  await expect(stage(page)).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('picture-input').setInputFiles('public/icon-192.png');
  await expect(items(page, 'image')).toHaveCount(1);
  await page.getByRole('button', { name: 'Signature', exact: true }).click();
  const pad = (await page.getByTestId('signature-pad').boundingBox())!;
  await page.mouse.move(pad.x + 40, pad.y + 40);
  await page.mouse.down();
  await page.mouse.move(pad.x + 200, pad.y + 100, { steps: 8 });
  await page.mouse.up();
  await page.getByRole('button', { name: 'Add to page' }).click();
  await expect(items(page, 'image')).toHaveCount(2);
  await page.getByRole('button', { name: 'Text', exact: true }).click();
  await stage(page).click({ position: { x: 30, y: 30 } });
  await page.keyboard.type('你好');
  await expect(page.getByText('saved as a picture')).toBeVisible();
  const bytes = await save(page);
  const xobjects = (await PDFDocument.load(bytes)).getPage(0).node.Resources()!.toString();
  expect(xobjects.match(/\/Image-\d+/g)).toHaveLength(3);
});

test('a password-protected PDF gives a clear message with a link to Unlock PDF', async ({ page }, info) => {
  const doc = await PDFDocument.create();
  doc.addPage();
  const mupdf = await import('mupdf');
  for (const [name, opts] of [['open', 'user-password=rahasia,owner-password=rahasia'], ['locked', 'owner-password=rahasia,permissions=0']]) {
    const src = mupdf.PDFDocument.openDocument(await doc.save(), 'application/pdf') as import('mupdf').PDFDocument;
    const path = info.outputPath(`${name}.pdf`);
    writeFileSync(path, src.saveToBuffer(`encrypt=aes-256,${opts}`).asUint8Array());
    await open(page, path);
    await expect(page.getByRole('alert')).toContainText('protected with a password', { timeout: 30_000 });
    await expect(page.getByRole('alert').getByRole('link')).toHaveAttribute('href', '/tools/pdf-unlock/');
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  test('tapping adds text, dragging with a finger moves it, and nothing overflows (Indonesian page)', async ({ page }, info) => {
    await open(page, await fixture(info.outputPath('rot.pdf')), '/id/tools/pdf-edit/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Edit PDF');
    await expect(stage(page)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('edit-note')).toContainText('teks di bawahnya tetap ada di berkas');
    await expect(page.getByTestId('edit-note').getByRole('link')).toHaveAttribute('href', '/id/tools/pdf-redact/');
    await page.getByRole('button', { name: 'Teks', exact: true }).tap();
    await stage(page).scrollIntoViewIfNeeded();
    await stage(page).tap({ position: { x: 100, y: 60 } });
    await page.getByLabel('Teks di halaman').fill('Halo');
    await page.getByLabel('Teks di halaman').blur();
    const text = items(page, 'text').locator('text');
    const b = (await text.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] });
    for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + i * 10, y: p.y + i * 12 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Math.round((await text.boundingBox())!.x - b.x)).toBe(50);
    await expect.poll(async () => Math.round((await text.boundingBox())!.y - b.y)).toBe(60);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    const bytes = await save(page, false);
    expect((await pdfTextAt(bytes)).map(r => r.str)).toContain('Halo');
  });
});
