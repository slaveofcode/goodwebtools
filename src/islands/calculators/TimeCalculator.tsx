import { useEffect, useRef, useState } from 'react';
import { Copy, Minus, Plus, RotateCcw, X } from 'lucide-react';
import {
  between, decimalHours, hm, hms, parts, payFor, readDuration, sheetCsv, sheetTotals, sumRows, type DayRow, type PayRule,
} from '@/tools/calculators/worktime.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { rupiah } from '@/tools/calculators/money.lib';
import { DecimalInput } from './DecimalInput';
import { RupiahNumber } from './RupiahNumber';
import { Choice, Field, SectionTitle, Stat, fieldClass, num } from './HealthUi';

type Tab = 'sum' | 'between' | 'sheet' | 'decimal';
interface Row { key: number; sign: 1 | -1; h: string; m: string; s: string }

const EN = {
  intro: 'Add and subtract hours, minutes and seconds, find the time between two clock times, or fill in a week of work hours with breaks and pay. Runs on your device.',
  tab: 'What do you want to do?', tabs: { sum: 'Add & subtract', between: 'Time between', sheet: 'Work hours', decimal: 'Decimal hours' } as Record<Tab, string>,
  h: 'Hours', m: 'Minutes', s: 'Seconds', row: (n: number) => `row ${n}`, plus: (n: number) => `Row ${n} is added. Switch to subtract`, minus: (n: number) => `Row ${n} is subtracted. Switch to add`, remove: (n: number) => `Remove row ${n}`, add: 'Add a time', reset: 'Reset',
  badRow: 'Use whole numbers from 0 to 99999. Minutes and seconds above 59 are fine and carry over.',
  total: 'Total', days: (d: number, h: number, m: number, s: number) => `${d} d ${h} h ${m} min ${s} s`, inHours: 'In hours', inMinutes: 'In minutes', inSeconds: 'In seconds',
  start: 'Start', end: 'End', rest: 'Break (minutes)', overnight: 'The end is on the next day.', pick: 'Choose both times.', restLong: 'The break is longer than the time worked.', decimalOf: (x: string) => `${x} hours in decimal`,
  week: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], brk: 'Break, min', worked: 'Hours', copyDown: 'Copy Monday to weekdays', clear: 'Clear the week',
  weekTotal: 'This week', daysWorked: (n: number) => `${n} ${n === 1 ? 'day' : 'days'} worked`, payTitle: 'Pay', rate: 'Pay per hour', overtime: 'Overtime', per: { none: 'No overtime', week: 'Above weekly hours', day: 'Above daily hours' } as Record<PayRule['per'], string>, limit: 'Normal hours', factor: 'Overtime rate (times)',
  pay: 'Pay for the week', paySub: (r: string, o: string) => `${r} normal, ${o} overtime`, gross: 'Before tax. Check your contract or local law for the overtime rate that applies to you.',
  saved: 'Your timesheet is kept in this browser only.', csv: 'Download CSV', csvHead: ['Day', 'Start', 'End', 'Break (min)', 'Hours', 'Decimal hours'],
  decIn: 'Hours to convert', decHint: 'Type 7:45 or 7.75', decBad: 'Type hours like 7:45, or a decimal like 7.75.', asClock: 'Hours and minutes', asDecimal: 'Decimal hours', asMinutes: 'Minutes',
  dates: 'Counting days instead? Use the date duration calculator',
};
const ID: typeof EN = {
  intro: 'Tambah dan kurangi jam, menit, dan detik, cari selisih dua jam, atau isi jam kerja seminggu lengkap dengan istirahat dan upah. Berjalan di perangkat Anda.',
  tab: 'Mau menghitung apa?', tabs: { sum: 'Tambah & kurang', between: 'Selisih jam', sheet: 'Jam kerja', decimal: 'Jam desimal' },
  h: 'Jam', m: 'Menit', s: 'Detik', row: n => `baris ${n}`, plus: n => `Baris ${n} ditambahkan. Ubah menjadi dikurangi`, minus: n => `Baris ${n} dikurangi. Ubah menjadi ditambahkan`, remove: n => `Hapus baris ${n}`, add: 'Tambah waktu', reset: 'Atur ulang',
  badRow: 'Pakai bilangan bulat dari 0 sampai 99999. Menit dan detik di atas 59 boleh dan otomatis dibawa ke atas.',
  total: 'Total', days: (d, h, m, s) => `${d} hari ${h} jam ${m} menit ${s} detik`, inHours: 'Dalam jam', inMinutes: 'Dalam menit', inSeconds: 'Dalam detik',
  start: 'Mulai', end: 'Selesai', rest: 'Istirahat (menit)', overnight: 'Jam selesai jatuh di hari berikutnya.', pick: 'Pilih kedua jamnya.', restLong: 'Istirahat lebih lama daripada waktu kerjanya.', decimalOf: x => `${x} jam dalam desimal`,
  week: ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'], brk: 'Rehat, mnt', worked: 'Jam', copyDown: 'Salin Senin ke hari kerja', clear: 'Kosongkan minggu ini',
  weekTotal: 'Minggu ini', daysWorked: n => `${n} hari kerja`, payTitle: 'Upah', rate: 'Upah per jam', overtime: 'Lembur', per: { none: 'Tanpa lembur', week: 'Di atas jam mingguan', day: 'Di atas jam harian' }, limit: 'Jam normal', factor: 'Tarif lembur (kali)',
  pay: 'Upah minggu ini', paySub: (r, o) => `${r} normal, ${o} lembur`, gross: 'Sebelum pajak. Di sini lembur memakai satu tarif yang Anda isi. Aturan lembur Indonesia (UU 27/2026) memakai 1,5 kali untuk jam pertama dan 2 kali untuk jam berikutnya.',
  saved: 'Jam kerja Anda hanya disimpan di browser ini.', csv: 'Unduh CSV', csvHead: ['Hari', 'Mulai', 'Selesai', 'Istirahat (menit)', 'Jam', 'Jam desimal'],
  decIn: 'Jam yang mau diubah', decHint: 'Ketik 7:45 atau 7,75', decBad: 'Ketik jam seperti 7:45, atau desimal seperti 7,75.', asClock: 'Jam dan menit', asDecimal: 'Jam desimal', asMinutes: 'Menit',
  dates: 'Mau menghitung hari? Pakai kalkulator selisih tanggal',
};

