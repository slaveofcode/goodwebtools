// EPUB to PDF with MuPDF: it lays the book out on pages of a fixed size and writes real
// text with embedded fonts. Scripts in a book are ignored. Runs in epub-pdf.worker.ts.
import { strFromU8, unzipSync } from 'fflate';
import type * as Mupdf from 'mupdf';

export interface EpubFacts {
  title: string;
  author: string;
  /** protected against copying (DRM): the text itself is encrypted */
  locked: boolean;
  /** every page is a fixed picture-like layout (comics, children's books) */
  fixed: boolean;
  /** scripts in the text for which there are no letters */
  scripts: string[];
}
export interface EpubPdfOptions {
  /** points */
  width: number; height: number; size: number; margin: number;
  font: 'book' | 'serif' | 'sans';
  /** line height, null = as in the book */
  spacing: number | null;
  numbers: boolean;
}

const MISSING: [string, RegExp][] = [
  ['Arabic', /[\u0600-\u06ff\u0750-\u077f]/], ['Hebrew', /[\u0590-\u05ff]/], ['Thai', /[\u0e00-\u0e7f]/], ['Hindi and other Indian scripts', /[\u0900-\u0dff]/],
  ['Javanese and Balinese script', /[\ua980-\ua9df]|[\u1b00-\u1b7f]/], ['emoji', /\p{Extended_Pictographic}(?<![\u00a9\u00ae\u2122\u203c-\u21ff\u2600-\u27bf])/u],
];
/** These only scramble the fonts inside the book; the text is open. */
const FONT_ONLY = /idpf\.org\/2008\/embedding|ns\.adobe\.com\/pdf\/enc#RC/;

const unescape = (s: string) => s.replace(/<[^>]*>/g, '').replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) =>
  h ? String.fromCodePoint(Math.min(0x10ffff, parseInt(h, 16))) : d ? String.fromCodePoint(Math.min(0x10ffff, +d)) : ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[n] ?? m).trim();

