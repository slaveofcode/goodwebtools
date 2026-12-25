import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowLeftRight, ChevronLeft, ChevronRight, CalendarCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import {
  dayDetails, formatGregorian, gregorianFromHijri, hijriFromGregorian, hijriMonthLength, hijriMonthTable,
  HIJRI_MONTHS, WEEKDAYS, type HijriDate,
} from '@/tools/calculators/hijri.lib';
import type { Lang } from '@/i18n/config';

type Dir = 'g2h' | 'h2g';

const TR = {
  en: {
    intro: 'Convert a Gregorian (Masehi) date to the Hijri calendar and back, with the day name and Javanese pasaran. Runs in your browser.',
    today: 'Today', g2h: 'Gregorian → Hijri', h2g: 'Hijri → Gregorian', swap: 'Switch direction',
    gDate: 'Gregorian date', hDay: 'Day', hMonth: 'Hijri month', hYear: 'Hijri year (AH)',
    result: 'Result', weekday: 'Day', pasaran: 'Pasaran (Javanese)', useToday: 'Use today',
    invalid: (m: string, n: number) => `${m} has only ${n} days in this year. Pick a day from 1 to ${n}.`,
    badYear: 'Type a Hijri year from 1 to 9000.', badDate: 'Pick a valid date.',
    table: 'Month table', prev: 'Previous month', next: 'Next month',
    colHijri: 'Hijri', colDate: 'Gregorian', colDay: 'Day', colPasaran: 'Pasaran',
    note: 'This uses the arithmetic (tabular, “islamic-civil”) Hijri calendar, the same one as the Indonesian Calendar tool. Official dates in Indonesia — the start of Ramadan, Idulfitri and Iduladha — are set by the Ministry of Religious Affairs (Kemenag) at the sidang isbat after moon sighting, and can differ from this by a day.',
  },
  id: {
    intro: 'Ubah tanggal Masehi ke kalender Hijriah dan sebaliknya, lengkap dengan nama hari dan pasaran Jawa. Berjalan di browser Anda.',
    today: 'Hari ini', g2h: 'Masehi → Hijriah', h2g: 'Hijriah → Masehi', swap: 'Balik arah',
    gDate: 'Tanggal Masehi', hDay: 'Tanggal', hMonth: 'Bulan Hijriah', hYear: 'Tahun Hijriah (H)',
    result: 'Hasil', weekday: 'Hari', pasaran: 'Pasaran (Jawa)', useToday: 'Pakai hari ini',
    invalid: (m: string, n: number) => `${m} tahun ini hanya ${n} hari. Pilih tanggal 1 sampai ${n}.`,
    badYear: 'Ketik tahun Hijriah dari 1 sampai 9000.', badDate: 'Pilih tanggal yang benar.',
    table: 'Tabel bulan', prev: 'Bulan sebelumnya', next: 'Bulan berikutnya',
    colHijri: 'Hijriah', colDate: 'Masehi', colDay: 'Hari', colPasaran: 'Pasaran',
    note: 'Perhitungan ini memakai kalender Hijriah aritmetika (tabular, “islamic-civil”), sama dengan tool Kalender Indonesia. Tanggal resmi di Indonesia — awal Ramadan, Idulfitri, dan Iduladha — ditetapkan Kementerian Agama (Kemenag) lewat sidang isbat setelah rukyatul hilal, dan bisa berbeda satu hari dari hasil ini.',
  },
};

const todayParts = () => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }; };
const isoOf = (g: { year: number; month: number; day: number }) => `${String(g.year).padStart(4, '0')}-${String(g.month).padStart(2, '0')}-${String(g.day).padStart(2, '0')}`;

