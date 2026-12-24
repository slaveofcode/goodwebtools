/**
 * A small flowing-text PDF writer on top of pdf-lib, shared by the CV maker and
 * the job application letter. It lays text out top to bottom on A4, wraps it to
 * the content width and starts a new page when it runs out of room. Text is real
 * (selectable, ATS-readable) and set in the standard Helvetica family, whose
 * WinAnsi character set covers Indonesian and the Western European accents.
 */
import type { PDFDocument, PDFFont, PDFPage } from 'pdf-lib';

export const A4: [number, number] = [595.28, 841.89];

/** Wrap `text` into lines no wider than `width`, as measured by `measure`. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const para of text.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { out.push(''); continue; }
    let line = '';
    for (let word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= width) { line = candidate; continue; }
      if (line) out.push(line);
      line = '';
      // A single word wider than the line: break it by characters.
      while (measure(word) > width && word.length > 1) {
        let n = word.length - 1;
        while (n > 1 && measure(word.slice(0, n)) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

const LOOKALIKE: Record<string, string> = {
  '\u2010': '-', '\u2011': '-', '\u2012': '-', '\u2015': '—', '\u2212': '-',
  '\u00a0': ' ', '\u2007': ' ', '\u202f': ' ', '\u2009': ' ', '\t': ' ',
  '\u2032': "'", '\u2033': '"', '\u2190': '<-', '\u2192': '->', '\u2713': 'v', '\u2714': 'v',
};

/** Keep characters the font can draw, map common look-alikes, drop the rest (emoji…). */
export function pdfSafe(text: string, supported: Set<number>): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (supported.has(cp) || ch === '\n') { out += ch; continue; }
    const alt = LOOKALIKE[ch];
    if (alt !== undefined && [...alt].every(c => supported.has(c.codePointAt(0)!))) out += alt;
  }
  return out;
}

export type FontName = 'regular' | 'bold' | 'italic';
export type RGB = [number, number, number];
export interface TextOpts {
  size?: number;
  font?: FontName;
  color?: RGB;
  indent?: number;
  align?: 'left' | 'center';
  /** Extra space after the block, in points. */
  after?: number;
  lineHeight?: number;
}

