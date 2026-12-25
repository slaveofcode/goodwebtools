import { test, expect, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { waitForHydration } from '../hydration';
import { pdfTextAt } from '../pdf-text';

// HTML to PDF: the page sits in a sandboxed frame without scripts, and the browser's
// print makes the PDF. The print window can't be driven, so the test counts the call
// and prints the very same document with the browser's PDF output.
async function open(page: Page, url = '/tools/html-to-pdf/') {
  await page.goto(url);
  await waitForHydration(page.locator('#file-input'));
}
const frame = (page: Page) => page.getByTestId('html-preview');
const srcdoc = async (page: Page) => (await frame(page).getAttribute('srcdoc'))!;
async function toPdf(page: Page): Promise<Uint8Array> {
  const html = await srcdoc(page);
  const other = await page.context().newPage();
  await other.setContent(html);
  const pdf = await other.pdf({ preferCSSPageSize: true, printBackground: true });
  await other.close();
  return new Uint8Array(pdf);
}
const mm = (pt: number) => Math.round((pt / 72) * 25.4);

test('a file becomes a PDF of the chosen size with selectable text', async ({ page }) => {
  await open(page);
  await page.locator('#file-input').setInputFiles({ name: 'report.html', mimeType: 'text/html', buffer: Buffer.from('<h1>Sales report</h1><p style="break-before:page">Second page</p>') });
  await expect(frame(page).contentFrame().getByText('Sales report')).toBeVisible();
  await page.getByLabel('Paper size').selectOption('F4');
  await page.getByLabel('Orientation').selectOption('l');
  await page.getByLabel('Margins (mm)').fill('20');
  await page.getByRole('button', { name: 'Add extra CSS' }).click();
  await page.getByLabel('Extra CSS (optional)').fill('h1 { color: rgb(1, 2, 3) }');
  await expect.poll(() => frame(page).contentFrame().locator('h1').evaluate(e => getComputedStyle(e).color)).toBe('rgb(1, 2, 3)');

  const button = page.getByRole('button', { name: 'Save as PDF…' });
  await expect(button).toBeEnabled();
  await frame(page).evaluate((f: HTMLIFrameElement) => { f.contentWindow!.print = () => { document.body.dataset.printed = `${document.title}|${f.contentDocument!.title}`; }; });
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'report|report');
  await expect(page).not.toHaveTitle('report');

  const pdf = await toPdf(page);
  const pages = (await PDFDocument.load(pdf)).getPages();
  expect(pages).toHaveLength(2);
  expect([mm(pages[0].getWidth()), mm(pages[0].getHeight())]).toEqual([330, 215]);
  const words = await pdfTextAt(pdf, 1);
  const first = words.find(w => w.str.includes('Sales report'))!;
  expect(first.x).toBeGreaterThanOrEqual((20 / 25.4) * 72); // inside the margin
});

test('scripts never run and nothing is fetched until allowed', async ({ page }) => {
  const seen: string[] = [];
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route(/\.example\//, r => { seen.push(r.request().url()); return r.request().url().endsWith('.png') ? r.fulfill({ contentType: 'image/png', body: png }) : r.fulfill({ contentType: 'text/css', body: 'p{color:rgb(9, 9, 9)}' }); });
  const local: string[] = [];
  await page.route(/leak/, r => { local.push(r.request().url()); return r.abort(); });
  await open(page);
  await page.locator('textarea').first().fill(`<link rel="stylesheet" href="https://a.example/s.css"><link rel="preload" as="image" href="https://a.example/pre.png">
    <style>body{background:url(https://a.example/bg.png)}</style><img src="https://a.example/1.png" onerror="parent.document.body.dataset.hacked=1"><img src="leak/me.png" onerror="parent.document.body.dataset.hacked=1">
    <iframe src="https://a.example/frame"></iframe><meta http-equiv="refresh" content="0;url=https://a.example/go">
    <script>parent.document.body.dataset.hacked = 1; document.body.textContent = 'gone'</script><svg onload="parent.document.body.dataset.hacked=1"></svg><p>Still here</p><a href="https://a.example/link">a link</a>`);
  const inside = frame(page).contentFrame();
  await expect(inside.getByText('Still here')).toBeVisible();
  await expect(page.getByText('3 pictures, styles or fonts from other websites are blocked')).toBeVisible();
  await expect(page.getByText('1 file next to the page')).toBeVisible();
  await inside.getByText('a link').click({ force: true });
  await page.waitForTimeout(800);
  expect(seen).toEqual([]);
  expect(local).toEqual([]);
  expect(await page.locator('body').getAttribute('data-hacked')).toBeNull();
  expect(await frame(page).getAttribute('sandbox')).not.toContain('allow-scripts');

  await page.getByLabel('Load pictures, styles and fonts from other websites').check();
  await expect.poll(() => inside.locator('img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await expect.poll(() => inside.locator('p').evaluate(e => getComputedStyle(e).color)).toBe('rgb(9, 9, 9)');
  expect([...new Set(seen)].sort()).toEqual(['https://a.example/1.png', 'https://a.example/bg.png', 'https://a.example/s.css']);
  expect(await page.locator('body').getAttribute('data-hacked')).toBeNull();
});

test('the draft comes back after a reload, and Clear removes it', async ({ page }) => {
  await open(page);
  await page.locator('textarea').first().fill('<p>Draft text</p>');
  await expect(frame(page).contentFrame().getByText('Draft text')).toBeVisible();
  await page.reload();
  await expect(page.locator('textarea').first()).toHaveValue('<p>Draft text</p>');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(frame(page)).toHaveCount(0);
  await page.reload();
  await waitForHydration(page.locator('#file-input'));
  await expect(page.locator('textarea').first()).toHaveValue('');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await open(page, '/id/tools/html-to-pdf/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('HTML ke PDF');
    await page.getByRole('button', { name: 'Coba contoh' }).click();
    await expect(frame(page).contentFrame().getByText('Teks ini tetap bisa dipilih di PDF.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Simpan sebagai PDF…' })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