export function inspectEpub(bytes: Uint8Array): EpubFacts {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes, { filter: f => /^META-INF\/|\.(?:opf|x?html?)$/i.test(f.name) }); } catch { throw new Error('not-epub'); }
  const text = (name: string) => (files[name] ? strFromU8(files[name]) : '');
  const opfName = /full-path\s*=\s*["']([^"']+)/.exec(text('META-INF/container.xml'))?.[1];
  if (!opfName) throw new Error('not-epub');
  const opf = text(opfName) || text(decodeURIComponent(opfName));
  const tag = (name: string) => unescape(new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i').exec(opf)?.[1] ?? '');
  const methods = [...text('META-INF/encryption.xml').matchAll(/EncryptionMethod[^>]*Algorithm\s*=\s*["']([^"']+)/g)].map(m => m[1]);
  const scripts = new Set<string>();
  for (const [name, data] of Object.entries(files)) {
    if (!/html?$/i.test(name)) continue;
    const body = strFromU8(data).replace(/<[^>]*>/g, '');
    for (const [label, test] of MISSING) if (!scripts.has(label) && test.test(body)) scripts.add(label);
  }
  return {
    title: tag('title'), author: tag('creator'), locked: !!files['META-INF/rights.xml'] || methods.some(m => !FONT_ONLY.test(m)),
    fixed: /rendition:layout["'][^>]*>\s*pre-paginated/i.test(opf), scripts: MISSING.map(m => m[0]).filter(l => scripts.has(l)),
  };
}

type Lib = typeof Mupdf;
interface Place { page: number; y: number }
type Item = NonNullable<ReturnType<Mupdf.Document['loadOutline']>>[number];

export function convertEpub(mupdf: Lib, epub: Uint8Array, o: EpubPdfOptions, onProgress?: (done: number) => void): { bytes: Uint8Array<ArrayBuffer>; pages: number } {
  // A destination counts pages from the start of its chapter; resolveLink counts them from the start of the book.
  const placeOf = (l: string | Mupdf.Link): Place => { const { y } = book.resolveLinkDestination(l); return { page: book.resolveLink(l), y: Number.isFinite(y) ? y : 0 }; };
  const css = [`@page{margin:${o.margin}pt}`];
  if (o.font !== 'book') css.push(`*{font-family:${o.font === 'serif' ? 'serif' : 'sans-serif'} !important}`);
  if (o.spacing) css.push(`*{line-height:${o.spacing} !important}`);
  mupdf.setUserCSS(css.join('\n'));
  const book = mupdf.Document.openDocument(epub, 'application/epub+zip');
  try {
    book.layout(o.width, o.height, o.size);
    const pages = book.countPages();
    if (!pages) throw new Error('empty');
    const buffer = new mupdf.Buffer(), writer = new mupdf.DocumentWriter(buffer, 'pdf', 'compress');
    const links: { page: number; box: Mupdf.Rect; uri?: string; to?: Place }[] = [];
    const font = o.numbers ? new mupdf.Font('Helvetica') : null;
    for (let i = 0; i < pages; i++) {
      const page = book.loadPage(i), device = writer.beginPage([0, 0, o.width, o.height]);
      page.run(device, mupdf.Matrix.identity);
      if (font) {
        const label = String(i + 1), size = 9, wide = [...label].reduce((s, c) => s + font.advanceGlyph(font.encodeCharacter(c.charCodeAt(0)), 0), 0) * size;
        const text = new mupdf.Text();
        text.showString(font, [size, 0, 0, -size, (o.width - wide) / 2, o.height - Math.max(14, o.margin * 0.45)], label);
        device.fillText(text, mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, [0.35], 1);
        text.destroy();
      }
      writer.endPage();
      for (const l of page.getLinks()) {
        const box = l.getBounds();
        if (l.isExternal()) { if (/^(https?|mailto):/i.test(l.getURI())) links.push({ page: i, box, uri: l.getURI() }); } else links.push({ page: i, box, to: placeOf(l) });
      }
      page.destroy();
      onProgress?.(((i + 1) / pages) * 0.9);
    }
    writer.close();

    // Links, bookmarks and the title are not part of the drawing, so they are added to the finished file.
    const pdf = mupdf.Document.openDocument(buffer.asUint8Array().slice(), 'application/pdf') as Mupdf.PDFDocument;
    const uriOf = ({ page, y }: Place) => pdf.formatLinkURI({ type: 'XYZ', chapter: 0, page, x: 0, y, width: 0, height: 0, zoom: 0 });
    const good = (n: number) => Number.isFinite(n) && n >= 0 && n < pages;
    for (const l of links) {
      if (!l.uri && !(l.to && good(l.to.page))) continue;
      pdf.loadPage(l.page).createLink(l.box, l.uri ?? uriOf(l.to!));
    }
    const outline = book.loadOutline();
    if (outline?.length) {
      const it = pdf.outlineIterator();
      const add = (list: Item[]) => {
        for (const x of list) {
          const at = x.uri ? placeOf(x.uri) : null;
          it.insert({ title: x.title?.replace(/\s+/g, ' ').trim() || '–', uri: at && good(at.page) ? uriOf(at) : undefined, open: false });
          if (x.down?.length) { it.prev(); it.down(); add(x.down); it.up(); it.next(); }
        }
      };
      add(outline);
      it.destroy();
    }
    for (const k of ['info:Title', 'info:Author']) { const v = book.getMetaData(k); if (v) pdf.setMetaData(k, v); }
    const bytes = pdf.saveToBuffer('compress,garbage').asUint8Array().slice() as Uint8Array<ArrayBuffer>;
    pdf.destroy();
    onProgress?.(1);
    return { bytes, pages };
  } finally {
    book.destroy();
    mupdf.setUserCSS('');
  }
}
