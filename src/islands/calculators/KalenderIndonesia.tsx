import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { downloadService } from '@/services/download';
import { holidaysFor, monthGrid, dayInfo, longBreaks, holidaysIcs, HOLIDAY_SOURCE, type Holiday } from '@/tools/calculators/kalender.lib';
import type { Lang } from '@/i18n/config';

const TR: Record<Lang, {
  intro: string; year: string; yearView: string; monthView: string; prev: string; next: string; print: string; ics: string;
  holidays: string; libur: string; cuti: string; sunday: string; breaks: string; days: (n: number) => string; noData: (y: number) => string;
  source: string; hijriNote: string; pasaranNote: string; days7: string[]; detailOff: string;
}> = {
  en: {
    intro: 'The Indonesian calendar with every national holiday and collective leave day (cuti bersama) from the official decree, Javanese market days (pasaran) and Hijri dates. Print it or add the holidays to your calendar app.',
    year: 'Year', yearView: 'Year', monthView: 'Month', prev: 'Previous month', next: 'Next month', print: 'Print', ics: 'Add to calendar (.ics)',
    holidays: 'Holidays and collective leave', libur: 'National holiday', cuti: 'Collective leave', sunday: 'Sunday', breaks: 'Long weekends',
    days: n => `${n} days`, noData: y => `The official holiday list for ${y} hasn’t been published yet — the calendar shows dates, pasaran and Hijri dates only.`,
    source: 'Source', hijriNote: 'Hijri dates are approximate (±1 day); official dates are set by the Ministry of Religious Affairs.',
    pasaranNote: 'Small text under each date: Javanese pasaran (Legi, Pahing, Pon, Wage, Kliwon).',
    days7: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], detailOff: 'Day off',
  },
  id: {
    intro: 'Kalender Indonesia lengkap dengan semua hari libur nasional dan cuti bersama dari SKB resmi, pasaran Jawa, dan tanggal Hijriah. Cetak, atau masukkan hari liburnya ke aplikasi kalender Anda.',
    year: 'Tahun', yearView: 'Setahun', monthView: 'Sebulan', prev: 'Bulan sebelumnya', next: 'Bulan berikutnya', print: 'Cetak', ics: 'Tambah ke kalender (.ics)',
    holidays: 'Libur nasional dan cuti bersama', libur: 'Libur nasional', cuti: 'Cuti bersama', sunday: 'Minggu', breaks: 'Libur panjang',
    days: n => `${n} hari`, noData: y => `Daftar libur resmi ${y} belum diterbitkan — kalender hanya menampilkan tanggal, pasaran, dan tanggal Hijriah.`,
    source: 'Sumber', hijriNote: 'Tanggal Hijriah perkiraan (±1 hari); tanggal resmi ditetapkan Kementerian Agama.',
    pasaranNote: 'Teks kecil di bawah tanggal: pasaran Jawa (Legi, Pahing, Pon, Wage, Kliwon).',
    days7: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'], detailOff: 'Hari libur',
  },
};

const YEARS = [2026, 2027, 2028, 2029, 2030];

