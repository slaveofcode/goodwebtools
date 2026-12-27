import { useCallback, useState } from 'react';
import { Download, Plus, X } from 'lucide-react';
import { DecimalInput } from '@/islands/calculators/DecimalInput';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dropzone } from '@/components/ui/Dropzone';
import { usePasteImage } from '@/hooks/usePasteImage';
import { downloadService } from '@/services/download';
import { createZip } from '@/tools/files/zip.lib';
import { stem, uniqueName } from '@/tools/image/batch.lib';
import { MAX_DPI, paperDpi, pixelsFor, printSize, readDpi, setDpi, type DpiInfo, type Unit } from '@/tools/image/dpi.lib';
import { localizePath } from '@/i18n/config';
import { Choice, legend } from './BatchParts';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; drop: string; dropSub: string; dpi: string; target: string; now: string; none: string; prints: string; files: string; remove: (n: string) => string; pick: (n: string) => string; more: string; clear: string; save: string; saveAll: (n: number) => string;
  bad: (n: string) => string; badHelp: string; convert: string; truth: string; papers: string; paper: string; real: string; look: string; looks: [string, string, string]; papersNote: string; calc: string; width: string; height: string; unit: string; need: string; px: string; badNumber: string; failed: string;
}> = {
  en: {
    intro: 'Change the DPI written inside a JPG or PNG to 72, 150, 300 or any number. Only that number changes, so the picture keeps its full quality. Nothing is uploaded.',
    drop: 'Drop photos here or click to browse', dropSub: 'JPG and PNG, one or many · or paste (Ctrl/⌘ V)', dpi: 'New DPI', target: 'Own number', now: 'Now', none: 'not set', prints: 'Prints at', files: 'Pictures', remove: n => `Remove ${n}`, pick: n => `Show ${n}`, more: 'Add more', clear: 'Start over', save: 'Download', saveAll: n => `Download all ${n} (ZIP)`,
    bad: n => `${n} is not a JPG or PNG.`, badHelp: 'WebP, HEIC and other types can’t be changed here.', convert: 'Convert it to JPG or PNG first',
    truth: 'DPI doesn’t add detail. It only tells a printer how big to print the pixels that are there. For a sharper print you need more pixels, not a higher number.',
    papers: 'What this picture is good for', paper: 'Paper', real: 'Real DPI when filled', look: 'Print', looks: ['Sharp', 'Fine', 'Soft or blocky'], papersNote: 'A guide: about 250 and up looks sharp in the hand, 150 is fine for posters seen from further away.',
    calc: 'How many pixels do I need?', width: 'Width on paper', height: 'Height on paper', unit: 'Unit', need: 'You need', px: 'pixels', badNumber: 'Type a DPI from 1 to 9999.', failed: 'The file could not be read.',
  },
  id: {
    intro: 'Ubah DPI yang tertulis di dalam JPG atau PNG menjadi 72, 150, 300, atau angka lain. Hanya angka itu yang berubah, jadi kualitas gambarnya tetap utuh. Tidak ada yang diunggah.',
    drop: 'Letakkan foto di sini atau klik untuk memilih', dropSub: 'JPG dan PNG, satu atau banyak · atau tempel (Ctrl/⌘ V)', dpi: 'DPI baru', target: 'Angka sendiri', now: 'Sekarang', none: 'belum diatur', prints: 'Tercetak', files: 'Gambar', remove: n => `Hapus ${n}`, pick: n => `Tampilkan ${n}`, more: 'Tambah lagi', clear: 'Mulai lagi', save: 'Unduh', saveAll: n => `Unduh semua ${n} (ZIP)`,
    bad: n => `${n} bukan JPG atau PNG.`, badHelp: 'WebP, HEIC, dan jenis lain tidak bisa diubah di sini.', convert: 'Ubah dulu ke JPG atau PNG',
    truth: 'DPI tidak menambah detail. Angka ini hanya memberi tahu printer seberapa besar piksel yang ada akan dicetak. Supaya cetakan lebih tajam, yang dibutuhkan adalah piksel lebih banyak, bukan angka lebih tinggi.',
    papers: 'Gambar ini cocok dicetak di', paper: 'Kertas', real: 'DPI nyata bila penuh', look: 'Hasil cetak', looks: ['Tajam', 'Cukup baik', 'Buram atau kotak-kotak'], papersNote: 'Sebagai patokan: sekitar 250 ke atas tampak tajam dari dekat, 150 cukup untuk poster yang dilihat dari jauh.',
    calc: 'Berapa piksel yang dibutuhkan?', width: 'Lebar di kertas', height: 'Tinggi di kertas', unit: 'Satuan', need: 'Anda butuh', px: 'piksel', badNumber: 'Ketik DPI dari 1 sampai 9999.', failed: 'Berkas tidak bisa dibaca.',
  },
};

