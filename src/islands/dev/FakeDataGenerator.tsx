import { useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import { FIELD_TYPES, generateRows, MAX_ROWS, PRESETS, seededRng, toCsv, toJson, toSql, type Column, type FieldType, type SqlOptions } from '@/tools/dev/fake-data.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    data: 'Names and places', idn: 'Indonesian', eng: 'English (US)', start: 'Start from', presets: { users: 'Users', orders: 'Orders', staff: 'Employees' },
    columns: 'Columns', name: 'Column name', type: 'Content', min: 'From', max: 'To', y1: 'From year', y2: 'To year', list: 'Values, split by commas', blank: 'Empty %', add: 'Add a column', remove: (n: string) => `Remove ${n}`,
    rows: 'Rows', rowsBad: (m: string) => `Type a number of rows from 1 to ${m}.`, seed: 'Seed', seedHint: 'The same seed and columns always give the same data, handy for tests.', again: 'New data',
    format: 'Format', table: 'Table name', dialect: 'Database', create: 'Add CREATE TABLE', preview: 'First 10 rows', noCols: 'Add at least one column.', dup: (n: string) => `Two columns are called “${n}”. Give each its own name.`, noName: 'Every column needs a name.',
    safe: 'Everything is made up, and nothing can reach a real person: emails use example.com, phone numbers cannot be dialled, and NIK and card numbers are invalid on purpose, so they are only good for filling a form or a table. A match with a real name is a coincidence.',
    types: {
      rowNumber: 'Row number', uuid: 'UUID', fullName: 'Full name', firstName: 'First name', lastName: 'Last name', gender: 'Gender', email: 'Email', username: 'Username', phone: 'Phone (not real)', street: 'Street address', city: 'City', province: 'Province / state', postcode: 'Postcode', company: 'Company', job: 'Job title',
      product: 'Product', price: 'Price', integer: 'Whole number', decimal: 'Decimal number', boolean: 'True / false', date: 'Date', datetime: 'Date and time', word: 'Word', sentence: 'Sentence', url: 'Web address', ip: 'IP address', color: 'Colour (hex)', nik: 'NIK (invalid test value)', card: 'Card number (invalid test value)', custom: 'Your own list',
    } as Record<FieldType, string>,
  },
  id: {
    data: 'Nama dan tempat', idn: 'Indonesia', eng: 'Inggris (AS)', start: 'Mulai dari', presets: { users: 'Pengguna', orders: 'Pesanan', staff: 'Karyawan' },
    columns: 'Kolom', name: 'Nama kolom', type: 'Isi', min: 'Dari', max: 'Sampai', y1: 'Dari tahun', y2: 'Sampai tahun', list: 'Nilai, pisahkan dengan koma', blank: 'Kosong %', add: 'Tambah kolom', remove: (n: string) => `Hapus ${n}`,
    rows: 'Jumlah baris', rowsBad: (m: string) => `Ketik jumlah baris dari 1 sampai ${m}.`, seed: 'Seed', seedHint: 'Seed dan kolom yang sama selalu menghasilkan data yang sama, berguna untuk pengujian.', again: 'Data baru',
    format: 'Format', table: 'Nama tabel', dialect: 'Database', create: 'Sertakan CREATE TABLE', preview: '10 baris pertama', noCols: 'Tambahkan minimal satu kolom.', dup: (n: string) => `Ada dua kolom bernama “${n}”. Beri nama yang berbeda.`, noName: 'Setiap kolom perlu nama.',
    safe: 'Semua data ini karangan dan tidak bisa menghubungi orang sungguhan: email memakai example.com, nomor telepon tidak bisa dihubungi, serta NIK dan nomor kartu sengaja dibuat tidak valid sehingga hanya berguna untuk mengisi formulir atau tabel percobaan. Kesamaan nama hanyalah kebetulan.',
    types: {
      rowNumber: 'Nomor baris', uuid: 'UUID', fullName: 'Nama lengkap', firstName: 'Nama depan', lastName: 'Nama belakang', gender: 'Jenis kelamin', email: 'Email', username: 'Username', phone: 'Telepon (bukan nomor asli)', street: 'Alamat jalan', city: 'Kota', province: 'Provinsi / negara bagian', postcode: 'Kode pos', company: 'Perusahaan', job: 'Pekerjaan',
      product: 'Produk', price: 'Harga', integer: 'Bilangan bulat', decimal: 'Bilangan desimal', boolean: 'Benar / salah', date: 'Tanggal', datetime: 'Tanggal dan jam', word: 'Kata', sentence: 'Kalimat', url: 'Alamat web', ip: 'Alamat IP', color: 'Warna (hex)', nik: 'NIK (nilai uji tidak valid)', card: 'Nomor kartu (nilai uji tidak valid)', custom: 'Daftar Anda sendiri',
    } as Record<FieldType, string>,
  },
};

