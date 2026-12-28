import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, FileDown, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import { YEARS_WITH_HOLIDAYS } from '@/tools/calculators/kalender.lib';
import { loadJson, saveJson, todayIso } from '@/tools/documents/doc-common.lib';
import { artPdf, artSvg, loadMeasure, type ArtMeasure } from '@/tools/documents/art.lib';
import {
  COLUMNS, COLUMN_LABEL, MAX_NAMES, PAPER, defaultMonthly, defaultSignIn, monthDays, monthlyPages, monthlySheet, signInPages, signInSheet, splitNames,
  type Column, type Monthly, type SignIn, type Weekend,
} from '@/tools/documents/attendance.lib';
import { AreaField, CheckField, Choice, Section, SelectField, TextField, fmt, iconButton } from './DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Make an attendance sheet to print or to fill in with Excel: a monthly grid for a class or team, or a sign-in list for an event.',
  kind: 'Type of sheet', monthly: 'Monthly grid', event: 'Event sign-in',
  title: 'Title', org: 'School or company', group: 'Class or department', groupPh: 'Class 7A', month: 'Month', names: 'Names, one per line', namesHint: 'Paste them from a spreadsheet; numbers in front are removed. Up to {n} names. Leave empty for a blank sheet.', count: '{n} names',
  blank: 'Rows (at least)', blankMonth: 'Empty rows without names', days: 'Days off', weekend: 'Weekly days off', satsun: 'Saturday and Sunday', sun: 'Sunday only', fri: 'Friday only', none: 'None', holidays: 'Shade Indonesian public holidays', leave: 'Shade collective leave (cuti bersama)', extra: 'Other days off', extraHint: 'Day numbers, for example 3, 14-20',
  noData: 'This tool has the official holiday list for {y} only. For {m}, add the holidays under “Other days off”.', legend: 'Codes and meaning', legendHint: 'Each code gets its own total column.', signRole: 'Signed by (position)', signName: 'Signed by (name)',
  paper: 'Paper', a4: 'A4', f4: 'F4 / Folio', layout: 'Page', portrait: 'Upright', landscape: 'Sideways', date: 'Date', time: 'Time', timePh: '09.00–12.00', place: 'Place', columns: 'Columns', zigzag: 'Number the signature boxes left and right', eventOrg: 'Organiser',
  preview: 'Preview', prev: 'Previous page', next: 'Next page', at: 'Page {i} of {n}', pdf: 'Download PDF', xlsx: 'Download Excel', failed: 'The file could not be made.', noMonth: 'Choose a month.',
  source: 'Holidays: joint ministerial decree (SKB 3 Menteri) for {y}.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buat daftar hadir untuk dicetak atau diisi di Excel: absensi bulanan untuk kelas atau karyawan, atau daftar hadir tamu dan peserta acara.',
    kind: 'Jenis daftar hadir', monthly: 'Absensi bulanan', event: 'Daftar hadir acara',
    title: 'Judul', org: 'Sekolah atau perusahaan', group: 'Kelas atau bagian', groupPh: 'Kelas 7A', month: 'Bulan', names: 'Nama, satu per baris', namesHint: 'Tempel dari spreadsheet; nomor di depannya dihapus. Maksimal {n} nama. Kosongkan untuk lembar kosong.', count: '{n} nama',
    blank: 'Jumlah baris (minimal)', blankMonth: 'Baris kosong tanpa nama', days: 'Hari libur', weekend: 'Libur mingguan', satsun: 'Sabtu dan Minggu', sun: 'Minggu saja', fri: 'Jumat saja', none: 'Tidak ada', holidays: 'Tandai libur nasional', leave: 'Tandai cuti bersama', extra: 'Hari libur lain', extraHint: 'Tanggalnya saja, misalnya 3, 14-20',
    noData: 'Daftar libur resmi hanya tersedia untuk tahun {y}. Untuk {m}, isi hari liburnya di “Hari libur lain”.', legend: 'Kode dan artinya', legendHint: 'Setiap kode mendapat kolom jumlah sendiri.', signRole: 'Penanda tangan (jabatan)', signName: 'Penanda tangan (nama)',
    paper: 'Kertas', a4: 'A4', f4: 'F4 / Folio', layout: 'Halaman', portrait: 'Tegak', landscape: 'Mendatar', date: 'Tanggal', time: 'Waktu', timePh: '09.00–12.00', place: 'Tempat', columns: 'Kolom', zigzag: 'Nomori kotak tanda tangan kiri dan kanan', eventOrg: 'Penyelenggara',
    preview: 'Pratinjau', prev: 'Halaman sebelumnya', next: 'Halaman berikutnya', at: 'Halaman {i} dari {n}', pdf: 'Unduh PDF', xlsx: 'Unduh Excel', failed: 'Berkas gagal dibuat.', noMonth: 'Pilih bulannya.',
    source: 'Libur nasional: SKB 3 Menteri untuk {y}.',
  },
};

