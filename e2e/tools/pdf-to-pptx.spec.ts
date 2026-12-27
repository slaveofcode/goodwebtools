import { test, expect } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { colorName, fitsPhone, makeImage, openTool, pixels, saved } from '../images';

async function sample(photo: Buffer): Promise<Buffer> {
  const doc = await PDFDocument.create(), bold = await doc.embedFont(StandardFonts.HelveticaBold), serif = await doc.embedFont(StandardFonts.TimesRoman);
  const p = doc.addPage([960, 540]);
  p.drawRectangle({ x: 0, y: 440, width: 960, height: 100, color: rgb(0, 0, 1) });
  p.drawText('Quarterly report', { x: 60, y: 475, size: 40, font: bold, color: rgb(1, 1, 1) });
  ['Sales went up in every region,', 'and costs stayed the same.'].forEach((s, i) => p.drawText(s, { x: 60, y: 360 - i * 30, size: 24, font: serif }));
  p.drawImage(await doc.embedPng(photo), { x: 600, y: 60, width: 300, height: 300 });
  doc.addPage([960, 540]).drawText('Only text here', { x: 60, y: 400, size: 24, font: serif });
  doc.addPage([960, 540]).drawImage(await doc.embedPng(photo), { x: 0, y: 0, width: 960, height: 540 }); // a scan
  return Buffer.from(await doc.save());
}

test('text becomes text boxes and is gone from the background', async ({ page }) => {
  await openTool(page, '/tools/pdf-to-pptx/');
  const photo = await makeImage(page, 80, 80, "ctx.fillStyle='red';ctx.fillRect(0,0,w,h);ctx.fillStyle='lime';ctx.fillRect(0,0,w/2,h)");
  await page.locator('#file-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: await sample(photo) });
  await page.getByRole('button', { name: 'Make the PowerPoint' }).click({ timeout: 30_000 });
  const done = page.getByTestId('pptx-done');
  await expect(done).toContainText('Done: 3 slides', { timeout: 60_000 });
  await expect(done).toContainText('2 slides with editable text (3 text boxes).'); await expect(done).toContainText('page 3.');
  const out = await saved(page, /^Download report\.pptx/);
  if (process.env.SHOT) (await import('fs')).writeFileSync(`${process.env.SHOT}/report.pptx`, out.data);
  expect(out.name).toBe('report.pptx');
  const files = unzipSync(new Uint8Array(out.data)), slide = (n: number) => strFromU8(files[`ppt/slides/slide${n}.xml`]);
  expect([...slide(1).matchAll(/<a:t>([^<]*)/g)].map(m => m[1])).toEqual(['Quarterly report', 'Sales went up in every region,', 'and costs stayed the same.']);
  expect(slide(1)).toMatch(/sz="4000" b="1"[^>]*><a:solidFill><a:srgbClr val="FFFFFF"/); expect(slide(1)).toContain('typeface="Times New Roman"');
  expect(slide(2)).toContain('<a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr>'); expect(slide(3)).toContain('<p:pic>');
  const back = await pixels(page, Buffer.from(files['ppt/media/image1.png'] ?? files['ppt/media/image1.jpeg']));
  expect([back.width, back.height]).toEqual([1600, 900]);
  // Where the title was, only the blue bar is left.
  for (let x = 100; x < 640; x += 3) for (let y = 60; y < 120; y += 5) expect(colorName(back.at(x, y))).toBe('blue');
  expect(colorName(back.at(1100, 550))).toBe('green'); expect(colorName(back.at(1400, 550))).toBe('red');
});

test('exact pictures, chosen pages, and a file that is not a PDF', async ({ page }) => {
  await openTool(page, '/tools/pdf-to-pptx/');
  await page.locator('#file-input').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('could not be converted', { timeout: 30_000 });
  const photo = await makeImage(page, 20, 20, "ctx.fillStyle='red';ctx.fillRect(0,0,w,h)");
  await page.locator('#file-input').setInputFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: await sample(photo) });
  await page.getByRole('button', { name: 'Exact pictures' }).click({ timeout: 30_000 });
  await page.getByLabel('Pages').fill('7');
  await expect(page.getByRole('button', { name: 'Make the PowerPoint' })).toBeDisabled();
  await page.getByLabel('Pages').fill('1');
  await page.getByRole('button', { name: 'Make the PowerPoint' }).click();
  await expect(page.getByTestId('pptx-done')).toContainText('Done: 1 slide,', { timeout: 60_000 });
  const files = unzipSync(new Uint8Array((await saved(page, /^Download report\.pptx/)).data));
  expect(strFromU8(files['ppt/slides/slide1.xml'])).not.toContain('<a:t>'); expect(Object.keys(files).filter(f => f.startsWith('ppt/slides/slide'))).toHaveLength(1);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 740 } });
  test('the Indonesian page reads in Bahasa and fits', async ({ page }) => {
    await openTool(page, '/id/tools/pdf-to-pptx/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('PDF ke PowerPoint');
    const photo = await makeImage(page, 20, 20, "ctx.fillStyle='red';ctx.fillRect(0,0,w,h)");
    await page.locator('#file-input').setInputFiles({ name: 'laporan.pdf', mimeType: 'application/pdf', buffer: await sample(photo) });
    await page.getByRole('button', { name: 'Buat PowerPoint' }).click({ timeout: 30_000 });
    await expect(page.getByTestId('pptx-done')).toContainText('Selesai: 3 slide', { timeout: 60_000 });
    await fitsPhone(page);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}/pptx.png`, fullPage: true });
  });
});
