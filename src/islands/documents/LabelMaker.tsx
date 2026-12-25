import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, FileDown, Plus, Printer, Table, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { downloadService } from '@/services/download';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import type { Measure } from '@/tools/documents/doc-draw.lib';
import { DecimalInput } from '@/islands/calculators/DecimalInput';
import {
  SIZES, SHEETS, FIELDS, MAX_COPIES, MAX_LABELS, MIN_MM, MAX_MM, buildPages, countUnprintable, emptyLabel, guessMapping, helveticaMeasure, isBlank,
  labelsPdf, pageSvg, parseTable, sheetLayout, tableToLabels,
  type CodeType, type Field, type Grid, type LabelData, type LabelType, type Mapping, type PageSpec, type Sender,
} from '@/tools/documents/label.lib';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Make shipping, price and name labels for a thermal printer or A4 sticker sheets. Type them in or paste a table from your spreadsheet, then print or save a PDF at the exact size. Everything stays in your browser.',
  notWaybill: 'This is a plain address label, not an official courier waybill. The courier still needs its own waybill (resi) from the marketplace or the courier.',
  type: 'Label type', shipping: 'Shipping', price: 'Price tag', nameLabel: 'Name / address',
  size: 'Label size', thermal: 'Thermal, one label per page', a4: 'A4 sticker sheets', custom: 'Custom size', customGrid: 'Custom A4 grid', sheet: '{n} labels, {s} mm',
  width: 'Width (mm)', height: 'Height (mm)', cols: 'Columns', rows: 'Rows', marginX: 'Side margin (mm)', marginY: 'Top margin (mm)', gapX: 'Gap across (mm)', gapY: 'Gap down (mm)',
  start: 'Start at label', startHint: 'Skip the stickers already used on the first sheet.', cut: 'Draw cut lines', gridBad: 'These margins and gaps leave no room for the labels.', labelIs: 'Each label is {s} mm.',
  code: 'Barcode or QR', none: 'None', sender: 'Sender (on every label)', labels: 'Labels', label: 'Label {i} of {n}', prev: 'Previous label', next: 'Next label', add: 'Add label', duplicate: 'Duplicate', remove: 'Delete label', clear: 'Delete all labels', confirmClear: 'Delete all labels?',
  f_name: 'Recipient', f_name_price: 'Product name', f_name_name: 'Name', f_phone: 'Phone', f_address: 'Address', f_courier: 'Courier & service', f_cod: 'COD amount', f_note: 'Note or contents', f_price: 'Price', f_oldPrice: 'Old price (struck out)', f_code: 'Barcode / QR text', f_copies: 'Copies',
  codPh: 'Leave empty if already paid', paste: 'Paste many from a spreadsheet', pasteHint: 'Copy the cells in Excel or Google Sheets (with the column titles) and paste them here, or load a CSV file.', pasteBox: 'Pasted table', loadCsv: 'Load CSV file',
  header: 'The first row has column titles', match: 'Match the columns', skip: '— not used —', column: 'Column {n}', make: 'Replace labels with {n} rows', append: 'Add {n} rows', max: 'Only the first {n} labels are used.', mapFirst: 'Match at least one column.',
  preview: 'Preview', page: 'Page {i} of {n}', prevPage: 'Previous page', nextPage: 'Next page', pdf: 'Download PDF', print: 'Print', empty: 'Fill in at least one label.',
  printTip: 'In the print window, choose the same paper size, set the scale to 100% and margins to none.', popup: 'Allow pop-ups for this site to print.', failed: 'The PDF could not be made.',
  truncated: 'Too much text for this size on: {l}. Shorten it or choose a bigger label.', codeError: 'The barcode text does not fit the chosen type on: {l}. EAN-13 needs 12 or 13 digits with a correct check digit; Code 128 takes plain letters, digits and symbols.',
  smallCode: 'The code is very small on: {l}. It may not scan; use a bigger label or shorter text.', unprintable: '{n} characters (such as emoji or non-Latin letters) become “?” in the PDF. Use Print to keep them.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buat label pengiriman, harga, dan nama untuk printer thermal atau kertas stiker A4. Ketik langsung atau tempel tabel dari spreadsheet, lalu cetak atau simpan PDF dengan ukuran yang pas. Semuanya tetap di browser Anda.',
    notWaybill: 'Ini label alamat biasa, bukan resi resmi kurir. Kurir tetap membutuhkan resi dari marketplace atau dari kurirnya sendiri.',
    type: 'Jenis label', shipping: 'Pengiriman', price: 'Label harga', nameLabel: 'Nama / alamat',
    size: 'Ukuran label', thermal: 'Thermal, satu label per halaman', a4: 'Kertas stiker A4', custom: 'Ukuran sendiri', customGrid: 'Susunan A4 sendiri', sheet: '{n} label, {s} mm',
    width: 'Lebar (mm)', height: 'Tinggi (mm)', cols: 'Kolom', rows: 'Baris', marginX: 'Margin samping (mm)', marginY: 'Margin atas (mm)', gapX: 'Jarak mendatar (mm)', gapY: 'Jarak menurun (mm)',
    start: 'Mulai dari label ke', startHint: 'Lewati stiker yang sudah terpakai di lembar pertama.', cut: 'Tampilkan garis potong', gridBad: 'Margin dan jarak ini tidak menyisakan ruang untuk label.', labelIs: 'Ukuran tiap label {s} mm.',
    code: 'Barcode atau QR', none: 'Tidak ada', sender: 'Pengirim (di setiap label)', labels: 'Label', label: 'Label {i} dari {n}', prev: 'Label sebelumnya', next: 'Label berikutnya', add: 'Tambah label', duplicate: 'Gandakan', remove: 'Hapus label', clear: 'Hapus semua label', confirmClear: 'Hapus semua label?',
    f_name: 'Penerima', f_name_price: 'Nama produk', f_name_name: 'Nama', f_phone: 'No. HP', f_address: 'Alamat', f_courier: 'Kurir & layanan', f_cod: 'Nilai COD', f_note: 'Catatan atau isi paket', f_price: 'Harga', f_oldPrice: 'Harga lama (dicoret)', f_code: 'Teks barcode / QR', f_copies: 'Jumlah cetak',
    codPh: 'Kosongkan jika sudah dibayar', paste: 'Tempel banyak dari spreadsheet', pasteHint: 'Salin sel di Excel atau Google Sheets (beserta judul kolomnya) lalu tempel di sini, atau muat file CSV.', pasteBox: 'Tabel yang ditempel', loadCsv: 'Muat file CSV',
    header: 'Baris pertama berisi judul kolom', match: 'Cocokkan kolom', skip: '— tidak dipakai —', column: 'Kolom {n}', make: 'Ganti label dengan {n} baris', append: 'Tambahkan {n} baris', max: 'Hanya {n} label pertama yang dipakai.', mapFirst: 'Cocokkan minimal satu kolom.',
    preview: 'Pratinjau', page: 'Halaman {i} dari {n}', prevPage: 'Halaman sebelumnya', nextPage: 'Halaman berikutnya', pdf: 'Unduh PDF', print: 'Cetak', empty: 'Isi minimal satu label.',
    printTip: 'Di jendela cetak, pilih ukuran kertas yang sama, atur skala 100%, dan margin tidak ada.', popup: 'Izinkan pop-up untuk situs ini agar bisa mencetak.', failed: 'PDF gagal dibuat.',
    truncated: 'Teks terlalu banyak untuk ukuran ini pada: {l}. Persingkat atau pilih label yang lebih besar.', codeError: 'Teks barcode tidak cocok dengan jenisnya pada: {l}. EAN-13 butuh 12 atau 13 angka dengan digit cek yang benar; Code 128 menerima huruf, angka, dan simbol biasa.',
    smallCode: 'Kode terlalu kecil pada: {l}. Mungkin sulit dipindai; pakai label lebih besar atau teks lebih pendek.', unprintable: '{n} karakter (misalnya emoji atau huruf non-Latin) menjadi “?” di PDF. Pakai Cetak agar tetap tampil.',
  },
};

