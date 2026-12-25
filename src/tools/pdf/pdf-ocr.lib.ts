// Searchable PDF: the words the OCR engine read are written as invisible text over
// the untouched page. The font has no visible glyphs and maps every UTF-16 code to
// itself (the way Tesseract does it), so any script can be searched and copied.
import { PDFHexString, PDFName, PDFOperator, PDFOperatorNames, PDFNumber, PDFString, type PDFDocument, type PDFRef } from 'pdf-lib';
import type { OcrLine } from '@/tools/image/ocr.lib';
import { drawInView, pageView } from './page-view.lib';

/** A line of text on the page as shown: points, origin top-left. */
export interface ViewLine { text: string; x: number; y: number; w: number; h: number }

/** Pages with at least this many characters count as "already has text" (a scanner app's stamp has fewer). */
export const HAS_TEXT_CHARS = 30;

/** 1-based pages to read; an empty range means all of them. */
export function pagesToRead(range: string, count: number): number[] {
  const all = Array.from({ length: count }, (_, i) => i + 1);
  if (!range.trim()) return all;
  const parts = range.split(',').map(s => /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(s)).filter(m => m !== null);
  return all.filter(n => parts.some(m => {
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    return n >= Math.min(a, b) && n <= Math.max(a, b);
  }));
}

export const countText = (runs: string[]) => runs.join('').replace(/\s/g, '').length;

export const toViewLines = (lines: OcrLine[], scale: number): ViewLine[] =>
  lines.map(l => ({ text: l.text, x: l.box.x / scale, y: l.box.y / scale, w: l.box.width / scale, h: l.box.height / scale }));

