import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { rupiah } from '@/tools/calculators/money.lib';
import { formatDecimal } from '@/tools/calculators/decimal.lib';
import { formatTanggal, loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { DAY_TYPES, busyWeeks, calcOvertime, hourlyWage, monthlyBase, type DayType, type OvertimeEntry, type PayBasis } from '@/tools/calculators/lembur.lib';
import { pos } from '@/tools/calculators/calc-num';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { DateInput, Notice, Result, Row, Section, SelectInput, Sources } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Work out Indonesian overtime pay for one shift or a whole month. Add each day, choose whether it was a working day, a rest day or a public holiday, and see the hourly wage, the multipliers and the total. Runs in your browser.',
  pay: 'Your pay', kind: 'Paid', monthly: 'per month', daily: 'per day', fixed: 'Base pay + fixed allowances', perDay: 'Pay per day', variable: 'Non-fixed allowances (optional)',
  variableHint: 'If base pay + fixed allowances are less than 75% of all pay, 75% of all pay is used (PP 35/2021 Article 32).', week: 'Working days a week', d5: '5 days', d6: '6 days',
  entries: 'Overtime', date: 'Date (optional)', day: 'Kind of day', hours: 'Hours', add: 'Add a day', remove: 'Remove', clear: 'Clear all',
  types: { workday: 'Working day', rest5: 'Rest day or holiday (5-day week)', rest6: 'Rest day or holiday (6-day week)', short6: 'Holiday on the shortest day (6-day week)' } as Record<DayType, string>,
  total: 'Overtime pay', totalHours: '{h} hours in {n} entries', hourly: 'Wage per hour (1/173)', base: 'Monthly wage used', row: '{h} h × {r}', over: 'This is longer than the law allows for this kind of day.',
  weekOver: 'More than 18 hours of overtime in the week of {d} ({h} hours). The legal limit is 18 hours a week.',
  rules: 'Rules: a working day pays 1.5× for the first hour and 2× for each next hour. A rest day or holiday pays 2× for the first 8 hours (7 in a 6-day week, 5 on the shortest day), 3× for the next hour and 4× after that. Overtime is at most 4 hours a day and 18 hours a week on working days, and needs your consent.',
  note: 'An estimate before tax, not legal advice. Some sectors and higher positions have other rules, and your company may pay more.', sources: 'UU 27/2026 Articles 115, 116 and 125, read in December 2026:',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Hitung upah lembur untuk satu hari atau sebulan penuh. Tambahkan setiap hari lembur, pilih hari kerja, hari istirahat, atau libur resmi, lalu lihat upah sejam, pengalinya, dan totalnya. Berjalan di browser Anda.',
    pay: 'Upah Anda', kind: 'Dibayar', monthly: 'per bulan', daily: 'per hari', fixed: 'Gaji pokok + tunjangan tetap', perDay: 'Upah per hari', variable: 'Tunjangan tidak tetap (opsional)',
    variableHint: 'Jika gaji pokok + tunjangan tetap kurang dari 75% seluruh upah, dasarnya 75% dari seluruh upah (PP 35/2021 Pasal 32).', week: 'Hari kerja per minggu', d5: '5 hari', d6: '6 hari',
    entries: 'Lembur', date: 'Tanggal (opsional)', day: 'Jenis hari', hours: 'Jam', add: 'Tambah hari', remove: 'Hapus', clear: 'Hapus semua',
    types: { workday: 'Hari kerja', rest5: 'Hari istirahat atau libur (5 hari kerja)', rest6: 'Hari istirahat atau libur (6 hari kerja)', short6: 'Libur di hari kerja terpendek (6 hari kerja)' },
    total: 'Upah lembur', totalHours: '{h} jam dalam {n} catatan', hourly: 'Upah sejam (1/173)', base: 'Upah sebulan yang dipakai', row: '{h} jam × {r}', over: 'Lebih lama dari batas undang-undang untuk jenis hari ini.',
    weekOver: 'Lembur lebih dari 18 jam pada minggu {d} ({h} jam). Batas undang-undang 18 jam seminggu.',
    rules: 'Aturan: hari kerja dibayar 1,5 kali untuk jam pertama dan 2 kali untuk setiap jam berikutnya. Hari istirahat atau libur dibayar 2 kali untuk 8 jam pertama (7 jam jika 6 hari kerja, 5 jam di hari kerja terpendek), 3 kali untuk jam berikutnya, lalu 4 kali. Lembur hari kerja paling lama 4 jam sehari dan 18 jam seminggu, dan perlu persetujuan Anda.',
    note: 'Perkiraan sebelum pajak, bukan nasihat hukum. Sektor dan jabatan tertentu punya aturan lain, dan perusahaan boleh membayar lebih.', sources: 'UU 27/2026 Pasal 115, 116, dan 125, dibaca pada Desember 2026:',
  },
};

interface Saved { pay: PayBasis; entries: OvertimeEntry[] }
const STORE = 'gwt:lembur:v1';
const START: Saved = { pay: { kind: 'monthly', fixed: 5_190_000, variable: 0, days: 5 }, entries: [{ id: 1, date: '', day: 'workday', hours: 2 }] };