const SAMPLES: Record<Lang, Record<LabelType, Partial<LabelData>>> = {
  en: {
    shipping: { name: 'Recipient Name', phone: '0812-0000-0000', address: 'Jl. Contoh No. 1, RT 01/RW 02, Kelurahan Contoh, Kecamatan Contoh, Kota Contoh 12345', courier: 'Regular' },
    price: { name: 'Plain T-shirt', price: '75.000', oldPrice: '100.000' }, name: { name: 'Your Name', address: 'Class 1A' },
  },
  id: {
    shipping: { name: 'Nama Penerima', phone: '0812-0000-0000', address: 'Jl. Contoh No. 1, RT 01/RW 02, Kelurahan Contoh, Kecamatan Contoh, Kota Contoh 12345', courier: 'Reguler' },
    price: { name: 'Kaos polos', price: '75.000', oldPrice: '100.000' }, name: { name: 'Nama Anda', address: 'Kelas 1A' },
  },
};

const TYPES: LabelType[] = ['shipping', 'price', 'name'];
interface Draft {
  type: LabelType; paper: string; custom: { w: number; h: number }; grid: Grid; start: number; cutLines: boolean;
  codeType: CodeType; sender: Sender; labels: Record<LabelType, LabelData[]>;
}
const toGrid = ({ cols, rows, marginX, marginY, gapX, gapY }: Grid): Grid => ({ cols, rows, marginX, marginY, gapX, gapY });
const firstDraft = (lang: Lang): Draft => ({
  type: 'shipping', paper: '100x150', custom: { w: 80, h: 50 }, grid: toGrid(SHEETS[4]), start: 1, cutLines: false, codeType: 'none',
  sender: { name: '', phone: '', address: '' },
  labels: Object.fromEntries(TYPES.map(k => [k, [{ ...emptyLabel(), ...SAMPLES[lang][k] }]])) as Draft['labels'],
});