const STORE = 'gwt:attendance-sheet:v1';
interface Draft { kind: 'monthly' | 'event'; monthly: Monthly; event: SignIn; names: string }
/** Keep saved values only where they have the type the default has. */
function merge<T extends object>(d: T, raw: unknown): T {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof s[k] === typeof v && Array.isArray(s[k]) === Array.isArray(v) ? s[k] : v])) as T;
}
function restore(raw: unknown, lang: Lang, today: string): Draft {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<Draft>;
  const monthly = merge(defaultMonthly(lang, today.slice(0, 7)), s.monthly), event = merge({ ...defaultSignIn(lang), date: today }, s.event);
  if (!['satsun', 'sun', 'fri', 'none'].includes(monthly.weekend)) monthly.weekend = 'satsun';
  for (const x of [monthly, event]) if (!(x.paper in PAPER)) x.paper = 'a4';
  event.columns = COLUMNS.filter(c => event.columns.includes(c));
  return { kind: s.kind === 'event' ? 'event' : 'monthly', monthly, event, names: typeof s.names === 'string' ? s.names : '' };
}

export default function AttendanceSheet({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [d, setD] = useState<Draft>(() => restore(null, lang, ''));
  const [loaded, setLoaded] = useState(false);
  const [measure, setMeasure] = useState<ArtMeasure | null>(null);
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    setD(restore(loadJson(STORE), lang, todayIso())); setLoaded(true);
    let live = true;
    void loadMeasure().then(m => { if (live) setMeasure(() => m); });
    return () => { live = false; };
  }, [lang]);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, d), 300);
    return () => clearTimeout(id);
  }, [d, loaded]);

  const setM = (p: Partial<Monthly>) => { setError(''); setD(x => ({ ...x, monthly: { ...x.monthly, ...p } })); };
  const setE = (p: Partial<SignIn>) => { setError(''); setD(x => ({ ...x, event: { ...x.event, ...p } })); };
  const names = useMemo(() => splitNames(d.names), [d.names]);
  const m = useMemo(() => ({ ...d.monthly, names }), [d.monthly, names]), e = useMemo(() => ({ ...d.event, names }), [d.event, names]);
  const isMonth = d.kind === 'monthly', year = Number(m.month.slice(0, 4));
  const pages = useMemo(() => (measure ? (isMonth ? monthlyPages(m, measure, lang) : signInPages(e, measure, lang)) : []), [measure, isMonth, m, e, lang]);
  const shown = Math.min(at, Math.max(0, pages.length - 1));
  const svg = useMemo(() => (pages[shown] && measure ? artSvg(pages[shown], measure) : ''), [pages, shown, measure]);
  const known = YEARS_WITH_HOLIDAYS.includes(year);

  const base = isMonth ? `${lang === 'id' ? 'absensi' : 'attendance'}-${m.month}` : `${lang === 'id' ? 'daftar-hadir' : 'sign-in'}${e.date ? `-${e.date}` : ''}`;
  const save = async (kind: 'pdf' | 'xlsx') => {
    if (isMonth && !monthDays(m.month, m, lang).length) { setError(t.noMonth); return; }
    setError('');
    try {
      let blob: Blob;
      if (kind === 'pdf') blob = new Blob([await artPdf(pages, isMonth ? m.title : e.title) as BlobPart], { type: 'application/pdf' });
      else {
        const { xlsxBytes } = await import('@/tools/documents/xlsx-lite.lib');
        blob = new Blob([xlsxBytes([isMonth ? monthlySheet(m, lang) : signInSheet(e, lang)]) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      }
      await downloadService.download(blob, `${base}.${kind}`);
    } catch { setError(t.failed); }
  };
  const rowsInput = (label: string, value: number, on: (n: number) => void) => (
    <label className="block min-w-0 space-y-1 text-sm">
      <span className="block font-semibold">{label}</span>
      <input type="text" inputMode="numeric" value={value || ''} onChange={x => on(Math.min(MAX_NAMES, Number(x.target.value.replace(/\D/g, '')) || 0))} className="w-full min-w-0 border-2 border-border bg-muted p-2 text-sm" />
    </label>
  );
  const papers = [['a4', t.a4], ['f4', t.f4]] as const;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Choice label={t.kind} value={d.kind} onChange={kind => { setD(x => ({ ...x, kind })); setAt(0); setError(''); }} options={[['monthly', t.monthly], ['event', t.event]]} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="min-w-0 space-y-3">
          <div className="space-y-3 border-2 border-border p-3">
            {isMonth ? <>
              <div className="grid grid-cols-2 gap-3">
                <TextField label={t.month} type="month" value={m.month} onChange={month => setM({ month })} />
                <TextField label={t.group} value={m.group} placeholder={t.groupPh} onChange={group => setM({ group })} />
              </div>
              <TextField label={t.org} value={m.org} onChange={org => setM({ org })} />
              <TextField label={t.title} value={m.title} onChange={title => setM({ title })} />
            </> : <>
              <TextField label={t.title} value={e.title} onChange={title => setE({ title })} />
              <TextField label={t.eventOrg} value={e.org} onChange={org => setE({ org })} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label={t.date} type="date" value={e.date} onChange={date => setE({ date })} />
                <TextField label={t.time} value={e.time} placeholder={t.timePh} onChange={time => setE({ time })} />
              </div>
              <TextField label={t.place} value={e.place} onChange={place => setE({ place })} />
            </>}
            <AreaField label={t.names} rows={6} value={d.names} onChange={v => { setD(x => ({ ...x, names: v })); setAt(0); }} hint={fmt(t.namesHint, { n: MAX_NAMES })} />
            <p className="text-sm font-semibold" data-testid="name-count">{fmt(t.count, { n: names.length })}</p>
          </div>
          {isMonth ? <>
            <Section title={t.days}>
              <SelectField label={t.weekend} value={m.weekend} onChange={(weekend: Weekend) => setM({ weekend })} options={[['satsun', t.satsun], ['sun', t.sun], ['fri', t.fri], ['none', t.none]]} />
              <div>
                <CheckField label={t.holidays} checked={m.holidays} onChange={holidays => setM({ holidays })} />
                <CheckField label={t.leave} checked={m.leave} onChange={leave => setM({ leave })} />
              </div>
              {(m.holidays || m.leave) && year > 0 && <p className="text-xs text-muted-foreground" data-testid="holiday-note">{known ? fmt(t.source, { y: year }) : fmt(t.noData, { y: YEARS_WITH_HOLIDAYS.join(', '), m: m.month })}</p>}
              <TextField label={t.extra} value={m.extra} onChange={extra => setM({ extra })} hint={t.extraHint} />
            </Section>
            <Section title={t.legend}>
              <TextField label={t.legend} value={m.legend} onChange={legend => setM({ legend })} hint={t.legendHint} />
              <div className="grid grid-cols-2 gap-3">
                <TextField label={t.signRole} value={m.signRole} onChange={signRole => setM({ signRole })} />
                <TextField label={t.signName} value={m.signName} onChange={signName => setM({ signName })} />
                <SelectField label={t.paper} value={m.paper} onChange={paper => setM({ paper })} options={papers} />
                {rowsInput(t.blankMonth, m.blank, blank => setM({ blank }))}
              </div>
            </Section>
          </> : (
            <Section title={t.columns}>
              <div className="grid grid-cols-2 gap-x-3">
                {COLUMNS.map((c: Column) => <CheckField key={c} label={COLUMN_LABEL[lang][c]} checked={e.columns.includes(c)} onChange={on => setE({ columns: on ? [...e.columns, c] : e.columns.filter(x => x !== c) })} />)}
              </div>
              <CheckField label={t.zigzag} checked={e.zigzag} onChange={zigzag => setE({ zigzag })} />
              <div className="grid grid-cols-2 gap-3">
                <SelectField label={t.paper} value={e.paper} onChange={paper => setE({ paper })} options={papers} />
                <SelectField label={t.layout} value={e.landscape ? 'l' : 'p'} onChange={v => setE({ landscape: v === 'l' })} options={[['p', t.portrait], ['l', t.landscape]]} />
                {rowsInput(t.blank, e.rows, rows => setE({ rows }))}
              </div>
            </Section>
          )}
        </div>
        <div className="min-w-0 space-y-3 lg:sticky lg:top-20 lg:self-start">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide">{t.preview}</h2>
            {pages.length > 1 && <div className="flex items-center gap-2 text-sm">
              <button type="button" className={iconButton} aria-label={t.prev} disabled={shown === 0} onClick={() => setAt(shown - 1)}><ChevronLeft className="h-4 w-4" /></button>
              <span className="tabular-nums" data-testid="position">{fmt(t.at, { i: shown + 1, n: pages.length })}</span>
              <button type="button" className={iconButton} aria-label={t.next} disabled={shown >= pages.length - 1} onClick={() => setAt(shown + 1)}><ChevronRight className="h-4 w-4" /></button>
            </div>}
          </div>
          <div className="overflow-x-auto border-2 border-border bg-white shadow-brutal-sm" tabIndex={0} role="region" aria-label={t.preview}>
            <div className={`[&>svg]:block ${isMonth || e.landscape ? 'min-w-[640px]' : ''}`} data-testid="sheet-preview" dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
          {error && <Alert variant="error">{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void save('pdf')} disabled={!measure}><FileDown className="h-4 w-4" />{t.pdf}</Button>
            <Button variant="secondary" onClick={() => void save('xlsx')} disabled={!measure}><FileSpreadsheet className="h-4 w-4" />{t.xlsx}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