export default function KalenderIndonesia({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const L = lang === 'id' ? 'id' : 'en';
  const [year, setYear] = useState(2027);
  const [view, setView] = useState<'year' | 'month'>('year');
  const [month, setMonth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const holidays = holidaysFor(year);
  const byDate = useMemo(() => {
    const m = new Map<string, Holiday[]>();
    for (const h of holidays) m.set(h.date, [...(m.get(h.date) ?? []), h]);
    return m;
  }, [holidays]);
  const breaks = useMemo(() => longBreaks(year), [year]);
  const monthName = (m: number) => new Intl.DateTimeFormat(L, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(year, m, 1)));
  const fmtDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat(L, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  };
  const name = (h: Holiday) => (lang === 'id' ? h.nameId : h.nameEn);
  const detail = picked ? (() => { const [y, m, d] = picked.split('-').map(Number); return dayInfo(y, m - 1, d, L); })() : null;

  const Month = ({ m, big }: { m: number; big: boolean }) => (
    <section className="break-inside-avoid border-2 border-border" aria-label={`${monthName(m)} ${year}`}>
      <h3 className="border-b-2 border-border bg-muted px-2 py-1 text-xs font-black uppercase tracking-wide">{monthName(m)}</h3>
      <table className="w-full table-fixed text-center">
        <thead><tr>{t.days7.map((d, i) => <th key={d} className={`py-0.5 text-[10px] font-bold uppercase ${i === 6 ? 'text-red-600' : 'text-muted-foreground'}`}>{d}</th>)}</tr></thead>
        <tbody>
          {monthGrid(year, m).map((week, w) => (
            <tr key={w}>
              {week.map((day, i) => {
                if (!day) return <td key={i} />;
                const iso = `${year}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const hs = byDate.get(iso) ?? [];
                const libur = hs.some(h => h.type === 'libur');
                const cuti = !libur && hs.some(h => h.type === 'cuti');
                const info = big ? dayInfo(year, m, day, L) : null;
                return (
                  <td key={i} className="p-0">
                    <button type="button" onClick={() => setPicked(iso)} data-date={iso} title={hs.map(name).join(', ') || undefined}
                      className={`w-full ${big ? 'min-h-16 p-1 text-left align-top' : 'py-0.5'} text-sm tabular-nums
                        ${libur || i === 6 ? 'font-bold text-red-600' : ''} ${libur ? 'bg-red-100 dark:bg-red-950/50' : cuti ? 'bg-amber-100 font-bold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' : ''}
                        ${picked === iso ? 'outline outline-2 outline-accent' : ''}`}>
                      <span className="block">{day}</span>
                      {info && <span className="block text-[10px] font-normal text-muted-foreground">{info.pasaran} · {info.hijri.replace(/ \d+ H$| AH$/, '')}</span>}
                      {info && hs.map(h => <span key={h.nameId} className="block text-[10px] leading-tight">{name(h)}</span>)}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground print:hidden">{t.intro}</p>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="flex items-center gap-2 text-sm">
          <span className="font-bold uppercase tracking-wide text-muted-foreground">{t.year}</span>
          <select aria-label={t.year} value={year} onChange={e => { setYear(+e.target.value); setPicked(null); }} className="h-10 border-2 border-border bg-muted px-2 text-sm">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
        <div role="radiogroup" className="flex">
          {(['year', 'month'] as const).map(v => (
            <Button key={v} variant={view === v ? 'primary' : 'secondary'} aria-pressed={view === v} onClick={() => setView(v)}>{v === 'year' ? t.yearView : t.monthView}</Button>
          ))}
        </div>
        <Button variant="secondary" onClick={() => window.print()} className="ml-auto"><Printer className="h-4 w-4" />{t.print}</Button>
        {holidays.length > 0 && (
          <Button variant="secondary" onClick={() => downloadService.download(new Blob([holidaysIcs(year, L)], { type: 'text/calendar' }), `${lang === 'id' ? 'libur-nasional' : 'indonesian-holidays'}-${year}.ics`)}>
            <Download className="h-4 w-4" />{t.ics}
          </Button>
        )}
      </div>

      {!holidays.length && <p className="border-2 border-border bg-muted p-3 text-sm">{t.noData(year)}</p>}

      <h2 className="hidden text-2xl font-black print:block">{lang === 'id' ? 'Kalender' : 'Calendar'} {year}</h2>
      {view === 'year' ? (
        <div data-testid="year-grid" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
          {Array.from({ length: 12 }, (_, m) => <Month key={m} m={m} big={false} />)}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-2 print:hidden">
            <Button variant="secondary" aria-label={t.prev} onClick={() => setMonth(m => (m + 11) % 12)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="min-w-32 text-center font-black">{monthName(month)} {year}</span>
            <Button variant="secondary" aria-label={t.next} onClick={() => setMonth(m => (m + 1) % 12)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <Month m={month} big />
        </div>
      )}

      {detail && (
        <section data-testid="day-detail" className="border-2 border-border p-3 text-sm print:hidden">
          <p className="flex items-center gap-2 font-black"><CalendarDays className="h-4 w-4" />{fmtDate(detail.date)} {year}</p>
          <p>{['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][detail.weekday]} {detail.pasaran} · {detail.hijri}</p>
          {detail.holidays.map(h => <p key={h.nameId} className={h.type === 'libur' ? 'font-bold text-red-600' : 'font-bold text-amber-700 dark:text-amber-300'}>{name(h)} — {h.type === 'libur' ? t.libur : t.cuti}</p>)}
          {!detail.holidays.length && detail.off && <p className="text-red-600">{t.sunday}</p>}
        </section>
      )}

      {holidays.length > 0 && (
        <section className="space-y-2 break-before-page">
          <h2 className="text-sm font-black uppercase tracking-wide">{t.holidays} {year}</h2>
          <table data-testid="holiday-list" className="w-full border-2 border-border text-sm">
            <tbody>
              {holidays.map(h => (
                <tr key={h.date + h.type} className="border-t border-border">
                  <td className="w-36 px-2 py-1 align-top tabular-nums sm:w-56">{fmtDate(h.date)}</td>
                  <td className="px-2 py-1">
                    {name(h)}
                    <span className={`block text-[10px] font-bold uppercase tracking-wide ${h.type === 'libur' ? 'text-red-600' : 'text-amber-700 dark:text-amber-300'}`}>{h.type === 'libur' ? t.libur : t.cuti}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {breaks.length > 0 && (
            <>
              <h2 className="pt-2 text-sm font-black uppercase tracking-wide">{t.breaks} {year}</h2>
              <ul data-testid="long-breaks" className="space-y-1 text-sm">
                {breaks.map(b => <li key={b.start}><span className="font-bold">{t.days(b.days)}</span>: {fmtDate(b.start)} – {fmtDate(b.end)}</li>)}
              </ul>
            </>
          )}
          <p className="text-xs text-muted-foreground">{t.source}: {HOLIDAY_SOURCE[year]}. {t.hijriNote} {t.pasaranNote}</p>
        </section>
      )}
    </div>
  );
}
