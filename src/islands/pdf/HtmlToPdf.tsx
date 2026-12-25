import { useEffect, useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { TextArea } from '@/components/ui/TextArea';
import { buildPrintDocument, contentHeightPx, contentWidthPx, decodeHtmlFile, PAGE_SIZES, pageMm, safeFileTitle, type PageSize } from '@/tools/pdf/html-pdf.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  drop: string; dropSub: string; html: string; placeholder: string; addCss: string; css: string; example: string; clear: string;
  page: string; size: string; asHtml: string; orientation: string; portrait: string; landscape: string; margin: string; backgrounds: string; name: string; defaultName: string;
  preview: string; previewHint: string; empty: string; blocked: (n: number) => string; allow: string; allowHint: string; missing: (n: number) => string;
  print: string; stepsTitle: string; steps: string[]; noUrlTitle: string; noUrl: string; notHtml: string; bad: string;
}> = {
  en: {
    drop: 'Drop an .html file here or click to browse', dropSub: 'Or paste the HTML below', html: 'HTML', placeholder: '<h1>Hello</h1>\n<p>Paste your HTML here…</p>', addCss: 'Add extra CSS', css: 'Extra CSS (optional)', example: 'Try an example', clear: 'Clear',
    page: 'Page', size: 'Paper size', asHtml: 'As set in the HTML', orientation: 'Orientation', portrait: 'Portrait', landscape: 'Landscape', margin: 'Margins (mm)', backgrounds: 'Print background colours and pictures', name: 'File name', defaultName: 'page',
    preview: 'Preview', previewHint: 'The width matches the paper. Where the pages break is up to your browser; its print window shows the exact pages.', empty: 'Your page appears here.',
    blocked: n => `${n} picture${n === 1 ? '' : 's'}, style${n === 1 ? '' : 's'} or font${n === 1 ? '' : 's'} from other websites ${n === 1 ? 'is' : 'are'} blocked, because loading them would contact those servers.`, allow: 'Load pictures, styles and fonts from other websites',
    allowHint: 'Those websites will see your IP address and that the files were opened. Your HTML is not sent.', missing: n => `${n} file${n === 1 ? '' : 's'} next to the page (pictures or styles) can’t be found. Put them inside the HTML as data: addresses to include them.`,
    print: 'Save as PDF…', stepsTitle: 'In the print window', steps: ['For the printer or destination, choose “Save as PDF” (on iPhone and iPad: share the preview, then save to Files).', 'Turn off “Headers and footers” if you don’t want the date and address on the pages.', 'Press Save. The text in the PDF can be selected and searched.'],
    noUrlTitle: 'Why can’t I enter a web address?', noUrl: 'Browsers don’t let one website read the pages of another, and doing it through a server would mean sending the address away. Open the page yourself and print it to PDF there, or save it as an .html file first and open that here.', notHtml: 'Please choose an .html or .htm file.', bad: 'This file could not be read.',
  },
  id: {
    drop: 'Letakkan berkas .html di sini atau klik untuk memilih', dropSub: 'Atau tempel HTML di bawah', html: 'HTML', placeholder: '<h1>Halo</h1>\n<p>Tempel HTML Anda di sini…</p>', addCss: 'Tambah CSS', css: 'CSS tambahan (opsional)', example: 'Coba contoh', clear: 'Kosongkan',
    page: 'Halaman', size: 'Ukuran kertas', asHtml: 'Sesuai pengaturan di HTML', orientation: 'Orientasi', portrait: 'Tegak', landscape: 'Mendatar', margin: 'Margin (mm)', backgrounds: 'Cetak warna dan gambar latar', name: 'Nama berkas', defaultName: 'halaman',
    preview: 'Pratinjau', previewHint: 'Lebarnya sesuai kertas. Letak pergantian halaman ditentukan browser; jendela cetaknya menampilkan halaman yang sebenarnya.', empty: 'Halaman Anda muncul di sini.',
    blocked: n => `${n} gambar, gaya, atau font dari situs lain diblokir, karena memuatnya berarti menghubungi server situs tersebut.`, allow: 'Muat gambar, gaya, dan font dari situs lain',
    allowHint: 'Situs-situs itu akan melihat alamat IP Anda dan bahwa berkasnya dibuka. HTML Anda tidak dikirim.', missing: n => `${n} berkas di samping halaman (gambar atau gaya) tidak ditemukan. Masukkan ke dalam HTML sebagai alamat data: agar ikut tercetak.`,
    print: 'Simpan sebagai PDF…', stepsTitle: 'Di jendela cetak', steps: ['Pada pilihan printer atau tujuan, pilih “Simpan sebagai PDF” (di iPhone dan iPad: bagikan pratinjaunya, lalu simpan ke File).', 'Matikan “Header dan footer” bila tidak ingin tanggal dan alamat tercetak di halaman.', 'Tekan Simpan. Teks di PDF bisa dipilih dan dicari.'],
    noUrlTitle: 'Mengapa tidak bisa memasukkan alamat web?', noUrl: 'Browser tidak mengizinkan sebuah situs membaca halaman situs lain, dan memakai server perantara berarti mengirim alamatnya keluar. Buka halamannya sendiri lalu cetak ke PDF di sana, atau simpan dulu sebagai berkas .html dan buka di sini.', notHtml: 'Pilih berkas .html atau .htm.', bad: 'Berkas ini tidak bisa dibaca.',
  },
};

