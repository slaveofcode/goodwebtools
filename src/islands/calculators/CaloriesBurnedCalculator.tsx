import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ACTIVITIES, GROUPS, burned, checkEntry, minutesFor, searchActivities } from '@/tools/calculators/met.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { DecimalInput } from './DecimalInput';
import { Caution, Choice, Field, SectionTitle, Sources, Stat, WeightInput, fieldClass, num, type Units } from './HealthUi';

interface Entry { key: number; code: string; minutes: number; met: number }

const EN = {
  intro: 'Pick what you did and for how long to estimate the calories burned at your weight. Add as many activities as you like. Worked out on your device.',
  units: 'Units', kg: 'Kilograms', lb: 'Pounds', weight: 'Your weight', activity: 'Activity', minutes: 'Minutes', min: 'min', own: 'Something else (own MET value)', met: 'MET value', add: 'Add an activity', remove: (n: number) => `Remove activity ${n}`,
  bad: { weight: 'Enter a weight from 15 to 400 kg (33 to 880 lb).', minutes: 'Each activity can be 1,440 minutes (24 hours) at most.' }, badMet: 'A MET value must be from 0.9 to 25.',
  total: 'Calories burned', extra: (k: string) => `${k} kcal more than sitting still for the same time`, time: 'Total time', timeValue: (h: number, m: number) => (h ? `${h} h ${m} min` : `${m} min`), week: 'Each week', times: 'Times a week',
  table: 'All activities at your weight', search: 'Search an activity', goal: 'Calories to burn', in30: '30 min', in60: '60 min', to: (k: string) => `${k} kcal`, none: 'No activity matches. Try another word, or enter your own MET value above.', kcal: 'kcal',
  how: 'Calories = MET × weight in kg × hours. One MET is what your body uses while sitting. Sports watches and gym machines may use other formulas, so their numbers can differ.',
  caution: 'These are averages for adults. Your own number can easily be 20% higher or lower, depending on fitness, age, sex and effort. Do not use it alone to decide how much to eat, and ask a doctor before starting hard exercise if you have a health condition. This is not medical advice.',
  tdee: 'Work out your daily calories (TDEE)', pace: 'Plan a run with the pace calculator', source: '2024 Adult Compendium of Physical Activities',
};
const ID: typeof EN = {
  intro: 'Pilih kegiatan dan lamanya untuk memperkirakan kalori yang terbakar sesuai berat badan Anda. Tambahkan kegiatan sebanyak yang Anda mau. Dihitung di perangkat Anda.',
  units: 'Satuan', kg: 'Kilogram', lb: 'Pon (lb)', weight: 'Berat badan Anda', activity: 'Kegiatan', minutes: 'Menit', min: 'menit', own: 'Kegiatan lain (isi nilai MET sendiri)', met: 'Nilai MET', add: 'Tambah kegiatan', remove: n => `Hapus kegiatan ${n}`,
  bad: { weight: 'Isi berat badan dari 15 sampai 400 kg.', minutes: 'Setiap kegiatan paling lama 1.440 menit (24 jam).' }, badMet: 'Nilai MET harus dari 0,9 sampai 25.',
  total: 'Kalori terbakar', extra: k => `${k} kkal lebih banyak daripada duduk diam selama waktu yang sama`, time: 'Total waktu', timeValue: (h, m) => (h ? `${h} jam ${m} menit` : `${m} menit`), week: 'Per minggu', times: 'Berapa kali seminggu',
  table: 'Semua kegiatan untuk berat badan Anda', search: 'Cari kegiatan', goal: 'Kalori yang ingin dibakar', in30: '30 menit', in60: '60 menit', to: k => `${k} kkal`, none: 'Tidak ada kegiatan yang cocok. Coba kata lain, atau isi nilai MET sendiri di atas.', kcal: 'kkal',
  how: 'Kalori = MET × berat badan (kg) × jam. Satu MET adalah energi yang dipakai tubuh saat duduk. Jam olahraga dan mesin gym bisa memakai rumus lain, jadi angkanya bisa berbeda.',
  caution: 'Ini rata-rata untuk orang dewasa. Angka Anda bisa 20% lebih tinggi atau lebih rendah, tergantung kebugaran, usia, jenis kelamin, dan usaha. Jangan jadikan satu-satunya dasar untuk mengatur makan, dan tanyakan dokter sebelum mulai olahraga berat jika Anda punya penyakit. Ini bukan nasihat medis.',
  tdee: 'Hitung kebutuhan kalori harian (TDEE)', pace: 'Rencanakan lari dengan kalkulator pace', source: '2024 Adult Compendium of Physical Activities',
};

let seq = 1;
const OWN = 'own';
const entry = (code: string, minutes: number): Entry => ({ key: seq++, code, minutes, met: 5 });

