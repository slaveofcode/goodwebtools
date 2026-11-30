import { useState } from 'react';
import { Download, FileDown } from 'lucide-react';
import { Dropzone } from '@/components/ui/Dropzone';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import type { SheetData } from '@/tools/pdf/xlsx-pdf.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; reading: string; sheets: string; page: string; orientation: string; auto: string; portrait: string; landscape: string;
  gridlines: string; header: string; convert: string; converting: string; download: string; done: (p: number) => string; failed: string;
  replaced: (n: number) => string; another: string; rowsCols: (r: number, c: number) => string;
}> = {
  en: {
    intro: 'Turn an Excel spreadsheet (XLSX, XLS, ODS or CSV) into a PDF with real, selectable text. Wide sheets are fitted to the page or split across pages. Everything happens in your browser — nothing is uploaded.',
    drop: 'Drop a spreadsheet, or click to choose', reading: 'Reading…', sheets: 'Sheets', page: 'Page size', orientation: 'Orientation',
    auto: 'Automatic', portrait: 'Portrait', landscape: 'Landscape', gridlines: 'Gridlines', header: 'Repeat the first row on every page',
    convert: 'Convert to PDF', converting: 'Making the PDF…', download: 'Download PDF', done: p => `PDF ready — ${p} page${p === 1 ? '' : 's'}.`,
    failed: 'Could not read this spreadsheet.', replaced: n => `${n} character${n === 1 ? '' : 's'} (e.g. Chinese or Arabic script) can’t be shown in the PDF font and appear as “?”.`,
    another: 'Choose another file', rowsCols: (r, c) => `${r} rows × ${c} columns`,
  },
  id: {
    intro: 'Ubah spreadsheet Excel (XLSX, XLS, ODS, atau CSV) menjadi PDF dengan teks asli yang bisa dipilih. Sheet yang lebar disesuaikan ke halaman atau dibagi ke beberapa halaman. Semuanya terjadi di browser Anda — tidak ada yang diunggah.',
    drop: 'Letakkan spreadsheet, atau klik untuk memilih', reading: 'Membaca…', sheets: 'Sheet', page: 'Ukuran kertas', orientation: 'Orientasi',
    auto: 'Otomatis', portrait: 'Tegak', landscape: 'Mendatar', gridlines: 'Garis tabel', header: 'Ulangi baris pertama di setiap halaman',
    convert: 'Ubah ke PDF', converting: 'Membuat PDF…', download: 'Unduh PDF', done: p => `PDF siap — ${p} halaman.`,
    failed: 'Spreadsheet ini tidak bisa dibaca.', replaced: n => `${n} karakter (mis. aksara Tionghoa atau Arab) tidak bisa ditampilkan oleh font PDF dan muncul sebagai “?”.`,
    another: 'Pilih file lain', rowsCols: (r, c) => `${r} baris × ${c} kolom`,
  },
};

type Orient = 'auto' | 'portrait' | 'landscape';
type Size = 'a4' | 'letter' | 'legal';

export default function ExcelToPdf({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [size, setSize] = useState<Size>('a4');
  const [orient, setOrient] = useState<Orient>('auto');
  const [gridlines, setGridlines] = useState(true);
  const [header, setHeader] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; pages: number; replaced: number } | null>(null);
  const [error, setError] = useState('');

  const onDrop = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f); setSheets([]); setResult(null); setError(''); setBusy(true);
    try {
      const { readSheets } = await import('@/tools/pdf/xlsx-pdf.lib');
      const s = readSheets(await f.arrayBuffer());
      if (!s.length) throw new Error('empty');
      setSheets(s); setPicked(new Set(s.map(x => x.name)));
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  };

  const convert = async () => {
    setBusy(true); setResult(null); setError('');
    try {
      const lib = await import('@/tools/pdf/xlsx-pdf.lib');
      const chosen = sheets.filter(s => picked.has(s.name));
      const page = lib.PAGE_SIZES[size];
      // Automatic: landscape when any sheet is wider than a portrait page at full size.
      const landscape = orient === 'landscape' || (orient === 'auto' && chosen.some(s => s.colWidths.reduce((a, c) => a + lib.colWidthPt(c, 9), 0) > page.w - 72));
      const r = await lib.sheetsToPdf(chosen, { page, landscape, gridlines, repeatHeader: header });
      setResult({ blob: new Blob([r.bytes as BlobPart], { type: 'application/pdf' }), pages: r.pages, replaced: r.replaced });
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  };

  if (!file || (!sheets.length && !error && !busy)) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t.intro}</p>
        <Dropzone onDrop={f => void onDrop(f)} multiple={false} accept=".xlsx,.xls,.xlsm,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv">
          <p className="text-sm font-bold">{t.drop}</p>
        </Dropzone>
      </div>
    );
  }

  const base = file.name.replace(/\.[^.]+$/, '') || 'spreadsheet';
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p className="font-mono text-sm">{file.name}</p>
      {busy && !sheets.length && <p className="text-sm text-muted-foreground">{t.reading}</p>}
      {error && <Alert variant="error">{error}</Alert>}
      {sheets.length > 0 && (
        <>
          <fieldset className="space-y-1">
            <legend className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.sheets}</legend>
            {sheets.map(s => (
              <label key={s.name} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.has(s.name)} onChange={e => setPicked(p => { const n = new Set(p); if (e.target.checked) n.add(s.name); else n.delete(s.name); return n; })} />
                <span className="font-bold">{s.name}</span>
                <span className="text-xs text-muted-foreground">{t.rowsCols(s.rows.length, s.colWidths.length)}</span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.page}</span>
              <select value={size} onChange={e => setSize(e.target.value as Size)} className="h-10 border-2 border-border bg-muted px-2 text-sm">
                <option value="a4">A4</option><option value="letter">Letter</option><option value="legal">Legal</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.orientation}</span>
              <select value={orient} onChange={e => setOrient(e.target.value as Orient)} className="h-10 border-2 border-border bg-muted px-2 text-sm">
                <option value="auto">{t.auto}</option><option value="portrait">{t.portrait}</option><option value="landscape">{t.landscape}</option>
              </select>
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={gridlines} onChange={e => setGridlines(e.target.checked)} />{t.gridlines}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={header} onChange={e => setHeader(e.target.checked)} />{t.header}</label>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void convert()} disabled={busy || !picked.size}><FileDown className="h-4 w-4" />{busy ? t.converting : t.convert}</Button>
            <Button variant="ghost" onClick={() => { setFile(null); setSheets([]); setResult(null); setError(''); }} disabled={busy}>{t.another}</Button>
          </div>
        </>
      )}
      {result && (
        <div className="space-y-2">
          <p role="status" className="text-sm font-bold">{t.done(result.pages)}</p>
          {result.replaced > 0 && <Alert variant="error">{t.replaced(result.replaced)}</Alert>}
          <Button onClick={() => downloadService.download(result.blob, `${base}.pdf`)}><Download className="h-4 w-4" />{t.download}</Button>
        </div>
      )}
    </div>
  );
}