/** "#1d4ed8" → [r, g, b] in 0..1. */
export function hexToRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const n = parseInt(m[1], 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export class FlowPdf {
  page!: PDFPage;
  y = 0;
  readonly margin: number;
  private safe = new Map<FontName, Set<number>>();

  private constructor(
    readonly doc: PDFDocument,
    readonly fonts: Record<FontName, PDFFont>,
    private readonly rgb: (r: number, g: number, b: number) => ReturnType<typeof import('pdf-lib')['rgb']>,
    margin: number,
  ) {
    this.margin = margin;
    for (const k of Object.keys(fonts) as FontName[]) this.safe.set(k, new Set(fonts[k].getCharacterSet()));
    this.newPage();
  }

  static async create(opts: { margin?: number; title?: string } = {}): Promise<FlowPdf> {
    const lib = await import('pdf-lib');
    const doc = await lib.PDFDocument.create();
    if (opts.title) doc.setTitle(opts.title);
    doc.setProducer('GoodWebTools');
    const fonts = {
      regular: await doc.embedFont(lib.StandardFonts.Helvetica),
      bold: await doc.embedFont(lib.StandardFonts.HelveticaBold),
      italic: await doc.embedFont(lib.StandardFonts.HelveticaOblique),
    };
    return new FlowPdf(doc, fonts, lib.rgb, opts.margin ?? 50);
  }

  /** Space kept free on the right (e.g. beside a photo), in points. */
  rightInset = 0;

  get width(): number { return A4[0] - this.margin * 2 - this.rightInset; }

  newPage(): void {
    this.page = this.doc.addPage(A4);
    this.y = A4[1] - this.margin;
  }

  /** Start a new page unless `h` points still fit. */
  ensure(h: number): void {
    if (this.y - h < this.margin) this.newPage();
  }

  clean(s: string, font: FontName = 'regular'): string {
    return pdfSafe(s, this.safe.get(font)!);
  }

  measure(s: string, size: number, font: FontName = 'regular'): number {
    return this.fonts[font].widthOfTextAtSize(s, size);
  }

  space(h: number): void { this.y -= h; }

  text(str: string, o: TextOpts = {}): void {
    const size = o.size ?? 10, font = o.font ?? 'regular', indent = o.indent ?? 0;
    const lh = size * (o.lineHeight ?? 1.35);
    const lines = wrapText(this.clean(str, font), this.width - indent, s => this.measure(s, size, font));
    for (const line of lines) {
      this.ensure(lh);
      this.y -= lh;
      if (line) {
        const w = this.measure(line, size, font);
        const x = o.align === 'center' ? this.margin + (this.width - w) / 2 : this.margin + indent;
        this.page.drawText(line, { x, y: this.y + size * 0.25, size, font: this.fonts[font], color: this.rgb(...(o.color ?? [0, 0, 0])) });
      }
    }
    this.y -= o.after ?? 0;
  }

  /** A line with `left` on the left (wrapped if needed) and `right` flush right. */
  row(left: string, right: string, o: TextOpts & { rightFont?: FontName; rightColor?: RGB } = {}): void {
    const size = o.size ?? 10, font = o.font ?? 'regular', rf = o.rightFont ?? 'regular';
    const r = this.clean(right, rf);
    const rw = r ? this.measure(r, size, rf) : 0;
    const lh = size * (o.lineHeight ?? 1.35);
    const lines = wrapText(this.clean(left, font), this.width - (rw ? rw + 12 : 0), s => this.measure(s, size, font));
    lines.forEach((line, i) => {
      this.ensure(lh);
      this.y -= lh;
      const base = this.y + size * 0.25;
      if (line) this.page.drawText(line, { x: this.margin, y: base, size, font: this.fonts[font], color: this.rgb(...(o.color ?? [0, 0, 0])) });
      if (i === 0 && r) this.page.drawText(r, { x: this.margin + this.width - rw, y: base, size, font: this.fonts[rf], color: this.rgb(...(o.rightColor ?? o.color ?? [0, 0, 0])) });
    });
    this.y -= o.after ?? 0;
  }

  bullet(str: string, o: TextOpts = {}): void {
    const size = o.size ?? 10, indent = (o.indent ?? 0) + 12;
    const lh = size * (o.lineHeight ?? 1.35);
    this.ensure(lh);
    const top = this.y;
    const startPage = this.page;
    this.text(str, { ...o, indent });
    startPage.drawText('•', { x: this.margin + indent - 10, y: top - lh + size * 0.25, size, font: this.fonts.regular, color: this.rgb(...(o.color ?? [0, 0, 0])) });
  }

  rule(color: RGB = [0.6, 0.6, 0.6], thickness = 0.75, after = 4): void {
    this.ensure(thickness + after);
    this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.margin + this.width, y: this.y }, thickness, color: this.rgb(...color) });
    this.y -= after;
  }

  async image(bytes: Uint8Array, kind: 'png' | 'jpg', w: number, h: number, x: number, yTop: number): Promise<void> {
    const img = kind === 'png' ? await this.doc.embedPng(bytes) : await this.doc.embedJpg(bytes);
    this.page.drawImage(img, { x, y: yTop - h, width: w, height: h });
  }

  save(): Promise<Uint8Array> { return this.doc.save(); }
}

/** data:image/...;base64,... → bytes + kind, or null when it isn't a PNG/JPEG data URL. */
export function dataUrlImage(url: string): { bytes: Uint8Array; kind: 'png' | 'jpg' } | null {
  const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url);
  if (!m) return null;
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, kind: m[1].toLowerCase() === 'png' ? 'png' : 'jpg' };
}
