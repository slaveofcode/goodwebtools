import { describe, it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, degrees } from 'pdf-lib';
import { addTextLayers, countText, glyphlessFont, pagesToRead, placeWords, toViewLines, type ViewLine } from './pdf-ocr.lib';

const JPG = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

describe('pagesToRead', () => {
  it('reads the range, dropping pages that do not exist', () => {
    expect(pagesToRead('2-4, 9', 5)).toEqual([2, 3, 4]);
    expect(pagesToRead('', 3)).toEqual([1, 2, 3]);
    expect(pagesToRead('abc', 3)).toEqual([]);
  });
  it('does not expand a silly range', () => {
    expect(pagesToRead('1-999999999', 3)).toEqual([1, 2, 3]);
  });
});

it('countText ignores spaces', () => expect(countText(['Scanned with ', ' App\n'])).toBe(14));

describe('placeWords', () => {
  const line: ViewLine = { text: 'mmmm iiii tinggal', x: 10, y: 20, w: 170, h: 12 };
  it('covers the line box and gives wide words more room', () => {
    const words = placeWords(line);
    expect(words.map(w => w.text)).toEqual(['mmmm', 'iiii', 'tinggal']);
    expect(words[0].x).toBe(10);
    const last = words[2];
    expect(last.x + last.w).toBeCloseTo(180);
    expect(words[0].w).toBeGreaterThan(words[1].w * 2);
    expect(words[1].x).toBeGreaterThan(words[0].x + words[0].w);
  });
  it('skips empty lines and boxes', () => {
    expect(placeWords({ ...line, text: '  ' })).toEqual([]);
    expect(placeWords({ ...line, w: 0 })).toEqual([]);
  });
});

it('scales engine boxes to points on the page', () => {
  expect(toViewLines([{ text: 'a', confidence: 1, box: { x: 100, y: 200, width: 50, height: 20 } }], 2)).toEqual([{ text: 'a', x: 50, y: 100, w: 25, h: 10 }]);
});

it('the glyphless font is a TrueType file with valid table checksums', () => {
  const f = glyphlessFont();
  const v = new DataView(f.buffer);
  expect(v.getUint32(0)).toBe(0x00010000);
  let sum = 0;
  for (let i = 0; i < f.length; i += 4) sum = (sum + v.getUint32(i)) >>> 0;
  expect(sum).toBe(0xb1b0afba);
});

async function extract(bytes: Uint8Array, n = 1) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const page = await (await pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 }).promise).getPage(n);
  const vp = page.getViewport({ scale: 1 });
  const items = (await page.getTextContent()).items.flatMap(i => ('str' in i ? [i] : []));
  return { text: items.map(i => i.str + (i.hasEOL ? '\n' : '')).join(''), at: (word: string) => {
    const i = items.find(x => x.str.includes(word))!;
    return { p: vp.convertToViewportPoint(i.transform[4], i.transform[5]) as [number, number], width: i.width };
  } };
}

describe('addTextLayers', () => {
  const lines: ViewLine[] = [
    { text: 'Surat Keterangan', x: 50, y: 60, w: 160, h: 20 },
    { text: 'Harga ± Rp 5.000 漢字', x: 50, y: 100, w: 200, h: 20 },
  ];
  it.each([0, 90, 180, 270])('puts searchable words over the picture on a cropped page turned %i°', async rot => {
    const doc = await PDFDocument.create();
    const jpg = await doc.embedJpg(JPG);
    const p = doc.addPage([500, 700]);
    p.drawImage(jpg, { x: 0, y: 0, width: 500, height: 700 });
    p.setCropBox(40, 90, 400, 500);
    p.setRotation(degrees(rot));
    const src = await PDFDocument.load(await doc.save());
    const out = await addTextLayers(src, new Map([[0, lines]]));
    const got = await extract(out);
    expect(got.text).toContain('Surat Keterangan');
    expect(got.text).toContain('漢字');
    const { p: [x, y] } = got.at('Surat');
    expect(x).toBeCloseTo(50, 0);
    expect(y).toBeGreaterThan(70);
    expect(y).toBeLessThan(80);
  });
  it('follows text that runs sideways on the scan', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 600]);
    // Read with the page turned 90° clockwise: shown there at (50, 60), i.e. (60, 550) on the upright page.
    const got = await extract(await addTextLayers(doc, new Map([[0, [lines[0]]]]), 90));
    const { p: [x, y] } = got.at('Surat');
    expect(x).toBeGreaterThan(70); expect(x).toBeLessThan(80);
    expect(y).toBeCloseTo(550, 0);
  });
  it('leaves the picture and the other pages untouched', async () => {
    const doc = await PDFDocument.create();
    const jpg = await doc.embedJpg(JPG);
    doc.addPage([300, 300]).drawImage(jpg, { x: 0, y: 0, width: 300, height: 300 });
    doc.addPage([300, 300]);
    const out = await PDFDocument.load(await addTextLayers(await PDFDocument.load(await doc.save()), new Map([[0, lines]])));
    const image = out.context.enumerateIndirectObjects().map(([, o]) => o).find((o): o is PDFRawStream => o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))!;
    expect([...image.contents]).toEqual([...Uint8Array.from(atob(JPG), c => c.charCodeAt(0))]);
    expect(out.getPage(1).node.Contents()).toBeUndefined();
  });
});