/** Saved drafts are only trusted field by field. */
function restore(raw: unknown, lang: Lang): Draft {
  const d = firstDraft(lang), s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Draft>;
  const num = (v: unknown, x: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : x);
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const labels = { ...d.labels };
  for (const k of TYPES) {
    const list = s.labels?.[k];
    if (!Array.isArray(list) || !list.length) continue;
    labels[k] = list.slice(0, MAX_LABELS).map(l => {
      const out = emptyLabel();
      for (const f of Object.keys(out) as Field[]) { if (f === 'copies') out.copies = Math.min(MAX_COPIES, Math.max(1, num(l?.copies, 1))); else out[f] = text(l?.[f]); }
      return out;
    });
  }
  return {
    type: TYPES.includes(s.type as LabelType) ? s.type! : d.type,
    paper: ['custom', 'grid', ...SIZES.map(x => x.id), ...SHEETS.map(x => `a4-${x.id}`)].includes(s.paper ?? '') ? s.paper! : d.paper,
    custom: { w: num(s.custom?.w, d.custom.w), h: num(s.custom?.h, d.custom.h) },
    grid: Object.fromEntries(Object.entries(d.grid).map(([k, v]) => [k, num(s.grid?.[k as keyof Grid], v)])) as unknown as Grid,
    start: Math.max(1, num(s.start, 1)), cutLines: s.cutLines === true,
    codeType: (['none', 'code128', 'ean13', 'qr'] as CodeType[]).includes(s.codeType as CodeType) ? s.codeType! : 'none',
    sender: { name: text(s.sender?.name), phone: text(s.sender?.phone), address: text(s.sender?.address) },
    labels,
  };
}

const STORE = 'gwt:label-maker:v1';
const box = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';
const iconBtn = 'border-2 border-border p-2 hover:bg-muted disabled:opacity-40';
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const mm = (v: number) => String(Math.round(v * 10) / 10);

