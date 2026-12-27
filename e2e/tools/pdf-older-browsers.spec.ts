import { test, expect } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { waitForHydration } from '../hydration';

// Browsers from early 2024 (Safari 17, Chrome 110) lack these. pdf.js uses all of them.
const older = `
  for (const k of ['toHex', 'toBase64']) delete Uint8Array.prototype[k];
  for (const k of ['fromHex', 'fromBase64']) delete Uint8Array[k];
  for (const C of [Map, WeakMap]) for (const k of ['getOrInsert', 'getOrInsertComputed']) delete C.prototype[k];
  for (const k of ['transfer', 'transferToFixedLength']) delete ArrayBuffer.prototype[k];
  delete Math.sumPrecise; delete Promise.try; delete Promise.withResolvers; delete URL.parse; delete self.Iterator;
`;

async function samplePdf() {
  const doc = await PDFDocument.create(), page = doc.addPage([400, 300]), font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Name', { x: 30, y: 200, size: 20, font });
  page.drawText('Total', { x: 230, y: 200, size: 20, font });
  return { name: 'table.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}

for (const browser of ['current', 'older']) {
  test.describe(`PDF tools in a ${browser} browser`, () => {
    test.use({ serviceWorkers: 'block' });
    test.beforeEach(async ({ page, context }) => {
      if (browser === 'current') return;
      await page.addInitScript(older);
      // The worker has its own globals: take them away as it starts (dev server: its first import; build: the bundle).
      await context.route(/pdf\.worker[\w.-]*\.js|pdfjs\.worker-[\w-]+\.js|older-browsers\.ts/, async route => {
        const res = await route.fetch();
        await route.fulfill({ response: res, body: `${older}\n${await res.text()}` });
      });
    });

    test('PDF to Excel reads the table', async ({ page }) => {
      await page.goto('/tools/pdf-to-excel/');
      const input = page.locator('main input[type=file]').first();
      await waitForHydration(input);
      await input.setInputFiles(await samplePdf());
      await page.getByRole('button', { name: /extract/i }).click();
      await expect(page.locator('main table').getByText('Total')).toBeVisible({ timeout: 20000 });
      await expect(page.locator('main [role=alert]')).toHaveCount(0);
    });

    test('PDF to Image draws the page', async ({ page }) => {
      await page.goto('/tools/pdf-to-image/');
      const input = page.locator('main input[type=file]').first();
      await waitForHydration(input);
      await input.setInputFiles(await samplePdf());
      const img = page.locator('main img[src^="blob:"]').first();
      await expect(img).toBeVisible({ timeout: 20000 });
      // Not an empty page: some of it is dark.
      expect(await img.evaluate(async (el: HTMLImageElement) => {
        await el.decode();
        const c = document.createElement('canvas'); c.width = el.naturalWidth; c.height = el.naturalHeight;
        const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(el, 0, 0);
        return g.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v < 100);
      })).toBe(true);
    });
  });
}