const PRESETS = [72, 96, 150, 200, 300, 600];
const PAPERS: [string, number, number][] = [['3 × 4 cm', 3, 4], ['4 × 6 cm', 4, 6], ['4R (10 × 15 cm)', 10.2, 15.2], ['A5', 14.8, 21], ['A4', 21, 29.7], ['A3', 29.7, 42], ['A2', 42, 59.4]];
interface Item { id: number; file: File; bytes: Uint8Array; info: DpiInfo }
let nextId = 1;

export default function DpiChanger({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [items, setItems] = useState<Item[]>([]);
  const [currentId, setCurrentId] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [wrongType, setWrongType] = useState(false);
  const [dpi, setDpiValue] = useState(300);
  const [unit, setUnit] = useState<Unit>('cm');
  const [w, setW] = useState(10);
  const [h, setH] = useState(15);

  const add = useCallback(async (files: File[]) => {
    const good: Item[] = [], bad: string[] = [];
    let wrong = false;
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer()), info = readDpi(bytes);
        if (info) good.push({ id: nextId++, file, bytes, info }); else { bad.push(t.bad(file.name)); wrong = true; }
      } catch { bad.push(`${file.name}: ${t.failed}`); }
    }
    setErrors(bad); setWrongType(wrong);
    setItems(old => [...old, ...good]);
    if (good.length) setCurrentId(c => c || good[0].id);
  }, [t]);
  usePasteImage(useCallback((f: File) => { void add([f]); }, [add]));

  const ok = dpi >= 1 && dpi <= MAX_DPI, target = Math.round(dpi);
  const current = items.find(x => x.id === currentId) ?? items[0];
  const n = (v: number | null, digits = 1) => (v === null ? '–' : v.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: digits }));
  const size = (x: Item) => `${n(printSize(x.info.width, target, unit))} × ${n(printSize(x.info.height, target, unit))} ${unit === 'cm' ? 'cm' : 'in'}`;
  const save = async () => {
    const used = new Set<string>();
    const out = items.map(x => ({ name: uniqueName(`${stem(x.file.name)}-${target}dpi.${x.info.type === 'png' ? 'png' : 'jpg'}`, used), data: setDpi(x.bytes, target), type: x.info.type }));
    if (out.length === 1) await downloadService.download(new Blob([out[0].data], { type: `image/${out[0].type}` }), out[0].name);
    else await downloadService.download(new Blob([createZip(out) as BlobPart], { type: 'application/zip' }), `images-${target}dpi.zip`);
  };
  const needW = ok ? pixelsFor(w, target, unit) : null, needH = ok ? pixelsFor(h, target, unit) : null;

  return (
    <div className="space-y-5">
      {!items.length && (
        <>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          <Dropzone onDrop={f => void add(f)} accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple>
            <div className="space-y-1"><p className="text-lg font-bold">{t.drop}</p><p className="text-sm text-muted-foreground">{t.dropSub}</p></div>
          </Dropzone>
        </>
      )}
      {errors.map(e => <Alert key={e} variant="error">{e}</Alert>)}
      {wrongType && <p className="text-sm">{t.badHelp} <a className="font-bold underline" href={localizePath('/tools/image-convert', lang)}>{t.convert}</a>.</p>}

      <div className="space-y-3 border-2 border-border p-3">
        <p className={legend}>{t.dpi}</p>
        <div className="flex flex-wrap gap-2">{PRESETS.map(p => <button key={p} type="button" aria-pressed={dpi === p} onClick={() => setDpiValue(p)} className={`border-2 border-border px-3 py-1.5 text-sm font-bold ${dpi === p ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>{p}</button>)}</div>
        <div className="grid grid-cols-2 items-end gap-3 sm:max-w-sm">
          <DecimalInput label={t.target} value={dpi} onChange={setDpiValue} lang={lang} suffix="DPI" />
          <Choice label={t.unit} value={unit} options={[['cm', 'cm'], ['in', lang === 'id' ? 'inci' : 'inch']]} onChange={setUnit} />
        </div>
        {!ok && <p role="alert" className="text-sm font-bold">{t.badNumber}</p>}
      </div>

      {current && (
        <>
          <ul aria-label={t.files} className="space-y-2">
            {items.map(x => (
              <li key={x.id} className={`flex items-center gap-2 border-2 p-2 ${x === current ? 'border-accent' : 'border-border'}`}>
                <button type="button" aria-label={t.pick(x.file.name)} aria-pressed={x === current} onClick={() => setCurrentId(x.id)} className="min-w-0 flex-1 text-left text-sm">
                  <span className="block break-all font-bold">{x.file.name}</span>
                  <span className="block text-xs text-muted-foreground">{x.info.width}×{x.info.height} px · {t.now}: {x.info.x === null ? t.none : `${n(x.info.x, 2)}${x.info.y !== x.info.x ? ` × ${n(x.info.y, 2)}` : ''} DPI`}</span>
                  {ok && <span className="block text-xs font-bold">{target} DPI → {t.prints} {size(x)}</span>}
                </button>
                <button type="button" aria-label={t.remove(x.file.name)} onClick={() => setItems(old => old.filter(y => y !== x))} className="shrink-0 border-2 border-border bg-background p-1"><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={!ok} onClick={() => void save()}><Download className="h-4 w-4" />{items.length > 1 ? t.saveAll(items.length) : t.save}</Button>
            <label className="inline-flex cursor-pointer items-center gap-1 border-2 border-border bg-muted px-3 py-2 text-xs font-bold focus-within:ring-2 focus-within:ring-accent"><Plus className="h-4 w-4" />{t.more}
              <input type="file" multiple accept="image/jpeg,image/png,.jpg,.jpeg,.png" className="sr-only" onChange={e => { void add([...(e.target.files ?? [])]); e.target.value = ''; }} />
            </label>
            <Button variant="ghost" onClick={() => { setItems([]); setErrors([]); setWrongType(false); setCurrentId(0); }}>{t.clear}</Button>
          </div>
          <section className="space-y-2">
            <h2 className="text-lg font-bold">{t.papers}</h2>
            <table className="w-full border-2 border-border text-left text-sm">
              <thead><tr className="bg-muted">{[t.paper, t.real, t.look].map(x => <th key={x} className="border-b-2 border-border p-2 text-xs">{x}</th>)}</tr></thead>
              <tbody>{PAPERS.map(([name, a, b]) => { const d = paperDpi(current.info.width, current.info.height, a, b); return <tr key={name} className="border-b border-border"><td className="p-2 font-bold">{name}</td><td className="p-2 tabular-nums">{n(d, 0)}</td><td className="p-2">{t.looks[d >= 250 ? 0 : d >= 150 ? 1 : 2]}</td></tr>; })}</tbody>
            </table>
            <p className="text-xs text-muted-foreground">{t.papersNote}</p>
          </section>
        </>
      )}
      <p className="border-l-4 border-accent bg-muted p-3 text-sm">{t.truth}</p>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.calc}</h2>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <DecimalInput label={t.width} value={w} onChange={setW} lang={lang} suffix={unit} />
          <DecimalInput label={t.height} value={h} onChange={setH} lang={lang} suffix={unit} />
        </div>
        <p data-testid="dpi-need" className="text-sm">{t.need} <strong>{n(needW, 0)} × {n(needH, 0)}</strong> {t.px} ({ok ? target : '–'} DPI).</p>
      </section>
    </div>
  );
}