/** Rough width of a character in a normal typeface, to guess where the words of a line start. */
function charWidth(ch: string): number {
  if (/[iljtfI.,:;'|!()[\]\s]/.test(ch)) return 0.28;
  if (/[mwMW@%]/.test(ch)) return 0.85;
  if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/.test(ch)) return 1;
  return /[A-Z]/.test(ch) ? 0.69 : 0.55;
}
const textWidth = (s: string) => [...s].reduce((w, ch) => w + charWidth(ch), 0);

/** Split a line into words spread over its box in proportion to their letters. */
export function placeWords(line: ViewLine): ViewLine[] {
  const text = line.text.trim();
  if (!text || line.w <= 0 || line.h <= 0) return [];
  const k = line.w / textWidth(text);
  const out: ViewLine[] = [];
  for (const m of text.matchAll(/\S+/g)) out.push({ text: m[0], x: line.x + textWidth(text.slice(0, m.index)) * k, y: line.y, w: textWidth(m[0]) * k, h: line.h });
  return out;
}

/** The smallest TrueType font: two empty glyphs, half an em wide. */
export function glyphlessFont(): Uint8Array {
  const u16 = (...v: number[]) => v.flatMap(n => [(n >> 8) & 255, n & 255]);
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const tables: [string, number[]][] = [
    ['glyf', [0, 0, 0, 0]],
    ['head', [...u32(0x10000), ...u32(0x10000), ...u32(0), ...u32(0x5f0f3cf5), ...u16(0, 1000), ...Array(16).fill(0), ...u16(0, 0, 500, 1000, 0, 8, 2, 0, 0)]],
    ['hhea', [...u32(0x10000), ...u16(800, -200, 0, 500, 0, 0, 500, 1, 0, 0, 0, 0, 0, 0, 0, 1)]],
    ['hmtx', u16(500, 0, 0)],
    ['loca', u16(0, 0, 0)],
    ['maxp', [...u32(0x10000), ...u16(2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]],
  ];
  const sum = (b: number[]) => { let s = 0; for (let i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0)) >>> 0; return s; };
  const dir: number[] = [], body: number[] = [];
  let headAt = 0;
  for (const [tag, data] of tables) {
    const padded = [...data, ...Array((4 - (data.length % 4)) % 4).fill(0)];
    const at = 12 + tables.length * 16 + body.length;
    if (tag === 'head') headAt = at;
    dir.push(...[...tag].map(c => c.charCodeAt(0)), ...u32(sum(padded)), ...u32(at), ...u32(data.length));
    body.push(...padded);
  }
  const font = [...u32(0x10000), ...u16(tables.length, 64, 2, 32), ...dir, ...body];
  font.splice(headAt + 8, 4, ...u32((0xb1b0afba - sum(font)) >>> 0)); // checkSumAdjustment
  return Uint8Array.from(font);
}

const TO_UNICODE = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def
/CMapName /Adobe-Identity-UCS def
/CMapType 2 def
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
1 beginbfrange
<0000> <FFFF> <0000>
endbfrange
endcmap
CMapName currentdict /CMap defineresource pop
end
end`;

function embedInvisibleFont(doc: PDFDocument): PDFRef {
  const { context: ctx } = doc;
  const name = 'GlyphLessFont';
  const data = glyphlessFont();
  const gids = new Uint8Array(0x20000);
  for (let i = 1; i < gids.length; i += 2) gids[i] = 1; // every character uses glyph 1
  const descriptor = ctx.register(ctx.obj({
    Type: 'FontDescriptor', FontName: name, Flags: 5, FontBBox: [0, 0, 500, 1000], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 800, StemV: 80,
    FontFile2: ctx.register(ctx.flateStream(data, { Length1: data.length })),
  }));
  const descendant = ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'CIDFontType2', BaseFont: name, DW: 500, FontDescriptor: descriptor,
    CIDToGIDMap: ctx.register(ctx.flateStream(gids)),
    CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 },
  }));
  return ctx.register(ctx.obj({
    Type: 'Font', Subtype: 'Type0', BaseFont: name, Encoding: 'Identity-H', DescendantFonts: [descendant], ToUnicode: ctx.register(ctx.flateStream(TO_UNICODE)),
  }));
}

const utf16Hex = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('');
const num = (v: number) => PDFNumber.of(Math.round(v * 1000) / 1000);

/**
 * Write the lines read on each page (by 0-based page index) as invisible text.
 * `extraRotation`: how far the page was turned clockwise, on top of its own
 * rotation, before it was read (for scans whose text runs sideways).
 */
export async function addTextLayers(doc: PDFDocument, layers: Map<number, ViewLine[]>, extraRotation = 0): Promise<Uint8Array> {
  let font: PDFRef | null = null;
  doc.getPages().forEach((page, i) => {
    const lines = layers.get(i)?.map(placeWords).filter(w => w.length) ?? [];
    if (!lines.length) return;
    font ??= embedInvisibleFont(doc);
    const view = pageView(page, extraRotation);
    drawInView(page, view, () => {
      const key = page.node.newFontDictionary('OcrText', font!);
      const op = (name: PDFOperatorNames, ...args: (PDFName | PDFNumber | PDFHexString)[]) => page.pushOperators(PDFOperator.of(name, args));
      op(PDFOperatorNames.BeginText);
      op(PDFOperatorNames.SetTextRenderingMode, num(3)); // invisible
      for (const words of lines) {
        words.forEach((word, w) => {
          const next = words[w + 1];
          const text = next ? `${word.text} ` : word.text;
          const width = next ? next.x - word.x : word.w; // the space reaches the next word
          op(PDFOperatorNames.SetFontAndSize, key, num(word.h));
          op(PDFOperatorNames.SetTextHorizontalScaling, num((width / (text.length * 0.5 * word.h)) * 100));
          op(PDFOperatorNames.SetTextMatrix, num(1), num(0), num(0), num(1), num(word.x), num(view.height - word.y - word.h * 0.83));
          op(PDFOperatorNames.ShowText, PDFHexString.of(utf16Hex(text)));
        });
      }
      op(PDFOperatorNames.EndText);
    });
  });
  return doc.save({ updateFieldAppearances: false });
}