type Format = 'csv' | 'json' | 'sql';
interface Saved { columns: Column[]; data: 'id' | 'en' }
const isSaved = (v: unknown): v is Saved => {
  const s = v as Saved | null;
  return !!s && (s.data === 'id' || s.data === 'en') && Array.isArray(s.columns) && s.columns.every(c => c && typeof c.name === 'string' && FIELD_TYPES.includes(c.type));
};
const RANGED: FieldType[] = ['integer', 'decimal', 'price'];
const DATED: FieldType[] = ['date', 'datetime'];

const toNumber = (text: string) => { const v = text.trim().replace(',', '.'); return v && Number.isFinite(Number(v)) ? Number(v) : undefined; };
/** An optional number, kept as text so that "1," or "-" can be typed. */
function NumberBox({ label, placeholder, value, onChange, className }: { label: string; placeholder: string; value: number | undefined; onChange: (n: number | undefined) => void; className: string }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  // A preset or the saved set-up can change the value from outside.
  useEffect(() => setText(old => (toNumber(old) === value ? old : value === undefined ? '' : String(value))), [value]);
  return <input aria-label={label} placeholder={placeholder} value={text} inputMode="decimal" className={className} onChange={e => { setText(e.target.value); onChange(toNumber(e.target.value)); }} />;
}