const STORE = 'gwt:time-calculator';
let seq = 1;
const newRow = (h = '', m = '', s = '', sign: 1 | -1 = 1): Row => ({ key: seq++, sign, h, m, s });
const example = () => [newRow('2', '45', '30'), newRow('1', '30', '0')];
const emptyWeek = (): DayRow[] => Array.from({ length: 7 }, () => ({ start: '', end: '', rest: 0 }));
const usualWeek = (): DayRow[] => emptyWeek().map((d, i) => (i < 5 ? { start: '08:00', end: '17:00', rest: 60 } : d));
const whole = (s: string) => (s.trim() === '' ? 0 : /^\s*\d{1,5}\s*$/.test(s) ? Number(s) : NaN);

export default function TimeCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const [tab, setTab] = useState<Tab>('sum');
  const [rows, setRows] = useState<Row[]>(example);
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('17:30');
  const [rest, setRest] = useState(0);
  const [week, setWeek] = useState<DayRow[]>(usualWeek);
  const [rule, setRule] = useState<PayRule>({ rate: 0, per: 'none', limit: 40, factor: 1.5 });
  const [dec, setDec] = useState(lang === 'id' ? '7,75' : '7.75');
  const ready = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null') as { week: DayRow[]; rule: PayRule } | null;
      if (s && Array.isArray(s.week) && s.week.length === 7 && s.week.every(d => typeof d.start === 'string' && typeof d.end === 'string' && Number.isFinite(d.rest))) {
        setWeek(s.week);
        if (s.rule && ['none', 'day', 'week'].includes(s.rule.per) && [s.rule.rate, s.rule.limit, s.rule.factor].every(Number.isFinite)) setRule(s.rule);
      }
    } catch { /* private mode or an old draft */ }
  }, []);
  useEffect(() => {
    if (!ready.current) { ready.current = true; return; }
    try { localStorage.setItem(STORE, JSON.stringify({ week, rule })); } catch { /* private mode */ }
  }, [week, rule]);

  const setRow = (k: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === k ? { ...r, ...patch } : r)));
  const setDay = (i: number, patch: Partial<DayRow>) => setWeek(w => w.map((d, n) => (n === i ? { ...d, ...patch } : d)));

  const values = rows.map(r => ({ sign: r.sign, h: whole(r.h), m: whole(r.m), s: whole(r.s) }));
  const badRow = values.some(v => [v.h, v.m, v.s].some(Number.isNaN));
  const sum = badRow ? 0 : sumRows(values);
  const p = parts(sum);
  const minus = p.negative ? '−' : '';
  const gap = between(from, to, rest);
  const sheet = sheetTotals(week);
  const pay = payFor(sheet.rows.map(r => r?.minutes ?? 0), rule);
  const money = (n: number) => (lang === 'id' ? rupiah(n) : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const converted = readDuration(dec);
  const n2 = (x: number) => num(x, lang, 2);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Choice label={t.tab} value={tab} onChange={setTab} options={(Object.keys(t.tabs) as Tab[]).map(id => ({ id, label: t.tabs[id] }))} />

      {tab === 'sum' && (
        <section className="space-y-3">
          <div data-testid="rows" className="space-y-2">
            <div className="grid grid-cols-[2.5rem_1fr_1fr_1fr_1.75rem] gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground sm:max-w-xl"><span /><span>{t.h}</span><span>{t.m}</span><span>{t.s}</span><span /></div>
            {rows.map((r, i) => (
              <div key={r.key} className="grid grid-cols-[2.5rem_1fr_1fr_1fr_1.75rem] gap-1.5 sm:max-w-xl">
                <button type="button" onClick={() => setRow(r.key, { sign: r.sign === 1 ? -1 : 1 })} aria-label={r.sign === 1 ? t.plus(i + 1) : t.minus(i + 1)} className={`flex items-center justify-center border-2 border-border ${r.sign === 1 ? 'bg-lime-200 text-black' : 'bg-rose-300 text-black'}`}>{r.sign === 1 ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}</button>
                {(['h', 'm', 's'] as const).map(k => <input key={k} aria-label={`${t[k]}, ${t.row(i + 1)}`} value={r[k]} onChange={e => setRow(r.key, { [k]: e.target.value })} inputMode="numeric" placeholder="0" className={fieldClass} />)}
                <button type="button" onClick={() => setRows(rs => rs.filter(q => q.key !== r.key))} aria-label={t.remove(i + 1)} className="flex items-center justify-center text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setRows(rs => [...rs, newRow()])}><Plus className="h-4 w-4" />{t.add}</Button>
            <Button variant="ghost" onClick={() => setRows(example())}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
          </div>
          {badRow ? <Alert variant="error">{t.badRow}</Alert> : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Stat testId="sum" strong label={t.total} value={hms(sum).replace('-', '−')} sub={minus + t.days(p.days, p.hours, p.minutes, p.seconds)} />
                <dl data-testid="sum-units" className="space-y-1 border-2 border-border bg-muted p-4 text-sm">
                  {([[t.inHours, sum / 3600], [t.inMinutes, sum / 60], [t.inSeconds, sum]] as [string, number][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd className="font-bold tabular-nums">{n2(v)}</dd></div>)}
                </dl>
              </div>
              <CopyButton value={hms(sum)} />
            </>
          )}
        </section>
      )}

      {tab === 'between' && (
        <section className="space-y-3">
          <div className="grid items-end gap-3 sm:grid-cols-3">
            <Field label={t.start}><input type="time" value={from} onChange={e => setFrom(e.target.value)} className={fieldClass} /></Field>
            <Field label={t.end}><input type="time" value={to} onChange={e => setTo(e.target.value)} className={fieldClass} /></Field>
            <DecimalInput label={t.rest} value={rest} onChange={n => setRest(Math.round(n))} lang={lang} />
          </div>
          {!gap ? <p className="text-sm font-semibold">{t.pick}</p> : gap.breakTooLong ? <Alert variant="error">{t.restLong}</Alert> : (
            <Stat testId="between" strong label={t.tabs.between} value={hm(gap.minutes)} sub={<>{t.decimalOf(n2(decimalHours(gap.minutes)))} · {num(gap.minutes, lang, 0)} {t.m.toLowerCase()}{gap.overnight && <span className="mt-1 block font-semibold">{t.overnight}</span>}</>} />
          )}
        </section>
      )}

      {tab === 'sheet' && (
        <section className="space-y-4">
          <div>
          <div aria-hidden="true" className="grid grid-cols-[1fr_1fr_4rem] gap-x-1.5 px-3 pb-1 text-xs font-bold text-muted-foreground sm:grid-cols-[7rem_1fr_1fr_5rem_9rem] sm:gap-x-3">
            <span className="hidden sm:block" /><span>{t.start}</span><span>{t.end}</span><span>{t.brk}</span><span className="hidden text-right sm:block">{t.worked}</span>
          </div>
          <ol data-testid="sheet" className="divide-y-2 divide-border border-2 border-border">
            {week.map((d, i) => {
              const r = sheet.rows[i];
              return (
                <li key={i} className="grid grid-cols-[1fr_1fr_4rem] items-center gap-x-1.5 gap-y-1 p-2.5 text-sm sm:grid-cols-[7rem_1fr_1fr_5rem_9rem] sm:gap-x-3">
                  <span className="col-span-2 font-bold sm:col-span-1">{t.week[i]}</span>
                  <span className="text-right font-bold tabular-nums sm:order-last">{r ? `${hm(r.minutes)} (${n2(decimalHours(r.minutes))})` : '–'}</span>
                  <input type="time" aria-label={`${t.week[i]}, ${t.start}`} value={d.start} onChange={e => setDay(i, { start: e.target.value })} className={`${fieldClass} px-1`} />
                  <input type="time" aria-label={`${t.week[i]}, ${t.end}`} value={d.end} onChange={e => setDay(i, { end: e.target.value })} className={`${fieldClass} px-1`} />
                  <input aria-label={`${t.week[i]}, ${t.rest}`} value={d.rest || ''} placeholder="0" onChange={e => setDay(i, { rest: Math.min(1440, Number(e.target.value.replace(/\D/g, ''))) })} inputMode="numeric" className={fieldClass} />
                  {r && (r.overnight || r.breakTooLong) && <span className="col-span-3 text-xs text-muted-foreground sm:col-span-5">{r.breakTooLong ? t.restLong : t.overnight}</span>}
                </li>
              );
            })}
          </ol>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setWeek(w => w.map((d, i) => (i > 0 && i < 5 ? { ...w[0] } : d)))}><Copy className="h-4 w-4" />{t.copyDown}</Button>
            <DownloadTextButton label={t.csv} filename="timesheet.csv" mime="text/csv;charset=utf-8" text={'\uFEFF' + sheetCsv(week, t.week, t.csvHead, t.total)} />
            <Button variant="ghost" onClick={() => setWeek(emptyWeek())}><RotateCcw className="h-4 w-4" />{t.clear}</Button>
          </div>
          <SectionTitle>{t.payTitle}</SectionTitle>
          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {lang === 'id' ? <RupiahNumber label={t.rate} value={rule.rate} onChange={rate => setRule(r => ({ ...r, rate }))} /> : <DecimalInput label={t.rate} value={rule.rate} onChange={rate => setRule(r => ({ ...r, rate }))} lang={lang} />}
            <Field label={t.overtime}>
              <select value={rule.per} onChange={e => { const per = e.target.value as PayRule['per']; setRule(r => ({ ...r, per, limit: per === 'day' ? 8 : 40 })); }} className={fieldClass}>{(['none', 'week', 'day'] as const).map(k => <option key={k} value={k}>{t.per[k]}</option>)}</select>
            </Field>
            {rule.per !== 'none' && <DecimalInput label={t.limit} value={rule.limit} onChange={limit => setRule(r => ({ ...r, limit }))} lang={lang} />}
            {rule.per !== 'none' && <DecimalInput label={t.factor} value={rule.factor} onChange={factor => setRule(r => ({ ...r, factor }))} lang={lang} />}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat testId="week-total" strong label={t.weekTotal} value={hm(sheet.minutes)} sub={`${t.decimalOf(n2(decimalHours(sheet.minutes)))} · ${t.daysWorked(sheet.days)}`} />
            {rule.rate > 0 && <Stat testId="pay" label={t.pay} value={money(pay.pay)} sub={t.paySub(hm(pay.regular), hm(pay.overtime))} />}
          </div>
          <p className="text-xs text-muted-foreground">{rule.rate > 0 && <>{t.gross} {lang === 'id' && <><a className="underline" href="/id/tools/lembur-calculator/">Kalkulator Upah Lembur</a>. </>}</>}{t.saved}</p>
        </section>
      )}

      {tab === 'decimal' && (
        <section className="space-y-3">
          <div className="max-w-xs"><Field label={t.decIn} hint={t.decHint}><input value={dec} onChange={e => setDec(e.target.value)} autoComplete="off" className={fieldClass} /></Field></div>
          {converted === null ? <Alert variant="error">{t.decBad}</Alert> : (
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat testId="as-clock" strong label={t.asClock} value={hm(converted)} />
              <Stat testId="as-decimal" label={t.asDecimal} value={n2(decimalHours(converted))} />
              <Stat testId="as-minutes" label={t.asMinutes} value={num(converted, lang, 0)} />
            </div>
          )}
        </section>
      )}

      <p className="text-sm"><a href={localizePath('/tools/date-duration', lang)} className="font-bold underline">{t.dates}</a></p>
    </div>
  );
}
