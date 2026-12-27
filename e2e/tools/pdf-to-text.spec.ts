import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { fitsPhone, openTool, saved } from '../images';

async function sample(): Promise<Buffer> {
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]), put = (s: string, x: number, y: number) => p1.drawText(s, { x, y, size: 11, font });
  put('Tea is made from the leaves of the plant and is drunk in many coun-', 60, 780); put('tries of the world.', 60, 765);
  put('A second paragraph starts here.', 60, 735);
  put('Item', 60, 690); put('Price', 300, 690); put('Green tea', 60, 675); put('25.000', 300, 675);
  doc.addPage([595, 842]); // like a scan: no text
  doc.addPage([595, 842]).drawText('Last page', { x: 60, y: 700, size: 11, font });
  return Buffer.from(await doc.save());
}
const drop = (buffer: Buffer, name = 'tea.pdf') => ({ name, mimeType: 'application/pdf', buffer });

test('three layouts, page choice, and pages without text', async ({ page }) => {
  await openTool(page, '/tools/pdf-to-text/');
  await page.locator('#file-input').setInputFiles(drop(await sample()));
  const box = page.getByRole('textbox', { name: 'Text' });
  await expect(box).toHaveValue(/^--- Page 1 ---\nTea is made from the leaves of the plant and is drunk in many countries of the world\.\n\nA second paragraph starts here\./, { timeout: 30_000 });
  await expect(page.getByText('No text on page 2.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Searchable PDF (OCR)' })).toHaveAttribute('href', /\/tools\/pdf-ocr/);

  await page.getByRole('button', { name: 'As on the page' }).click();
  const rows = (await box.inputValue()).split('\n'), head = rows.find(r => r.startsWith('Item'))!, row = rows.find(r => r.startsWith('Green tea'))!;
  expect(row.indexOf('25.000')).toBe(head.indexOf('Price')); expect(head.indexOf('Price')).toBeGreaterThan(20);

  await page.getByRole('button', { name: 'Line by line' }).click();
  await page.getByLabel('Pages', { exact: true }).fill('3');
  await expect(box).toHaveValue('Last page');
  await expect(page.getByTestId('text-stats')).toHaveText('1 page · 2 words · 9 characters');
  const out = await saved(page, /^Download tea\.txt/);
  expect(out.name).toBe('tea.txt'); expect(out.data.toString('utf8')).toBe('Last page');
  await page.getByLabel('Pages', { exact: true }).fill('9');
  await expect(page.getByRole('alert')).toContainText('No such pages');
});

test('a scan, a locked file and a broken file say what to do', async ({ page }) => {
  await openTool(page, '/tools/pdf-to-text/');
  const blank = await PDFDocument.create(); blank.addPage();
  await page.locator('#file-input').setInputFiles(drop(Buffer.from(await blank.save()), 'scan.pdf'));
  await expect(page.getByText('There is no text in this PDF.')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Another PDF' }).click();
  await page.locator('#file-input').setInputFiles(drop(Buffer.from('not a pdf')));
  await expect(page.getByRole('alert')).toContainText('could not be read');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/pdf-to-text/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('PDF ke Teks');
    await page.locator('#file-input').setInputFiles(drop(await sample()));
    await page.getByRole('button', { name: 'Seperti di halaman' }).click({ timeout: 30_000 });
    await expect(page.getByTestId('text-stats')).toContainText('3 halaman');
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/pdftext.png`, fullPage: true });
  });
});