function clean(v: Saved | null): Saved {
  if (!v || typeof v !== 'object' || !v.pay || !Array.isArray(v.entries)) return START;
  return {
    pay: { kind: v.pay.kind === 'daily' ? 'daily' : 'monthly', fixed: pos(v.pay.fixed), variable: pos(v.pay.variable), days: v.pay.days === 6 ? 6 : 5 },
    entries: v.entries.slice(0, 100).map((e, i) => ({ id: i + 1, date: String(e?.date ?? ''), day: DAY_TYPES.includes(e?.day) ? e.day : 'workday', hours: pos(e?.hours) })),
  };
}

export default function LemburCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [s, setS] = useState<Saved>(START);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setS(clean(loadJson<Saved>(STORE))); setLoaded(true); }, []);
  useEffect(() => { if (loaded) saveJson(STORE, s); }, [s, loaded]);

  const setPay = (p: Partial<PayBasis>) => setS(v => ({ ...v, pay: { ...v.pay, ...p } }));
  const setEntry = (id: number, p: Partial<OvertimeEntry>) => setS(v => ({ ...v, entries: v.entries.map(e => (e.id === id ? { ...e, ...p } : e)) }));
  const add = () => setS(v => ({ ...v, entries: [...v.entries, { id: Math.max(0, ...v.entries.map(e => e.id)) + 1, date: '', day: v.entries.at(-1)?.day ?? 'workday', hours: 0 }] }));

  const base = monthlyBase(s.pay);
  const r = useMemo(() => calcOvertime(base, s.entries), [base, s.entries]);
  const weeks = busyWeeks(s.entries);
  const num = (n: number) => formatDecimal(Math.round(n * 100) / 100, lang);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Section title={t.pay}>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput label={t.kind} value={s.pay.kind} onChange={kind => setPay({ kind })} options={[{ value: 'monthly', label: t.monthly }, { value: 'daily', label: t.daily }]} />
          <SelectInput label={t.week} value={String(s.pay.days) as '5' | '6'} onChange={v => setPay({ days: v === '6' ? 6 : 5 })} options={[{ value: '5', label: t.d5 }, { value: '6', label: t.d6 }]} />
          <RupiahNumber label={s.pay.kind === 'daily' ? t.perDay : t.fixed} value={s.pay.fixed} onChange={fixed => setPay({ fixed })} />
          {s.pay.kind === 'monthly' && <RupiahNumber label={t.variable} value={s.pay.variable} onChange={variable => setPay({ variable })} hint={t.variableHint} />}
        </div>
      </Section>

      <Section title={t.entries}>
        <ul className="space-y-3">
          {s.entries.map((e, i) => {
            const row = r.rows[i];
            return (
              <li key={e.id} data-testid="entry" className="space-y-2 border-2 border-border p-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_2fr_6rem]">
                  <DateInput label={t.date} value={e.date} onChange={date => setEntry(e.id, { date })} />
                  <div className="order-last col-span-2 sm:order-none sm:col-span-1">
                    <SelectInput label={t.day} value={e.day} onChange={day => setEntry(e.id, { day })} options={DAY_TYPES.map(d => ({ value: d, label: t.types[d] }))} />
                  </div>
                  <DecimalInput label={t.hours} value={e.hours} onChange={v => setEntry(e.id, { hours: Math.min(24, v) })} lang={lang} />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <p className="min-w-0 text-xs text-muted-foreground">{row?.parts.map(p => t.row.replace('{h}', num(p.hours)).replace('{r}', num(p.rate))).join(' + ')}</p>
                  <p className="flex shrink-0 items-center gap-2 font-bold tabular-nums"><span data-testid="entry-pay">{rupiah(row?.pay ?? 0)}</span>
                    <button type="button" aria-label={`${t.remove} ${i + 1}`} onClick={() => setS(v => ({ ...v, entries: v.entries.filter(q => q.id !== e.id) }))} className="border-2 border-border bg-muted p-1.5"><Trash2 className="h-4 w-4" /></button></p>
                </div>
                {row?.over && <p className="text-xs font-semibold">{t.over}</p>}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={add} disabled={s.entries.length >= 100}><Plus className="h-4 w-4" />{t.add}</Button>
          {s.entries.length > 1 && <Button variant="ghost" onClick={() => setS(v => ({ ...v, entries: [] }))}>{t.clear}</Button>}
        </div>
      </Section>

      {weeks.map(w => <Notice key={w.start} testId="week-over">{t.weekOver.replace('{d}', formatTanggal(w.start, lang)).replace('{h}', num(w.hours))}</Notice>)}
      <Result label={t.total} value={rupiah(r.total)} testId="total" sub={t.totalHours.replace('{h}', num(r.hours)).replace('{n}', String(s.entries.length))} />
      <dl className="space-y-2 border-2 border-border p-3">
        <Row k={t.base} v={rupiah(base)} />
        <Row k={t.hourly} v={rupiah(hourlyWage(base))} />
      </dl>
      <p className="text-sm">{t.rules}</p>
      <p className="text-xs text-muted-foreground">{t.note}</p>
      <Sources label={t.sources} items={[['UU 27/2026', 'https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf'], ['PP 35/2021', 'https://peraturan.go.id/files3/pp-no-35-tahun-2021_asli.pdf']]} />
    </div>
  );
}