export default function CaloriesBurnedCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en';
  const t = L === 'id' ? ID : EN;
  const [units, setUnits] = useState<Units>('metric');
  const [kg, setKg] = useState(65);
  const [entries, setEntries] = useState<Entry[]>(() => [entry('17200', 30)]);
  const [times, setTimes] = useState('3');
  const [query, setQuery] = useState('');
  const [goal, setGoal] = useState(300);

  const set = (k: number, patch: Partial<Entry>) => setEntries(es => es.map(e => (e.key === k ? { ...e, ...patch } : e)));
  const metOf = (e: Entry) => (e.code === OWN ? e.met : ACTIVITIES.find(a => a.code === e.code)!.met);
  const badWeight = checkEntry(kg, []) !== null;
  const error = checkEntry(kg, entries.map(e => e.minutes));
  const badMet = entries.some(e => e.code === OWN && !(e.met >= 0.9 && e.met <= 25));
  const results = entries.map(e => burned(metOf(e), kg, e.minutes));
  const total = results.reduce((a, r) => a + r.total, 0), extra = results.reduce((a, r) => a + r.extra, 0);
  const minutes = Math.round(entries.reduce((a, e) => a + e.minutes, 0));
  const span = (m: number) => t.timeValue(Math.floor(m / 60), m % 60);
  const k0 = (n: number) => num(n, lang, 0);
  const found = searchActivities(query);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40"><WeightInput label={t.weight} kg={kg} onChange={setKg} units={units} lang={lang} /></div>
        <Choice label={t.units} value={units} onChange={setUnits} options={[{ id: 'metric', label: t.kg }, { id: 'imperial', label: t.lb }]} />
      </div>

      <section className="space-y-2">
        <ol data-testid="entries" className="space-y-2">
          {entries.map((e, i) => (
            <li key={e.key} className="grid grid-cols-[minmax(0,1fr)_1.75rem] items-end gap-2 border-2 border-border p-3 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_1.75rem]">
              <Field label={t.activity}>
                <select value={e.code} onChange={ev => set(e.key, { code: ev.target.value })} className={fieldClass}>
                  {GROUPS.map(g => <optgroup key={g.id} label={g.name[L]}>{ACTIVITIES.filter(a => a.group === g.id).map(a => <option key={a.code} value={a.code}>{a[L]}</option>)}</optgroup>)}
                  <option value={OWN}>{t.own}</option>
                </select>
              </Field>
              <button type="button" onClick={() => setEntries(es => es.filter(q => q.key !== e.key))} aria-label={t.remove(i + 1)} className="flex h-9 items-center justify-center text-muted-foreground hover:text-foreground sm:order-last"><X className="h-4 w-4" /></button>
              <div className="col-span-2 flex items-end gap-2 sm:contents">
                <div className="w-32 sm:w-auto"><DecimalInput label={t.minutes} value={e.minutes} onChange={m => set(e.key, { minutes: m })} lang={lang} suffix={t.min} /></div>
                <span className="pb-2 text-sm font-bold tabular-nums sm:text-right">{!error && !badMet && `${k0(results[i].total)} ${t.kcal}`}</span>
              </div>
              {e.code === OWN && <div className="col-span-2 max-w-40"><DecimalInput label={t.met} value={e.met} onChange={met => set(e.key, { met })} lang={lang} /></div>}
            </li>
          ))}
        </ol>
        <Button variant="secondary" onClick={() => setEntries(es => [...es, entry('12020', 30)])}><Plus className="h-4 w-4" />{t.add}</Button>
      </section>

      {error ? <Alert variant="error">{t.bad[error]}</Alert> : badMet ? <Alert variant="error">{t.badMet}</Alert> : (
        <div className="grid items-start gap-3 sm:grid-cols-3">
          <Stat testId="total" strong label={t.total} value={`${k0(total)} ${t.kcal}`} sub={t.extra(k0(extra))} />
          <Stat testId="time" label={t.time} value={span(minutes)} />
          <Stat testId="week" label={t.week} value={`${k0(total * Number(times))} ${t.kcal}`} sub={
            <label className="flex items-center gap-2">{t.times}<select value={times} onChange={e => setTimes(e.target.value)} className="border-2 border-border bg-background px-1 py-0.5 text-sm">{[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n}>{n}</option>)}</select></label>} />
        </div>
      )}

      {!badWeight && (
        <section className="space-y-2">
          <SectionTitle>{t.table}</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.search}><input type="search" value={query} onChange={e => setQuery(e.target.value)} className={fieldClass} /></Field>
            <DecimalInput label={t.goal} value={goal} onChange={n => setGoal(Math.min(n, 20000))} lang={lang} suffix={t.kcal} />
          </div>
          {found.length === 0 ? <p className="text-sm">{t.none}</p> : (
            <div className="max-h-[28rem] overflow-y-auto border-2 border-border">
              <table data-testid="table" className="w-full text-sm tabular-nums">
                <thead className="sticky top-0 bg-muted"><tr className="text-right align-bottom text-xs"><th className="px-2 py-2 text-left">{t.activity}</th><th className="px-1.5 py-2">{t.in30}</th><th className="px-1.5 py-2">{t.in60}</th><th className="px-2 py-2">{goal > 0 ? t.to(k0(goal)) : '–'}</th></tr></thead>
                <tbody>
                  {found.map(a => (
                    <tr key={a.code} data-code={a.code} className="border-t-2 border-border text-right">
                      <td className="px-2 py-1.5 text-left">{a[L]} <span className="whitespace-nowrap text-xs text-muted-foreground">MET {num(a.met, lang)}</span></td>
                      <td className="px-1.5 py-1.5">{k0(burned(a.met, kg, 30).total)}</td><td className="px-1.5 py-1.5 font-bold">{k0(burned(a.met, kg, 60).total)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">{goal > 0 ? `${k0(minutesFor(goal, a.met, kg))} ${t.min}` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <p className="text-sm">{t.how}</p>
      <Caution testId="caution">{t.caution}</Caution>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a href={localizePath('/tools/tdee-calculator', lang)} className="font-bold underline">{t.tdee}</a>
        <a href={localizePath('/tools/pace-calculator', lang)} className="font-bold underline">{t.pace}</a>
      </p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[{ name: t.source, url: 'https://pacompendium.com/' }]} />
    </div>
  );
}
