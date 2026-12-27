import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Droplet, Egg } from 'lucide-react';
import { checkCycle, cycleDay, dayMarks, monthGrid, predictCycles, CYCLE_RANGE, PERIOD_RANGE } from '@/tools/calculators/cycle.lib';
import { addDays, daysBetween } from '@/tools/calculators/datedur.lib';
import { Alert } from '@/components/ui/Alert';
import { localizePath, type Lang } from '@/i18n/config';
import { Caution, Choice, Field, SectionTitle, Sources, Stat, fieldClass, longDate, useToday } from './HealthUi';

const EN = {
  intro: 'See your likely fertile days, ovulation and next periods for six cycles. Your dates are not saved and never leave your device.',
  last: 'First day of your last period', cycle: 'Cycle length (days)', regular: 'Regular', varies: 'It varies', kind: 'My cycle is',
  shortest: 'Shortest cycle (days)', longest: 'Longest cycle (days)', period: 'Days of bleeding',
  luteal: 'Days from ovulation to period', lutealHint: 'Usually 10 to 16. Leave it at 14 unless you have measured it.', more: 'Advanced',
  errors: {
    date: 'Choose the first day of your last period.', future: 'The last period cannot be in the future.', old: 'This is more than a year ago. Use your most recent period.',
    cycle: `Cycle length must be a whole number from ${CYCLE_RANGE[0]} to ${CYCLE_RANGE[1]} days. See a doctor if yours is usually outside this.`,
    order: 'The shortest cycle is longer than the longest one.', period: `Days of bleeding must be from ${PERIOD_RANGE[0]} to ${PERIOD_RANGE[1]}.`,
  },
  window: 'Next fertile days', windowNow: 'Fertile days now', ovulation: 'Likely ovulation', next: 'Next period', inDays: (n: number) => n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`,
  best: 'Best chance: ovulation day and the two days before it.',
  today: (n: number) => `Today is day ${n} of your cycle.`, rolled: 'Your last period was more than one cycle ago, so these dates were carried forward and are less certain.',
  calendar: 'Calendar', prev: 'Previous month', nextM: 'Next month', legend: { period: 'Period', fertile: 'Fertile', ovulation: 'Ovulation', today: 'Today' }, days: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  table: 'Next six cycles', col: { p: 'Period', f: 'Fertile days', o: 'Ovulation', n: 'Next period' },
  noBirth: 'Do not use this as birth control. Ovulation can move by days from one cycle to the next, and these dates are only a calendar estimate. In the NHS figures, about 24 in 100 women get pregnant in a year when fertile-day methods are not followed exactly.',
  caution: 'This is not medical advice. See a doctor if you have tried for a year without success (six months if you are 35 or older), if your cycles are very irregular, or if your periods stop.',
  due: 'Already pregnant? Work out your due date',
};
const ID: typeof EN = {
  intro: 'Lihat perkiraan masa subur, ovulasi, dan jadwal haid untuk enam siklus. Tanggal Anda tidak disimpan dan tidak keluar dari perangkat ini.',
  last: 'Hari pertama haid terakhir', cycle: 'Panjang siklus (hari)', regular: 'Teratur', varies: 'Berubah-ubah', kind: 'Siklus saya',
  shortest: 'Siklus terpendek (hari)', longest: 'Siklus terpanjang (hari)', period: 'Lama haid (hari)',
  luteal: 'Jarak ovulasi ke haid (hari)', lutealHint: 'Biasanya 10 sampai 16. Biarkan 14 kecuali Anda pernah mengukurnya.', more: 'Lanjutan',
  errors: {
    date: 'Pilih hari pertama haid terakhir Anda.', future: 'Haid terakhir tidak boleh di masa depan.', old: 'Ini sudah lebih dari setahun lalu. Pakai haid yang paling baru.',
    cycle: `Panjang siklus harus bilangan bulat dari ${CYCLE_RANGE[0]} sampai ${CYCLE_RANGE[1]} hari. Periksa ke dokter jika siklus Anda biasanya di luar rentang ini.`,
    order: 'Siklus terpendek lebih panjang daripada siklus terpanjang.', period: `Lama haid harus dari ${PERIOD_RANGE[0]} sampai ${PERIOD_RANGE[1]} hari.`,
  },
  window: 'Masa subur berikutnya', windowNow: 'Sedang masa subur', ovulation: 'Perkiraan ovulasi', next: 'Haid berikutnya', inDays: n => n === 0 ? 'Hari ini' : n === 1 ? 'Besok' : `${n} hari lagi`,
  best: 'Peluang terbesar: hari ovulasi dan dua hari sebelumnya.',
  today: n => `Hari ini hari ke-${n} dalam siklus Anda.`, rolled: 'Haid terakhir Anda sudah lebih dari satu siklus lalu, jadi tanggal ini hasil hitungan lanjutan dan kurang pasti.',
  calendar: 'Kalender', prev: 'Bulan sebelumnya', nextM: 'Bulan berikutnya', legend: { period: 'Haid', fertile: 'Subur', ovulation: 'Ovulasi', today: 'Hari ini' }, days: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
  table: 'Enam siklus ke depan', col: { p: 'Haid', f: 'Masa subur', o: 'Ovulasi', n: 'Haid berikutnya' },
  noBirth: 'Jangan pakai hasil ini sebagai KB. Ovulasi bisa bergeser beberapa hari di tiap siklus, dan tanggal ini hanya perkiraan kalender. Menurut data NHS, sekitar 24 dari 100 perempuan hamil dalam setahun jika metode masa subur tidak diikuti dengan tepat.',
  caution: 'Ini bukan nasihat medis. Periksa ke dokter jika sudah setahun mencoba hamil dan belum berhasil (enam bulan jika usia Anda 35 tahun ke atas), jika siklus sangat tidak teratur, atau jika haid berhenti.',
  due: 'Sudah hamil? Hitung HPL Anda',
};

const whole = (s: string) => (/^\s*\d{1,3}\s*$/.test(s) ? Number(s) : NaN);
const shiftMonth = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

export default function OvulationCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const today = useToday();
  const [last, setLast] = useState('');
  const [kind, setKind] = useState<'regular' | 'varies'>('regular');
  const [cycle, setCycle] = useState('28');
  const [short, setShort] = useState('26');
  const [long, setLong] = useState('32');
  const [period, setPeriod] = useState('5');
  const [luteal, setLuteal] = useState('14');
  const [month, setMonth] = useState('');
  useEffect(() => { if (today) setLast(cur => cur || addDays(today, -7)); }, [today]);

  const input = {
    lastPeriod: last, period: whole(period), luteal: Number(luteal),
    shortest: whole(kind === 'regular' ? cycle : short), longest: whole(kind === 'regular' ? cycle : long),
  };
  const error = today ? checkCycle(input, today) : null;
  const cycles = today && !error ? predictCycles(input, today) : [];
  const upcoming = cycles.find(c => c.fertileTo >= today);
  const first = cycles[0], end = cycles[cycles.length - 1];
  // Month shown: kept inside the predicted cycles.
  const lo = first?.start.slice(0, 7) ?? '', hi = end?.nextTo.slice(0, 7) ?? '';
  const shown = !first ? '' : month && month >= lo && month <= hi ? month : today.slice(0, 7);

  const d = (iso: string) => longDate(iso, lang, false);
  const span = (a: string, b: string) => (a === b ? d(a) : `${d(a)} – ${d(b)}`);
  const legend = (cls: string, label: string) => <span className="flex items-center gap-1.5"><span className={`inline-block h-4 w-4 border-2 border-border ${cls}`} />{label}</span>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Caution testId="no-birth-control">{t.noBirth}</Caution>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">{t.kind}</span>
          <Choice label={t.kind} value={kind} onChange={setKind} options={[{ id: 'regular', label: t.regular }, { id: 'varies', label: t.varies }]} />
        </div>
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t.last}><input type="date" value={last} max={today || undefined} onChange={e => setLast(e.target.value)} className={fieldClass} /></Field>
          {kind === 'regular' ? <Field label={t.cycle}><input value={cycle} onChange={e => setCycle(e.target.value)} inputMode="numeric" className={fieldClass} /></Field> : (
            <>
              <Field label={t.shortest}><input value={short} onChange={e => setShort(e.target.value)} inputMode="numeric" className={fieldClass} /></Field>
              <Field label={t.longest}><input value={long} onChange={e => setLong(e.target.value)} inputMode="numeric" className={fieldClass} /></Field>
            </>
          )}
          <Field label={t.period}><input value={period} onChange={e => setPeriod(e.target.value)} inputMode="numeric" className={fieldClass} /></Field>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">{t.more}</summary>
          <div className="mt-2 max-w-xs"><Field label={t.luteal} hint={t.lutealHint}>
            <select value={luteal} onChange={e => setLuteal(e.target.value)} className={fieldClass}>{[10, 11, 12, 13, 14, 15, 16].map(n => <option key={n}>{n}</option>)}</select>
          </Field></div>
        </details>
        {error && <Alert variant="error">{t.errors[error]}</Alert>}
      </section>

      {first && upcoming && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat testId="fertile" strong label={upcoming.fertileFrom <= today ? t.windowNow : t.window} value={span(upcoming.fertileFrom, upcoming.fertileTo)} sub={t.best} />
            <Stat testId="ovulation" label={t.ovulation} value={span(upcoming.ovulation, upcoming.ovulationTo)} sub={upcoming.ovulation >= today ? t.inDays(daysBetween(today, upcoming.ovulation)) : undefined} />
            <Stat testId="next-period" label={t.next} value={span(first.next, first.nextTo)} sub={t.inDays(Math.max(0, daysBetween(today, first.next)))} />
          </div>
          <p data-testid="today" className="text-sm font-semibold">{t.today(cycleDay(first, today))} {first.start !== last && <span className="font-normal text-muted-foreground">{t.rolled}</span>}</p>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button type="button" aria-label={t.prev} disabled={shown <= lo} onClick={() => setMonth(shiftMonth(shown, -1))} className="border-2 border-border bg-muted p-2 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <h2 data-testid="month" className="font-black">{new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${shown}-01T00:00:00Z`))}</h2>
              <button type="button" aria-label={t.nextM} disabled={shown >= hi} onClick={() => setMonth(shiftMonth(shown, 1))} className="border-2 border-border bg-muted p-2 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div role="group" aria-label={t.calendar} className="grid grid-cols-7 gap-1 text-center text-sm">
              {t.days.map(x => <span key={x} className="text-xs font-bold text-muted-foreground">{x}</span>)}
              {monthGrid(shown).map((iso, i) => {
                if (!iso) return <span key={i} />;
                const m = dayMarks(iso, cycles);
                const words = [m.period && t.legend.period, m.ovulation ? t.legend.ovulation : m.fertile && t.legend.fertile, iso === today && t.legend.today].filter(Boolean).join(', ');
                return (
                  <span key={iso} data-day={iso} title={words || undefined}
                    className={`relative flex h-11 flex-col items-center justify-center border-2 tabular-nums ${m.ovulation ? 'border-border bg-lime-500 font-black text-black' : m.fertile ? 'border-border bg-lime-200 text-black' : m.period ? 'border-border bg-rose-300 text-black' : 'border-transparent'} ${iso === today ? 'outline outline-2 outline-offset-1 outline-accent' : ''}`}>
                    {Number(iso.slice(8))}
                    {words && <span className="sr-only">, {words}</span>}
                    {m.ovulation ? <Egg aria-hidden="true" className="h-3 w-3" /> : m.period && <Droplet aria-hidden="true" className="h-3 w-3" />}
                  </span>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">{legend('bg-rose-300', t.legend.period)}{legend('bg-lime-200', t.legend.fertile)}{legend('bg-lime-500', t.legend.ovulation)}</div>
          </section>

          <section className="space-y-2">
            <SectionTitle>{t.table}</SectionTitle>
            <ol data-testid="cycles" className="grid gap-2 sm:grid-cols-2">
              {cycles.map(c => (
                <li key={c.start} className="border-2 border-border p-3 text-sm">
                  <dl className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-y-0.5">
                    <dt className="font-semibold">{t.col.p}</dt><dd>{span(c.start, c.periodEnd)}</dd>
                    <dt className="font-semibold">{t.col.f}</dt><dd className="font-bold">{span(c.fertileFrom, c.fertileTo)}</dd>
                    <dt className="font-semibold">{t.col.o}</dt><dd>{span(c.ovulation, c.ovulationTo)}</dd>
                    <dt className="font-semibold">{t.col.n}</dt><dd>{span(c.next, c.nextTo)}</dd>
                  </dl>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}

      <p className="text-sm">{t.caution}</p>
      <p className="text-sm"><a href={localizePath('/tools/due-date-calculator', lang)} className="font-bold underline">{t.due}</a></p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'Wilcox et al., NEJM 1995 (six fertile days)', url: 'https://www.nejm.org/doi/full/10.1056/NEJM199512073332301' },
        { name: 'NHS, Periods and fertility in the menstrual cycle', url: 'https://www.nhs.uk/conditions/periods/fertility-in-the-menstrual-cycle/' },
        { name: 'NHS, Natural family planning', url: 'https://www.nhs.uk/contraception/methods-of-contraception/natural-family-planning/' },
      ]} />
    </div>
  );
}