export default function FakeDataGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [{ columns, data }, setSaved] = useStored<Saved>('gwt:fake-data', { columns: PRESETS[0].columns, data: lang }, isSaved);
  const [rowsText, setRowsText] = useState('100');
  const [seed, setSeed] = useState('contoh');
  const [format, setFormat] = useState<Format>('csv');
  const [sql, setSql] = useState<SqlOptions>({ table: 'users', dialect: 'standard', create: true });
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  const rows = /^\d+$/.test(rowsText.trim()) ? Number(rowsText) : 0;
  const rowsOk = rows >= 1 && rows <= MAX_ROWS;
  const named = columns.map(c => ({ ...c, name: c.name.trim() }));
  const twice = named.find((c, i) => c.name && named.findIndex(x => x.name === c.name) !== i);
  const problem = !columns.length ? t.noCols : named.some(c => !c.name) ? t.noName : twice ? t.dup(twice.name) : null;
  const table = useMemo(() => (now && rowsOk ? generateRows({ columns, rows, lang: data, now }, seededRng(seed)) : []), [columns, rows, rowsOk, data, seed, now]);
  const ready = !problem && table.length > 0;
  const out = !ready ? '' : format === 'csv' ? toCsv(named, table) : format === 'json' ? toJson(named, table) : toSql(named, table, { ...sql, table: sql.table.trim() || 'users' });

  const setColumns = (f: (c: Column[]) => Column[]) => setSaved(s => ({ ...s, columns: f(s.columns) }));
  const patch = (i: number, p: Partial<Column>) => setColumns(cs => cs.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const nf = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');
  const field = 'w-full min-w-0 border-2 border-border bg-background p-2 text-sm';
  const h2 = 'text-sm font-black uppercase tracking-wide';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="space-y-1"><p className="text-sm font-semibold">{t.data}</p><Segmented label={t.data} value={data} onChange={v => setSaved(s => ({ ...s, data: v }))} options={[{ value: 'id', label: t.idn }, { value: 'en', label: t.eng }]} /></div>
        <div className="space-y-1"><p className="text-sm font-semibold">{t.start}</p>
          <div className="flex flex-wrap gap-1">{PRESETS.map(p => <button key={p.id} type="button" onClick={() => setColumns(() => p.columns)} className="border-2 border-border bg-muted px-3 py-1.5 text-sm font-bold">{t.presets[p.id]}</button>)}</div>
        </div>
      </div>

      <section className="space-y-2">
        <h2 className={h2}>{t.columns}</h2>
        <ul data-testid="columns" className="space-y-2">
          {columns.map((c, i) => (
            <li key={`${i}-${c.type}-${columns.length}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2 border-2 border-border bg-muted p-2 lg:grid-cols-[12rem_16rem_minmax(0,1fr)_6rem_2rem]">
              <input aria-label={`${t.name} ${i + 1}`} value={c.name} onChange={e => patch(i, { name: e.target.value })} spellCheck={false} className={`${field} font-mono`} />
              <select aria-label={`${t.type} ${i + 1}`} value={c.type} onChange={e => patch(i, { type: e.target.value as FieldType, min: undefined, max: undefined })} className={field}>{FIELD_TYPES.map(f => <option key={f} value={f}>{t.types[f]}</option>)}</select>
              <button type="button" aria-label={t.remove(c.name || String(i + 1))} onClick={() => setColumns(cs => cs.filter((_, j) => j !== i))} className="flex items-center justify-center text-muted-foreground hover:text-foreground lg:order-last"><X className="h-4 w-4" /></button>
              <div className="col-span-2 flex min-w-0 gap-2 lg:col-span-1">
                {c.type === 'custom' && <input aria-label={`${t.list} ${i + 1}`} placeholder={t.list} value={c.list ?? ''} onChange={e => patch(i, { list: e.target.value })} className={field} />}
                {(RANGED.includes(c.type) || DATED.includes(c.type)) && (
                  <>
                    <NumberBox label={`${DATED.includes(c.type) ? t.y1 : t.min} ${i + 1}`} placeholder={t.min} value={c.min} onChange={v => patch(i, { min: v })} className={field} />
                    <NumberBox label={`${DATED.includes(c.type) ? t.y2 : t.max} ${i + 1}`} placeholder={t.max} value={c.max} onChange={v => patch(i, { max: v })} className={field} />
                  </>
                )}
                <select aria-label={`${t.blank} ${i + 1}`} value={c.blank ?? 0} onChange={e => patch(i, { blank: +e.target.value })} className={`${field} !w-28 shrink-0 lg:hidden`}>{[0, 5, 10, 25, 50].map(b => <option key={b} value={b}>{t.blank.replace('%', '')}{b}%</option>)}</select>
              </div>
              <select aria-label={`${t.blank} ${i + 1}`} value={c.blank ?? 0} onChange={e => patch(i, { blank: +e.target.value })} title={t.blank} className={`${field} hidden lg:block`}>{[0, 5, 10, 25, 50].map(b => <option key={b} value={b}>∅ {b}%</option>)}</select>
            </li>
          ))}
        </ul>
        <Button variant="secondary" onClick={() => setColumns(cs => [...cs, { name: `column_${cs.length + 1}`, type: 'word' }])}><Plus className="h-4 w-4" />{t.add}</Button>
      </section>

      <div className="grid items-end gap-3 text-sm sm:grid-cols-[8rem_12rem_auto]">
        <label className="space-y-1"><span className="block font-semibold">{t.rows}</span><input value={rowsText} onChange={e => setRowsText(e.target.value)} inputMode="numeric" className={field} /></label>
        <label className="space-y-1"><span className="block font-semibold">{t.seed}</span><input value={seed} onChange={e => setSeed(e.target.value)} spellCheck={false} className={field} /></label>
        <Button className="justify-self-start" onClick={() => setSeed(Array.from(crypto.getRandomValues(new Uint8Array(4)), b => b.toString(16).padStart(2, '0')).join(''))}><RefreshCw className="h-4 w-4" />{t.again}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t.seedHint}</p>
      {!rowsOk && <Alert variant="error">{t.rowsBad(nf(MAX_ROWS))}</Alert>}
      {problem && <Alert variant="error">{problem}</Alert>}

      <section className="space-y-3">
        <Segmented label={t.format} value={format} onChange={setFormat} options={[{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }, { value: 'sql', label: 'SQL' }]} />
        {format === 'sql' && (
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="space-y-1"><span className="block font-semibold">{t.table}</span><input value={sql.table} onChange={e => setSql({ ...sql, table: e.target.value })} spellCheck={false} className={field} /></label>
            <label className="space-y-1"><span className="block font-semibold">{t.dialect}</span><select value={sql.dialect} onChange={e => setSql({ ...sql, dialect: e.target.value as SqlOptions['dialect'] })} className={field}><option value="standard">PostgreSQL / SQLite</option><option value="mysql">MySQL / MariaDB</option></select></label>
            <label className="flex items-center gap-2 pb-2"><input type="checkbox" checked={sql.create} onChange={e => setSql({ ...sql, create: e.target.checked })} className="h-4 w-4 accent-accent" />{t.create}</label>
          </div>
        )}
        {ready && (
          <>
            <div className="flex flex-wrap gap-2"><CopyButton value={out} /><DownloadTextButton text={out} filename={`data.${format}`} mime={format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv;charset=utf-8' : 'application/sql'} /></div>
            <h2 className={h2}>{t.preview}</h2>
            {format === 'csv'
              ? (
                <div className="overflow-x-auto border-2 border-border">
                  <table data-testid="preview" className="w-full whitespace-nowrap text-sm">
                    <thead className="bg-muted"><tr>{named.map(c => <th key={c.name} className="px-2 py-1 text-left font-mono">{c.name}</th>)}</tr></thead>
                    <tbody>{table.slice(0, 10).map((r, i) => <tr key={i} className="border-t border-border">{r.map((v, j) => <td key={j} className="px-2 py-1">{v === null ? '' : String(v)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )
              : <pre data-testid="preview" className="max-h-96 overflow-auto border-2 border-border bg-muted p-3 text-xs">{format === 'json' ? toJson(named, table.slice(0, 10)) : toSql(named, table.slice(0, 10), { ...sql, table: sql.table.trim() || 'users' })}</pre>}
          </>
        )}
      </section>
      <p className="text-sm text-muted-foreground">{t.safe}</p>
    </div>
  );
}