const EXAMPLE: Record<Lang, string> = {
  en: `<!DOCTYPE html>
<html lang="en">
<head>
<title>Monthly report</title>
<style>
  body { font-family: Georgia, serif; line-height: 1.5; }
  h1 { color: #7c3aed; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #999; padding: 6px; text-align: left; }
  th { background: #ede9fe; }
</style>
</head>
<body>
<h1>Monthly report</h1>
<p>This text stays selectable in the PDF.</p>
<table>
  <tr><th>Item</th><th>Total</th></tr>
  <tr><td>Notebooks</td><td>120</td></tr>
  <tr><td>Pens</td><td>340</td></tr>
</table>
</body>
</html>`,
  id: `<!DOCTYPE html>
<html lang="id">
<head>
<title>Laporan bulanan</title>
<style>
  body { font-family: Georgia, serif; line-height: 1.5; }
  h1 { color: #7c3aed; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #999; padding: 6px; text-align: left; }
  th { background: #ede9fe; }
</style>
</head>
<body>
<h1>Laporan bulanan</h1>
<p>Teks ini tetap bisa dipilih di PDF.</p>
<table>
  <tr><th>Barang</th><th>Jumlah</th></tr>
  <tr><td>Buku tulis</td><td>120</td></tr>
  <tr><td>Pulpen</td><td>340</td></tr>
</table>
</body>
</html>`,
};

const DRAFT = 'gwt:html-to-pdf';
const MAX_PREVIEW_PAGES = 6;

