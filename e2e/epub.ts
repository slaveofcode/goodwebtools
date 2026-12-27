import { strToU8, zipSync } from 'fflate';

const page = (body: string, title: string) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><link rel="stylesheet" href="s.css"/><script>document.write("BAD")</script></head><body>${body}</body></html>`;

/** A small two-chapter book with a contents list, links, a script and some long text. */
export function makeEpub(extra: Record<string, string> = {}): Uint8Array<ArrayBuffer> {
  const files: Record<string, string> = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="O/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    'O/c.opf': '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Buku &amp; Uji</dc:title><dc:creator>Penulis Satu</dc:creator><dc:language>id</dc:language><dc:identifier id="i">x</dc:identifier></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/><item id="n" href="n.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="s" href="s.css" media-type="text/css"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
    'O/s.css': 'h1{color:#c00} p{text-align:justify}',
    'O/n.xhtml': page('<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="a.xhtml">Bab Satu</a><ol><li><a href="a.xhtml#s2">Bagian Dua</a></li></ol></li><li><a href="b.xhtml">Bab Dua</a></li></ol></nav>', 'nav'),
    'O/a.xhtml': page(`<h1>Bab Satu</h1><p>“Halo” é ü. Привет.</p><p>${'Ini paragraf panjang yang mengisi halaman. '.repeat(200)}</p><p><a href="b.xhtml">ke bab dua</a> <a href="https://example.com/">web</a></p><h2 id="s2">Bagian Dua</h2><p>isi bagian</p>`, 'a'),
    'O/b.xhtml': page('<h1>Bab Dua</h1><p>Teks <i>miring</i> dan <b>tebal</b>.</p>', 'b'),
    ...extra,
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}