export default function LabelMaker({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [d, setD] = useState<Draft>(() => firstDraft(lang));
  const [loaded, setLoaded] = useState(false);
  const [measure, setMeasure] = useState<Measure | null>(null);
  const [current, setCurrent] = useState(0);
  const [pageNo, setPageNo] = useState(0);
  const [pasted, setPasted] = useState('');
  const [header, setHeader] = useState(true);
  const [mapping, setMapping] = useState<Mapping>({});
  const [error, setError] = useState('');

  useEffect(() => {
    setD(restore(loadJson(STORE), lang));
    setLoaded(true);
    let live = true;
    void helveticaMeasure().then(m => { if (live) setMeasure(() => m); });
    return () => { live = false; };
  }, [lang]);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, d), 300);
    return () => clearTimeout(id);
  }, [d, loaded]);

  const set = (patch: Partial<Draft>) => { setError(''); setD(p => ({ ...p, ...patch })); };
  const labels = d.labels[d.type];
  const at = Math.min(current, labels.length - 1), label = labels[at];
  const setLabels = (list: LabelData[], go = 0) => { set({ labels: { ...d.labels, [d.type]: list } }); setCurrent(go); };
  const setField = (f: Exclude<Field, 'copies'>, v: string) => setLabels(labels.map((l, i) => (i === at ? { ...l, [f]: v } : l)), at);
  const fieldName = (f: Field) => (f === 'name' && d.type !== 'shipping' ? t[`f_name_${d.type}`] : t[`f_${f}`]);

  const isSheet = d.paper === 'grid' || d.paper.startsWith('a4-');
  const page: PageSpec = useMemo(() => {
    if (d.paper === 'grid') return { kind: 'sheet', grid: d.grid };
    const sheet = SHEETS.find(x => `a4-${x.id}` === d.paper);
    if (sheet) return { kind: 'sheet', grid: sheet };
    const size = SIZES.find(x => x.id === d.paper), clamp = (v: number) => Math.min(MAX_MM, Math.max(MIN_MM, v));
    return size ? { kind: 'single', w: size.w, h: size.h } : { kind: 'single', w: clamp(d.custom.w), h: clamp(d.custom.h) };
  }, [d.paper, d.grid, d.custom]);
  const sheet = page.kind === 'sheet' ? sheetLayout(page.grid) : null;
  const job = useMemo(() => ({ type: d.type, labels, sender: d.sender, codeType: d.codeType, lang, page, start: d.start, cutLines: d.cutLines }), [d.type, labels, d.sender, d.codeType, lang, page, d.start, d.cutLines]);
  const pages = useMemo(() => (measure ? buildPages(job, measure) : []), [job, measure]);
  const shown = Math.min(pageNo, Math.max(0, pages.length - 1));
  const svg = useMemo(() => (pages[shown] ? pageSvg(pages[shown]) : ''), [pages, shown]);
  const bad = useMemo(() => {
    const pick = (k: 'truncated' | 'codeError' | 'smallCode') => {
      const list = [...new Set(pages.flatMap(p => p.items.filter(i => i.layout[k]).map(i => i.label + 1)))];
      return list.length > 10 ? `${list.slice(0, 10).join(', ')}, …` : list.join(', ');
    };
    return { truncated: pick('truncated'), codeError: pick('codeError'), smallCode: pick('smallCode'), unprintable: countUnprintable(job) };
  }, [pages, job]);

  const goTo = (i: number) => {
    setCurrent(i);
    const p = pages.findIndex(x => x.items.some(y => y.label === i));
    if (p >= 0) setPageNo(p);
  };

  const download = async () => {
    if (!pages.length) { setError(t.empty); return; }
    setError('');
    try {
      const bytes = await labelsPdf(pages);
      await downloadService.download(new Blob([bytes as BlobPart], { type: 'application/pdf' }), `label-${d.type}-${d.paper}.pdf`);
    } catch { setError(t.failed); }
  };
  const print = () => {
    if (!pages.length) { setError(t.empty); return; }
    const w = window.open('', '_blank');
    if (!w) { setError(t.popup); return; }
    const { w: pw, h: ph } = pages[0];
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Label</title><style>@page{size:${pw}mm ${ph}mm;margin:0}html,body{margin:0}svg{display:block;break-after:page;break-inside:avoid}svg:last-child{break-after:auto}</style></head><body>${pages.map(pageSvg).join('')}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const table = useMemo(() => parseTable(pasted), [pasted]);
  const onPaste = (text: string) => {
    setPasted(text);
    const guess = guessMapping(parseTable(text)[0] ?? [], d.type);
    const titled = Object.keys(guess).length > 0;
    setHeader(titled);
    setMapping(titled ? guess : Object.fromEntries(FIELDS[d.type].slice(0, 1).map(f => [f, 0])));
  };
  const imported = useMemo(() => tableToLabels(table, mapping, header), [table, mapping, header]);
  const applyTable = (append: boolean) => {
    const kept = append ? labels.filter(l => !isBlank(l)) : [];
    setLabels([...kept, ...imported].slice(0, MAX_LABELS), Math.min(kept.length, MAX_LABELS - 1));
    setPageNo(0);
    setPasted('');
  };
  const changeType = (type: LabelType) => { set({ type }); setCurrent(0); setPageNo(0); if (pasted) setMapping(guessMapping(table[0] ?? [], type)); };

  const columns = table[0]?.map((c, i) => (header && c ? c : fill(t.column, { n: i + 1 }))) ?? [];
  const warnings = [
    bad.truncated && fill(t.truncated, { l: bad.truncated }), bad.codeError && fill(t.codeError, { l: bad.codeError }),
    bad.smallCode && fill(t.smallCode, { l: bad.smallCode }), bad.unprintable > 0 && fill(t.unprintable, { n: bad.unprintable }),
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-5" data-testid="label-maker">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">{t.type}</legend>
            <div className="flex flex-wrap gap-2">
              {TYPES.map(k => (
                <Button key={k} variant={d.type === k ? 'primary' : 'secondary'} aria-pressed={d.type === k} onClick={() => changeType(k)}>{k === 'name' ? t.nameLabel : t[k]}</Button>
              ))}
            </div>
            {d.type === 'shipping' && <p data-testid="not-waybill" className="border-2 border-border bg-yellow-300 p-2 text-sm font-medium text-black">{t.notWaybill}</p>}
          </fieldset>

          <section className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.size}</span>
                <select value={d.paper} onChange={e => { set({ paper: e.target.value, start: 1 }); setPageNo(0); }} className={box}>
                  <optgroup label={t.thermal}>
                    {SIZES.map(x => <option key={x.id} value={x.id}>{x.w} × {x.h} mm</option>)}
                    <option value="custom">{t.custom}</option>
                  </optgroup>
                  <optgroup label={t.a4}>
                    {SHEETS.map(x => { const l = sheetLayout(x)!; return <option key={x.id} value={`a4-${x.id}`}>A4 {x.cols} × {x.rows} ({fill(t.sheet, { n: x.cols * x.rows, s: `${mm(l.w)} × ${mm(l.h)}` })})</option>; })}
                    <option value="grid">{t.customGrid}</option>
                  </optgroup>
                </select></label>
              <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.code}</span>
                <select value={d.codeType} onChange={e => set({ codeType: e.target.value as CodeType })} className={box}>
                  <option value="none">{t.none}</option><option value="code128">Code 128</option><option value="ean13">EAN-13</option><option value="qr">QR</option>
                </select></label>
            </div>
            {d.paper === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <DecimalInput label={t.width} value={d.custom.w} onChange={w => set({ custom: { ...d.custom, w } })} lang={lang} />
                <DecimalInput label={t.height} value={d.custom.h} onChange={h => set({ custom: { ...d.custom, h } })} lang={lang} />
              </div>
            )}
            {d.paper === 'grid' && (
              <div className="grid grid-cols-2 gap-3">
                {(['cols', 'rows', 'marginX', 'marginY', 'gapX', 'gapY'] as const).map(k => (
                  <DecimalInput key={k} label={t[k]} value={d.grid[k]} onChange={v => set({ grid: { ...d.grid, [k]: k === 'cols' || k === 'rows' ? Math.round(v) : v } })} lang={lang} />
                ))}
              </div>
            )}
            {isSheet && (
              <div className="space-y-2">
                {sheet
                  ? <>
                      {d.paper === 'grid' && <p className="text-xs text-muted-foreground">{fill(t.labelIs, { s: `${mm(sheet.w)} × ${mm(sheet.h)}` })}</p>}
                      <label className="block max-w-48 space-y-1 text-sm"><span className="block font-semibold">{t.start}</span>
                        <input type="number" min={1} max={sheet.slots.length} value={d.start || ''} onChange={e => set({ start: Math.min(sheet.slots.length, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} onBlur={() => { if (!d.start) set({ start: 1 }); }} className={box} /></label>
                      <p className="text-xs text-muted-foreground">{t.startHint}</p>
                    </>
                  : <Alert variant="error">{t.gridBad}</Alert>}
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.cutLines} onChange={e => set({ cutLines: e.target.checked })} className="accent-accent" />{t.cut}</label>
              </div>
            )}
          </section>

          {d.type === 'shipping' && (
            <fieldset className="space-y-2 border-2 border-border p-3" data-testid="sender">
              <legend className="px-1 text-sm font-bold">{t.sender}</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.f_name_name}</span><input value={d.sender.name} onChange={e => set({ sender: { ...d.sender, name: e.target.value } })} maxLength={200} className={box} /></label>
                <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.f_phone}</span><input value={d.sender.phone} onChange={e => set({ sender: { ...d.sender, phone: e.target.value } })} maxLength={60} inputMode="tel" className={box} /></label>
              </div>
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.f_address}</span><textarea value={d.sender.address} onChange={e => set({ sender: { ...d.sender, address: e.target.value } })} rows={2} maxLength={1000} className={box} /></label>
            </fieldset>
          )}

          <fieldset className="space-y-3 border-2 border-border p-3" data-testid="label-form">
            <legend className="px-1 text-sm font-bold">{t.labels}</legend>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" className={iconBtn} aria-label={t.prev} disabled={at === 0} onClick={() => goTo(at - 1)}><ChevronLeft className="h-4 w-4" /></button>
              <span className="font-semibold tabular-nums">{fill(t.label, { i: at + 1, n: labels.length })}</span>
              <button type="button" className={iconBtn} aria-label={t.next} disabled={at === labels.length - 1} onClick={() => goTo(at + 1)}><ChevronRight className="h-4 w-4" /></button>
              <span className="ml-auto flex gap-2">
                <button type="button" className={iconBtn} aria-label={t.duplicate} title={t.duplicate} disabled={labels.length >= MAX_LABELS} onClick={() => setLabels([...labels.slice(0, at + 1), { ...label }, ...labels.slice(at + 1)], at + 1)}><Copy className="h-4 w-4" /></button>
                <button type="button" className={iconBtn} aria-label={t.remove} title={t.remove} onClick={() => { const rest = labels.filter((_, i) => i !== at); setLabels(rest.length ? rest : [emptyLabel()], Math.max(0, at - 1)); }}><Trash2 className="h-4 w-4" /></button>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {FIELDS[d.type].filter(f => f !== 'code' || d.codeType !== 'none').map(f => f === 'copies' ? (
                <label key={f} className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{fieldName(f)}</span>
                  <input type="number" min={1} max={MAX_COPIES} value={label.copies || ''} onChange={e => setLabels(labels.map((l, i) => (i === at ? { ...l, copies: Math.min(MAX_COPIES, Math.max(0, Math.floor(Number(e.target.value) || 0))) } : l)), at)} className={box} /></label>
              ) : (
                <label key={f} className={`block min-w-0 space-y-1 text-sm ${['name', 'address', 'note'].includes(f) ? 'col-span-2' : ''}`}><span className="block font-semibold">{fieldName(f)}</span>
                  {f === 'address'
                    ? <textarea value={label[f]} onChange={e => setField(f, e.target.value)} rows={3} maxLength={1000} className={box} />
                    : <input value={label[f]} onChange={e => setField(f, e.target.value)} maxLength={f === 'note' ? 1000 : 300} placeholder={f === 'cod' ? t.codPh : undefined} className={box} />}</label>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={labels.length >= MAX_LABELS} onClick={() => setLabels([...labels, emptyLabel()], labels.length)}><Plus className="h-4 w-4" />{t.add}</Button>
              {labels.some(l => !isBlank(l)) && <Button variant="ghost" onClick={() => { if (window.confirm(t.confirmClear)) setLabels([emptyLabel()]); }}><Trash2 className="h-4 w-4" />{t.clear}</Button>}
            </div>
          </fieldset>

          <details className="border-2 border-border p-3" data-testid="paste">
            <summary className="cursor-pointer text-sm font-bold"><Table className="mr-2 inline h-4 w-4" />{t.paste}</summary>
            <div className="mt-3 space-y-3">
              <p className="text-sm text-muted-foreground">{t.pasteHint}</p>
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.pasteBox}</span>
                <textarea value={pasted} onChange={e => onPaste(e.target.value)} rows={5} spellCheck={false} className={`${box} whitespace-pre font-mono text-xs`} /></label>
              <LoadFileButton onLoad={onPaste} accept=".csv,.tsv,.txt,text/csv" label={t.loadCsv} />
              {table.length > 0 && <>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={header} onChange={e => setHeader(e.target.checked)} className="accent-accent" />{t.header}</label>
                <p className="text-sm font-semibold">{t.match}</p>
                <div className="grid grid-cols-2 gap-2">
                  {FIELDS[d.type].map(f => (
                    <label key={f} className="block min-w-0 space-y-1 text-sm"><span className="block">{fieldName(f)}</span>
                      <select value={mapping[f] ?? ''} className={box} onChange={e => setMapping(p => { const next = { ...p }; if (e.target.value === '') delete next[f]; else next[f] = Number(e.target.value); return next; })}>
                        <option value="">{t.skip}</option>
                        {columns.map((c, i) => <option key={i} value={i}>{c}</option>)}
                      </select></label>
                  ))}
                </div>
                {table.length - (header ? 1 : 0) > MAX_LABELS && <p className="text-sm font-semibold">{fill(t.max, { n: MAX_LABELS })}</p>}
                {imported.length === 0 ? <p className="text-sm font-semibold">{t.mapFirst}</p> : (
                  <div className="flex flex-wrap gap-2">
                    <Button onClick={() => applyTable(false)}>{fill(t.make, { n: imported.length })}</Button>
                    <Button variant="secondary" onClick={() => applyTable(true)}>{fill(t.append, { n: imported.length })}</Button>
                  </div>
                )}
              </>}
            </div>
          </details>
        </div>

        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{t.preview}</h2>
            {pages.length > 1 && (
              <span className="flex items-center gap-2 text-sm">
                <button type="button" className={iconBtn} aria-label={t.prevPage} disabled={shown === 0} onClick={() => setPageNo(shown - 1)}><ChevronLeft className="h-4 w-4" /></button>
                <span className="tabular-nums" data-testid="page-count">{fill(t.page, { i: shown + 1, n: pages.length })}</span>
                <button type="button" className={iconBtn} aria-label={t.nextPage} disabled={shown === pages.length - 1} onClick={() => setPageNo(shown + 1)}><ChevronRight className="h-4 w-4" /></button>
              </span>
            )}
          </div>
          {svg
            ? <div role="img" aria-label={t.preview} data-testid="label-preview" className="mx-auto max-w-md border-2 border-border bg-white [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
            : measure && <p className="border-2 border-border p-6 text-center text-sm">{isSheet && !sheet ? t.gridBad : t.empty}</p>}
          {warnings.length > 0 && <ul data-testid="label-warnings" className="space-y-1 border-2 border-border bg-yellow-300 p-3 text-sm font-medium text-black">{warnings.map(w => <li key={w}>{w}</li>)}</ul>}
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void download()}><FileDown className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={print}><Printer className="h-4 w-4" />{t.print}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{t.printTip}</p>
        </div>
      </div>
    </div>
  );
}