export default function HtmlToPdf({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [html, setHtml] = useState('');
  const [css, setCss] = useState('');
  const [showCss, setShowCss] = useState(false);
  const [size, setSize] = useState<PageSize | 'html'>('A4');
  const [landscape, setLandscape] = useState(false);
  const [margin, setMargin] = useState('15');
  const [backgrounds, setBackgrounds] = useState(true);
  const [remote, setRemote] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [settled, setSettled] = useState({ html: '', css: '' });
  const [loaded, setLoaded] = useState('');
  const [height, setHeight] = useState(0);
  const [room, setRoom] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as { html?: string; css?: string } | null;
      if (typeof d?.html === 'string') setHtml(d.html);
      if (typeof d?.css === 'string' && d.css) { setCss(d.css); setShowCss(true); }
    } catch { /* no draft */ }
    restored.current = true;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled({ html, css });
      if (!restored.current) return;
      try {
        if (html || css) localStorage.setItem(DRAFT, JSON.stringify({ html, css }));
        else localStorage.removeItem(DRAFT);
      } catch { /* storage full or off */ }
    }, 350);
    return () => clearTimeout(timer);
  }, [html, css]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const watch = new ResizeObserver(() => setRoom(box.clientWidth));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const mm = Math.min(50, Math.max(0, Number(margin) || 0));
  const layout = { size, landscape, margin: size === 'html' ? 15 : mm };
  const ready = settled.html.trim() !== '';
  const built = useMemo(() => {
    if (!ready) return null;
    const make = (title: string) => buildPrintDocument(settled.html, { css: settled.css, size, landscape, margin: mm, backgrounds, remote, title });
    const first = make('');
    const title = safeFileTitle(name) || safeFileTitle(first.pageTitle) || t.defaultName;
    return { ...make(title), title };
  }, [ready, settled, size, landscape, mm, backgrounds, remote, name, t.defaultName]);

  const width = contentWidthPx(layout), pageHeight = contentHeightPx(layout);
  const pad = Math.round((layout.margin / 25.4) * 96);
  const scale = room ? Math.min(1, room / (width + 2 * pad)) : 1;
  const frameHeight = Math.max(pageHeight, Math.min(height, pageHeight * MAX_PREVIEW_PAGES));

  const measure = () => {
    const doc = frameRef.current?.contentDocument;
    if (!doc || !built) return;
    setHeight(Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0));
    setLoaded(built.html);
  };

  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError('');
    if (!/\.x?html?$/i.test(f.name) && !/html/.test(f.type)) { setError(t.notHtml); return; }
    try {
      setHtml(decodeHtmlFile(new Uint8Array(await f.arrayBuffer())));
      setName(f.name.replace(/\.[^.]+$/, ''));
    } catch { setError(t.bad); }
  };

  const clear = () => {
    setHtml(''); setCss(''); setName(''); setShowCss(false); setRemote(false);
    try { localStorage.removeItem(DRAFT); } catch { /* storage off */ }
  };

  const print = () => {
    const win = frameRef.current?.contentWindow;
    if (!win || !built) return;
    // Browsers suggest the title as the file name; some take it from the outer page.
    const before = document.title;
    document.title = built.title;
    win.focus();
    win.print();
    setTimeout(() => { document.title = before; }, 1000);
  };

  const legend = 'px-1 text-sm font-bold uppercase tracking-wide';
  const field = 'w-full border-2 border-border bg-background px-2 py-1.5 text-sm font-normal';
  const label = 'block space-y-1 text-xs font-bold';
  // After a change, wait for the frame to show it before printing.
  const canPrint = !!built && loaded === built.html && settled.html === html && settled.css === css;

  return (
    <div className="space-y-4">
      <Dropzone onDrop={open} accept=".html,.htm,.xhtml,text/html" multiple={false}>
        <div className="space-y-1">
          <p className="text-lg font-bold">{t.drop}</p>
          <p className="text-sm text-muted-foreground">{t.dropSub}</p>
        </div>
      </Dropzone>
      {error && <Alert variant="error">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <TextArea label={t.html} value={html} onChange={e => setHtml(e.target.value)} placeholder={t.placeholder} className="min-h-[16rem]" />
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => { setHtml(EXAMPLE[lang] ?? EXAMPLE.en); setName(''); }}>{t.example}</Button>
            {!showCss && <Button variant="ghost" onClick={() => setShowCss(true)}>{t.addCss}</Button>}
            {(html || css) && <Button variant="ghost" onClick={clear}>{t.clear}</Button>}
          </div>
          {showCss && <TextArea label={t.css} value={css} onChange={e => setCss(e.target.value)} placeholder="body { font-size: 12pt; }" />}

          <fieldset className="min-w-0 border-2 border-border p-3">
            <legend className={legend}>{t.page}</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className={label}><span>{t.size}</span>
                <select className={field} value={size} onChange={e => setSize(e.target.value as PageSize | 'html')}>
                  {(Object.keys(PAGE_SIZES) as PageSize[]).map(k => <option key={k} value={k}>{k} ({PAGE_SIZES[k].map(v => Math.round(v)).join(' × ')} mm)</option>)}
                  <option value="html">{t.asHtml}</option>
                </select>
              </label>
              <label className={label}><span>{t.orientation}</span>
                <select className={field} value={landscape ? 'l' : 'p'} disabled={size === 'html'} onChange={e => setLandscape(e.target.value === 'l')}>
                  <option value="p">{t.portrait}</option><option value="l">{t.landscape}</option>
                </select>
              </label>
              <label className={label}><span>{t.margin}</span>
                <input type="number" inputMode="numeric" min={0} max={50} className={field} value={margin} disabled={size === 'html'} onChange={e => setMargin(e.target.value)} onBlur={() => setMargin(String(mm))} />
              </label>
              <label className={label}><span>{t.name}</span>
                <input className={field} value={name} placeholder={built?.title ?? t.defaultName} onChange={e => setName(e.target.value)} />
              </label>
              <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={backgrounds} onChange={e => setBackgrounds(e.target.checked)} />{t.backgrounds}</label>
            </div>
          </fieldset>
        </div>

        <div className="min-w-0 space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wide">{t.preview}</h2>
          {built && (built.remote > 0 || remote) && (
            <div role="note" className="border-2 border-border bg-muted p-3 text-sm">
              {!remote && <p>{t.blocked(built.remote)}</p>}
              <label className="mt-1 flex items-start gap-2 font-bold"><input type="checkbox" className="mt-1" checked={remote} onChange={e => setRemote(e.target.checked)} />{t.allow}</label>
              <p className="mt-1 text-xs">{t.allowHint}</p>
            </div>
          )}
          {built && built.missing > 0 && <p role="note" className="border-2 border-border bg-muted p-3 text-sm">{t.missing(built.missing)}</p>}
          <div ref={boxRef} className="max-h-[75vh] overflow-y-auto overflow-x-hidden border-2 border-border bg-muted">
            {built ? (
              <div className="mx-auto overflow-hidden bg-white" style={{ width: (width + 2 * pad) * scale, height: (frameHeight + 2 * pad) * scale }}>
                {/* No allow-scripts: nothing in the page can run. Same-origin is only so we can measure and print it. */}
                <iframe
                  ref={frameRef} title={t.preview} data-testid="html-preview" sandbox="allow-same-origin allow-modals" srcDoc={built.html} onLoad={measure}
                  className="block origin-top-left border-0 bg-white"
                  style={{ width, height: frameHeight, marginLeft: pad * scale, marginTop: pad * scale, transform: `scale(${scale})`, colorScheme: 'light' }}
                />
              </div>
            ) : <p className="p-6 text-center text-sm text-muted-foreground">{t.empty}</p>}
          </div>
          <p className="text-xs text-muted-foreground">{size !== 'html' && `${size} · ${pageMm(layout).map(v => Math.round(v)).join(' × ')} mm. `}{t.previewHint}</p>
          <Button onClick={print} disabled={!canPrint}><Printer className="h-4 w-4" />{t.print}</Button>
          <div className="border-2 border-border p-3 text-sm">
            <p className="font-bold">{t.stepsTitle}</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5">{t.steps.map(s => <li key={s}>{s}</li>)}</ol>
          </div>
        </div>
      </div>
      <details className="border-2 border-border p-3 text-sm">
        <summary className="cursor-pointer font-bold">{t.noUrlTitle}</summary>
        <p className="mt-2 text-muted-foreground">{t.noUrl}</p>
      </details>
    </div>
  );
}