export default function HijriConverter({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const L = lang === 'id' ? 'id' : 'en';
  const uid = useId();
  const [dir, setDir] = useState<Dir>('g2h');
  const [gDate, setGDate] = useState('2027-03-10');
  const [hDay, setHDay] = useState('1');
  const [hMonth, setHMonth] = useState(9);
  const [hYear, setHYear] = useState('1448');
  const [today, setToday] = useState<ReturnType<typeof todayParts> | null>(null);
  const [table, setTable] = useState<{ year: number; month: number }>({ year: 1448, month: 10 });

  // Today is read on the client only, so the server render never disagrees with it.
  useEffect(() => {
    const td = todayParts();
    setToday(td);
    setGDate(isoOf(td));
    const h = hijriFromGregorian(td.year, td.month, td.day);
    setHDay(String(h.day)); setHMonth(h.month); setHYear(String(h.year));
    setTable({ year: h.year, month: h.month });
  }, []);

  const g2h = useMemo(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(gDate);
    if (!m) return null;
    return dayDetails(Number(m[1]), Number(m[2]), Number(m[3]), L);
  }, [gDate, L]);

  const h2g = useMemo((): { error: string } | { details: ReturnType<typeof dayDetails>; hijri: HijriDate } => {
    const y = Number(hYear), d = Number(hDay);
    if (!Number.isInteger(y) || y < 1 || y > 9000) return { error: t.badYear };
    const len = hijriMonthLength(y, hMonth);
    const g = gregorianFromHijri(y, hMonth, d);
    if (!g) return { error: t.invalid(HIJRI_MONTHS[L][hMonth - 1], len) };
    return { details: dayDetails(g.year, g.month, g.day, L), hijri: { year: y, month: hMonth, day: d } };
  }, [hYear, hDay, hMonth, L, t]);

  // Keep the month table on the month just converted.
  useEffect(() => {
    if (dir === 'g2h' && g2h) setTable({ year: g2h.hijri.year, month: g2h.hijri.month });
    if (dir === 'h2g' && 'hijri' in h2g) setTable({ year: h2g.hijri.year, month: h2g.hijri.month });
  }, [dir, g2h, h2g]);

  const rows = useMemo(() => (table.year >= 1 ? hijriMonthTable(table.year, table.month) : []), [table]);
  const step = (delta: number) => setTable(({ year, month }) => {
    const m = month + delta;
    return m < 1 ? { year: year - 1, month: 12 } : m > 12 ? { year: year + 1, month: 1 } : { year, month: m };
  });
  const highlight = dir === 'g2h' ? g2h?.date : 'details' in h2g ? h2g.details.date : '';

  const input = 'w-full border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const todayD = today ? dayDetails(today.year, today.month, today.day, L) : null;
  const gLabel = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return formatGregorian({ year: y, month: m, day: d }, L); };

  const resultCard = (main: string, sub: string, weekday: string, pasaran: string) => (
    <div data-testid="result" className="space-y-1 border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
      <div className="text-xs font-bold uppercase tracking-wide">{t.result}</div>
      <div data-testid="result-main" className="text-2xl font-black sm:text-3xl">{main}</div>
      <div className="text-sm">{sub}</div>
      <div className="text-sm">{t.weekday}: <b data-testid="result-weekday">{weekday}</b> · {t.pasaran}: <b data-testid="result-pasaran">{pasaran}</b></div>
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      {todayD && (
        <div data-testid="today" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-2 border-border p-3 text-sm">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{t.today}</span>
          <span className="font-bold">{todayD.weekday} {todayD.pasaran}, {todayD.gregorianLabel}</span>
          <span className="font-black">{todayD.hijriLabel}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(['g2h', 'h2g'] as const).map(k => (
          <button key={k} onClick={() => setDir(k)} aria-pressed={dir === k}
            className={`border-2 px-3 py-1 text-sm font-medium transition-all ${dir === k ? 'border-border bg-accent text-accent-foreground shadow-brutal' : 'border-border hover:shadow-brutal'}`}>
            {t[k]}
          </button>
        ))}
        <Button variant="ghost" aria-label={t.swap} onClick={() => setDir(d => (d === 'g2h' ? 'h2g' : 'g2h'))}><ArrowLeftRight className="h-4 w-4" /></Button>
      </div>

      {dir === 'g2h' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <label htmlFor={`${uid}-g`} className="block font-semibold">{t.gDate}</label>
              <input id={`${uid}-g`} type="date" value={gDate} min="0623-01-01" max="9999-12-31" onChange={e => setGDate(e.target.value)} className={input} />
            </div>
            <Button variant="secondary" onClick={() => today && setGDate(isoOf(today))}><CalendarCheck className="h-4 w-4" />{t.useToday}</Button>
          </div>
          {g2h ? resultCard(g2h.hijriLabel, g2h.gregorianLabel, g2h.weekday, g2h.pasaran) : <Alert variant="error">{t.badDate}</Alert>}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-[4.5rem_1fr_6.5rem] items-end gap-2">
            <div className="space-y-1 text-sm">
              <label htmlFor={`${uid}-hd`} className="block font-semibold">{t.hDay}</label>
              <input id={`${uid}-hd`} value={hDay} onChange={e => setHDay(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" className={input} />
            </div>
            <div className="min-w-0 space-y-1 text-sm">
              <label htmlFor={`${uid}-hm`} className="block font-semibold">{t.hMonth}</label>
              <select id={`${uid}-hm`} value={hMonth} onChange={e => setHMonth(Number(e.target.value))} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
                {HIJRI_MONTHS[L].map((m, i) => <option key={m} value={i + 1}>{i + 1}. {m}</option>)}
              </select>
            </div>
            <div className="space-y-1 text-sm">
              <label htmlFor={`${uid}-hy`} className="block font-semibold">{t.hYear}</label>
              <input id={`${uid}-hy`} value={hYear} onChange={e => setHYear(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" className={input} />
            </div>
          </div>
          {'error' in h2g ? <Alert variant="error">{h2g.error}</Alert>
            : resultCard(h2g.details.gregorianLabel, h2g.details.hijriLabel, h2g.details.weekday, h2g.details.pasaran)}
        </div>
      )}

      {rows.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" aria-label={t.prev} onClick={() => step(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <h3 data-testid="table-title" className="text-center text-sm font-bold">{t.table}: {HIJRI_MONTHS[L][table.month - 1]} {table.year} {L === 'id' ? 'H' : 'AH'}</h3>
            <Button variant="ghost" aria-label={t.next} onClick={() => step(1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="max-h-96 overflow-auto border-2 border-border">
            <table data-testid="month-table" className="w-full text-sm">
              <thead className="sticky top-0 bg-muted text-left text-xs uppercase">
                <tr><th className="px-2 py-1">{t.colHijri}</th><th className="px-2 py-1">{t.colDate}</th><th className="px-2 py-1">{t.colDay}</th><th className="px-2 py-1">{t.colPasaran}</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map(r => (
                  <tr key={r.date} data-date={r.date} className={r.date === highlight ? 'bg-lime-100 font-bold text-black dark:bg-lime-900/40 dark:text-white' : r.weekdayIndex === 5 ? 'bg-muted/50' : ''}>
                    <td className="px-2 py-1 tabular-nums">{r.hijriDay}</td>
                    <td className="px-2 py-1 tabular-nums">{gLabel(r.date)}</td>
                    <td className="px-2 py-1">{WEEKDAYS[L][r.weekdayIndex]}</td>
                    <td className="px-2 py-1">{r.pasaran}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
