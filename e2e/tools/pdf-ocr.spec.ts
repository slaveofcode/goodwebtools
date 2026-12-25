import { test, expect, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

// Searchable PDF: the flow runs on a scripted reader (DEV-only window.__E2E_OCR__);
// one test uses the real engine and is skipped when its models can't be downloaded.
test.describe.configure({ timeout: 120_000 });

const LINES = ['Surat Keterangan Domisili', 'Ketua RT 05 Kelurahan Sukamaju', 'menerangkan bahwa warga tersebut'];

/** A picture of printed text at 150 dpi for a 595×842 pt page, optionally turned like a sideways scan. */
async function scanPicture(page: Page, turn = 0): Promise<Buffer> {
  const b64 = await page.evaluate(([lines, turn]) => {
    const side = turn % 180 !== 0;
    const c = document.createElement('canvas');
    c.width = side ? 1754 : 1240; c.height = side ? 1240 : 1754;
    const x = c.getContext('2d')!;
    x.fillStyle = '#f6f5ee'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate((turn * Math.PI) / 180); x.translate(-620, -877);
    x.fillStyle = '#222'; x.font = '36px Arial, "Liberation Sans", sans-serif';
    lines.forEach((l, i) => x.fillText(l, 150, 300 + i * 80));
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }, [LINES, turn] as const);
  return Buffer.from(b64, 'base64');
}

async function open(page: Page, url = '/tools/pdf-ocr/', script?: unknown) {
  await page.addInitScript(s => {
    delete (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    if (s) (window as unknown as { __E2E_OCR__: unknown }).__E2E_OCR__ = s;
  }, script);
  await page.goto(url);
  await waitForHydration(page.locator('#file-input'));
}
async function download(page: Page, name: RegExp) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return readFileSync(await dl.path());
}
// 150 pt from the left and 100 pt from the top of the page, whatever the render scale: 200 dpi of a 595×842 page.
const K = 200 / 72;
const line = (text: string, x: number, y: number, w: number, h: number) => ({ text, confidence: 0.9, box: { x: x * K, y: y * K, width: w * K, height: h * K } });

test('pages with text are skipped unless forced; the range, .txt export and cancel work', async ({ page }, info) => {
  await open(page, undefined, { pages: [[line('Halo dunia', 150, 100, 100, 12)], [line('Halaman tiga', 150, 100, 100, 12)]], delayMs: 1500 });
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 4; i++) doc.addPage([595, 842]);
  doc.getPage(1).drawText('This page already has a proper text layer of its own', { x: 50, y: 700, size: 12, font });
  doc.getPage(0).drawText('Scanned with App', { x: 50, y: 20, size: 8, font }); // a scanner stamp doesn't count
  const path = info.outputPath('mixed.pdf');
  writeFileSync(path, await doc.save());
  await page.locator('#file-input').setInputFiles(path);
  await expect(page.getByTestId('ocr-summary')).toHaveText('4 pages, 1 already with text', { timeout: 30_000 });

  await page.getByLabel('Pages to read').fill('2');
  await expect(page.getByText('All chosen pages already have text')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Make it searchable' })).toBeDisabled();
  await page.getByLabel('Pages to read').fill('9');
  await expect(page.getByText('No such pages')).toBeVisible();

  await page.getByLabel('Pages to read').fill('1-3');
  await page.getByRole('button', { name: 'Make it searchable' }).click();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-label', /Reading page 3 \(2 of 2\)/);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByText('Cancelled. Nothing was changed.')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.waitForTimeout(1800); // the page that was being read must not bring a result back
  await expect(page.getByTestId('ocr-report')).toHaveCount(0);

  await page.getByRole('button', { name: 'Make it searchable' }).click();
  await expect(page.getByTestId('ocr-report')).toContainText('2 pages read, 4 words', { timeout: 30_000 });
  await expect(page.getByTestId('ocr-report')).toContainText('already with text: page 2');
  const pdf = await download(page, /mixed-searchable\.pdf/);
  const [halo] = (await pdfTextAt(pdf, 1)).filter(r => r.str.startsWith('Halo'));
  expect(halo.x).toBeCloseTo(150, 0);
  expect(halo.y).toBeCloseTo(110, 0);
  expect((await pdfTextAt(pdf, 2)).map(r => r.str).join('')).not.toContain('Hal');
  expect((await pdfTextAt(pdf, 4))).toHaveLength(0);
  const txt = (await download(page, /mixed\.txt/)).toString('utf8');
  expect(txt).toContain('--- Page 1 ---');
  expect(txt).toContain('already has a proper text layer');

  await page.getByLabel('Also read pages that already have text').check();
  await page.getByRole('button', { name: 'Make it searchable' }).click();
  await expect(page.getByTestId('ocr-report')).toContainText('3 pages read', { timeout: 30_000 });
});

test('the real reader finds the words of a scan at their place, also on turned pages and sideways scans', async ({ page }, info) => {
  await open(page);
  const reachable = await page.evaluate(() => fetch('https://raw.githubusercontent.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models/main/recognition/ppocrv6_tiny_dict.txt').then(r => r.ok, () => false));
  test.skip(!reachable, 'the OCR models cannot be downloaded here');
  const upright = await scanPicture(page), side = await scanPicture(page, 270);

  const doc = await PDFDocument.create();
  const img = await doc.embedJpg(upright);
  doc.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
  // The same picture stored sideways, with /Rotate 90 turning it upright, and a CropBox offset.
  const turned = doc.addPage([900, 700]);
  turned.drawImage(await doc.embedJpg(side), { x: 30, y: 40, width: 842, height: 595 });
  turned.setCropBox(30, 40, 842, 595);
  turned.setRotation(degrees(90));
  const path = info.outputPath('scan.pdf');
  writeFileSync(path, await doc.save());

  await page.locator('#file-input').setInputFiles(path);
  await page.getByRole('button', { name: 'Make it searchable' }).click();
  await expect(page.getByTestId('ocr-report')).toContainText('2 pages read', { timeout: 90_000 });
  const pdf = await download(page, /scan-searchable\.pdf/);
  for (const n of [1, 2]) {
    const runs = await pdfTextAt(pdf, n);
    expect(runs.map(r => r.str).join(' ').replace(/\s+/g, ' ')).toContain('Surat Keterangan');
    for (const [word, line] of [['Surat', 0], ['Ketua', 1], ['menerangkan', 2]] as const) {
      const run = runs.find(r => r.str.includes(word))!;
      expect(Math.abs(run.x - 150 * 0.48), `${word} on page ${n}`).toBeLessThan(8);
      expect(Math.abs(run.y - (300 + line * 80) * 0.48), `${word} on page ${n}`).toBeLessThan(4);
    }
    // The last word ends where the printed line ends.
    const last = runs.filter(r => Math.abs(r.y - 460 * 0.48) < 4).pop()!;
    expect(Math.abs(last.x + last.width - 742 * 0.48), `line end on page ${n}`).toBeLessThan(8);
  }
  // The scan itself is not re-encoded.
  expect(pdf.includes(upright)).toBe(true);

  // A sideways scan without /Rotate: read after turning right.
  const doc2 = await PDFDocument.create();
  doc2.addPage([842, 595]).drawImage(await doc2.embedJpg(side), { x: 0, y: 0, width: 842, height: 595 });
  const path2 = info.outputPath('side.pdf');
  writeFileSync(path2, await doc2.save());
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.locator('#file-input').setInputFiles(path2);
  await page.getByLabel('Text direction on the pages').selectOption('90');
  await page.getByRole('button', { name: 'Make it searchable' }).click();
  await expect(page.getByTestId('ocr-report')).toContainText('1 page read', { timeout: 60_000 });
  const surat = (await pdfTextAt(await download(page, /side-searchable\.pdf/))).find(r => r.str.includes('Surat'))!;
  expect(Math.abs(surat.x - 300 * 0.48)).toBeLessThan(4);
  expect(Math.abs(surat.y - (595 - 150 * 0.48))).toBeLessThan(8);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }, info) => {
    await open(page, '/id/tools/pdf-ocr/', { pages: [[line('Halo dunia', 150, 100, 100, 12)]] });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('PDF Bisa Dicari (OCR)');
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    const path = info.outputPath('kosong.pdf');
    writeFileSync(path, await doc.save());
    await page.locator('#file-input').setInputFiles(path);
    await expect(page.getByTestId('ocr-summary')).toHaveText('1 halaman, belum ada yang berisi teks', { timeout: 30_000 });
    await page.getByRole('button', { name: 'Jadikan bisa dicari' }).click();
    await expect(page.getByTestId('ocr-report')).toContainText('1 halaman dibaca, 2 kata');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
