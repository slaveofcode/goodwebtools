import { useState } from 'react';
import {
  formatTime, kmPerHour, paceForSpeed, parseTime, riegel, solve, splits, KM_PER_MILE, RACES, RIEGEL_RANGE,
} from '@/tools/calculators/pace.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { DecimalInput } from './DecimalInput';
import { Choice, Field, SectionTitle, Sources, Stat, fieldClass, num } from './HealthUi';

type Find = 'time' | 'pace' | 'distance';
type Unit = 'km' | 'mi';

const EN = {
  intro: 'Enter any two of distance, time and pace to get the third, with splits for race day, treadmill speed and predicted times for other distances.',
  find: 'I want to find my', finds: { time: 'Finish time', pace: 'Pace', distance: 'Distance' } as Record<Find, string>, units: 'Units', km: 'Kilometres', mi: 'Miles',
  distance: 'Distance', race: 'Race', time: 'Time', timeHint: 'Hours:minutes:seconds, such as 1:45:00 or 28:30', pace: (u: string) => `Pace per ${u}`, paceHint: 'Minutes:seconds, such as 5:30',
  bad: { distance: 'Enter a distance above 0 and up to 1,000 km.', time: 'Enter a time such as 1:45:00 or 28:30. Seconds and minutes go up to 59.', pace: 'Enter a pace such as 5:30. Seconds go up to 59.' },
  speed: 'Treadmill speed', perKm: 'per km', perMile: 'per mile', races: { mile: '1 mile', '3k': '3K', '5k': '5K', '10k': '10K', '15k': '15K', half: 'Half marathon', full: 'Marathon', '50k': '50K' } as Record<string, string>,
  splits: 'Splits', every: 'Every', style: 'Plan', even: 'Even pace', negative: (n: number) => `Finish faster (first half ${n}% slower)`, at: 'At', lap: 'Split', clock: 'Clock', finish: 'Finish', cut: 'Only the first 500 splits are shown.',
  predict: 'Predicted race times', predictNote: 'Based on this run with Riegel’s formula, if you train for the distance. Marathon times are often slower than predicted.', predictOut: 'This run lasts less than 3.5 minutes or more than 3 hours 50, outside the range the formula was made for. Treat these times as rough.',
  you: 'this run', chart: 'Treadmill speed chart', burn: 'See how many calories a run burns',
};
const ID: typeof EN = {
  intro: 'Isi dua dari jarak, waktu, dan pace untuk mendapat yang ketiga, lengkap dengan split untuk hari lomba, kecepatan treadmill, dan prediksi waktu di jarak lain.',
  find: 'Saya mau mencari', finds: { time: 'Waktu finis', pace: 'Pace', distance: 'Jarak' }, units: 'Satuan', km: 'Kilometer', mi: 'Mil',
  distance: 'Jarak', race: 'Lomba', time: 'Waktu', timeHint: 'Jam:menit:detik, misalnya 1:45:00 atau 28:30', pace: u => `Pace per ${u === 'mile' ? 'mil' : u}`, paceHint: 'Menit:detik, misalnya 5:30',
  bad: { distance: 'Isi jarak di atas 0 sampai 1.000 km.', time: 'Isi waktu seperti 1:45:00 atau 28:30. Menit dan detik paling besar 59.', pace: 'Isi pace seperti 5:30. Detik paling besar 59.' },
  speed: 'Kecepatan treadmill', perKm: 'per km', perMile: 'per mil', races: { mile: '1 mil', '3k': '3K', '5k': '5K', '10k': '10K', '15k': '15K', half: 'Half marathon', full: 'Marathon', '50k': '50K' },
  splits: 'Split', every: 'Setiap', style: 'Strategi', even: 'Pace rata', negative: n => `Makin cepat (paruh pertama ${n}% lebih lambat)`, at: 'Jarak', lap: 'Split', clock: 'Total', finish: 'Finis', cut: 'Hanya 500 split pertama yang ditampilkan.',
  predict: 'Prediksi waktu lomba', predictNote: 'Dihitung dari lari ini dengan rumus Riegel, jika Anda berlatih untuk jarak tersebut. Waktu marathon sering lebih lambat dari prediksi.', predictOut: 'Lari ini kurang dari 3,5 menit atau lebih dari 3 jam 50 menit, di luar rentang rumusnya. Anggap angka ini kasar.',
  you: 'lari ini', chart: 'Tabel kecepatan treadmill', burn: 'Lihat kalori yang terbakar saat lari',
};

const STEPS = [{ id: '0.4', km: 0.4, name: '400 m' }, { id: '1', km: 1, name: '1 km' }, { id: 'mi', km: KM_PER_MILE, name: '1 mi' }, { id: '5', km: 5, name: '5 km' }];

export default function PaceCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const [find, setFind] = useState<Find>('time');
  const [unit, setUnit] = useState<Unit>('km');
  const [km, setKm] = useState(10);
  const [time, setTime] = useState('1:00:00');
  const [pace, setPace] = useState('6:00');
  const [step, setStep] = useState('1');
  const [negative, setNegative] = useState('0');

  const per = unit === 'km' ? 1 : KM_PER_MILE;
  const switchUnit = (u: Unit) => {
    if (u === unit) return;
    // The pace stays the same effort, only written for the other unit.
    const p = parseTime(pace);
    if (p) setPace(formatTime(u === 'mi' ? p * KM_PER_MILE : p / KM_PER_MILE));
    setUnit(u);
    setStep(u === 'mi' ? 'mi' : '1');
  };

  const okKm = km > 0 && km <= 1000, sec = parseTime(time), secPerUnit = parseTime(pace);
  const bad = find !== 'distance' && !okKm ? 'distance' : find !== 'time' && sec === null ? 'time' : find !== 'pace' && secPerUnit === null ? 'pace' : null;
  const run = bad ? null : solve({
    ...(find !== 'distance' && { km }), ...(find !== 'time' && { sec: sec! }), ...(find !== 'pace' && { secPerKm: secPerUnit! / per }),
  });
  const stepKm = STEPS.find(s => s.id === step)!.km;
  const rows = run ? splits(run.km, run.secPerKm, stepKm, Number(negative)) : [];
  const dist = (k: number, digits = 2) => `${num(k / per, lang, digits)} ${unit}`;
  const race = RACES.find(r => Math.abs(r.km - km) < 1e-6)?.id ?? '';
  const outside = run && (run.sec < RIEGEL_RANGE[0] || run.sec > RIEGEL_RANGE[1]);
  const kmh = (s: number) => `${num(kmPerHour(s), lang)} km/h`, mph = (s: number) => `${num(kmPerHour(s) / KM_PER_MILE, lang)} mph`;
  const perKm = (s: number) => `${formatTime(s)} /km`, perMi = (s: number) => `${formatTime(s * KM_PER_MILE)} /mi`;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="space-y-2">
        <SectionTitle>{t.find}</SectionTitle>
        <div className="flex flex-wrap gap-3">
          <Choice label={t.find} value={find} onChange={setFind} options={(['time', 'pace', 'distance'] as Find[]).map(id => ({ id, label: t.finds[id] }))} />
          <Choice label={t.units} value={unit} onChange={switchUnit} options={[{ id: 'km', label: t.km }, { id: 'mi', label: t.mi }]} />
        </div>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {find !== 'distance' && (
          <>
            <Field label={t.race}>
              <select value={race} onChange={e => { const r = RACES.find(x => x.id === e.target.value); if (r) setKm(r.km); }} className={fieldClass}>
                <option value="">…</option>{RACES.map(r => <option key={r.id} value={r.id}>{t.races[r.id]}</option>)}
              </select>
            </Field>
            <DecimalInput label={t.distance} value={Math.round((km / per) * 10000) / 10000} onChange={n => setKm(n * per)} lang={lang} suffix={unit} />
          </>
        )}
        {find !== 'time' && <Field label={t.time} hint={t.timeHint}><input value={time} onChange={e => setTime(e.target.value)} autoComplete="off" className={fieldClass} /></Field>}
        {find !== 'pace' && <Field label={t.pace(unit === 'km' ? 'km' : 'mile')} hint={t.paceHint}><input value={pace} onChange={e => setPace(e.target.value)} autoComplete="off" className={fieldClass} /></Field>}
      </div>
      {bad && <Alert variant="error">{t.bad[bad]}</Alert>}

      {run && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat testId="result" strong label={t.finds[find]} value={find === 'time' ? formatTime(run.sec) : find === 'pace' ? (unit === 'km' ? perKm(run.secPerKm) : perMi(run.secPerKm)) : dist(run.km)} sub={find === 'distance' ? `${num(run.km, lang, 2)} km = ${num(run.km / KM_PER_MILE, lang, 2)} mi` : dist(run.km, 4)} />
            <Stat testId="pace" label={t.finds.pace} value={perKm(run.secPerKm)} sub={perMi(run.secPerKm)} />
            <Stat testId="speed" label={t.speed} value={kmh(run.secPerKm)} sub={mph(run.secPerKm)} />
          </div>

          <section className="space-y-2">
            <SectionTitle>{t.splits}</SectionTitle>
            <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 sm:max-w-lg">
              <Field label={t.every}><select value={step} onChange={e => setStep(e.target.value)} className={fieldClass}>{STEPS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
              <Field label={t.style}><select value={negative} onChange={e => setNegative(e.target.value)} className={fieldClass}><option value="0">{t.even}</option>{[2, 4, 6].map(n => <option key={n} value={n}>{t.negative(n)}</option>)}</select></Field>
            </div>
            <div className="max-h-96 overflow-y-auto border-2 border-border">
              <table data-testid="splits" className="w-full text-sm tabular-nums">
                <thead><tr className="bg-muted text-left"><th className="px-3 py-1.5">{t.at}</th><th className="px-3 py-1.5 text-right">{t.lap}</th><th className="px-3 py-1.5 text-right">{t.clock}</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="border-t-2 border-border"><td className="px-3 py-1.5">{r.at === run.km ? <strong>{t.finish} ({dist(r.at, 2)})</strong> : dist(r.at, 2)}</td><td className="px-3 py-1.5 text-right">{formatTime(r.lap)}</td><td className="px-3 py-1.5 text-right font-bold">{formatTime(r.total)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length === 500 && <p className="text-xs text-muted-foreground">{t.cut}</p>}
          </section>

          <section className="space-y-2">
            <SectionTitle>{t.predict}</SectionTitle>
            <ul data-testid="predictions" className="divide-y-2 divide-border border-2 border-border text-sm tabular-nums">
              {RACES.map(r => {
                const same = Math.abs(r.km - run.km) < 1e-6, s = riegel(run.sec, run.km, r.km);
                return <li key={r.id} data-race={r.id} className={`grid grid-cols-[minmax(0,1fr)_auto_5.5rem] gap-2 px-3 py-2 ${same ? 'bg-lime-200 font-bold text-black dark:bg-lime-900/40 dark:text-white' : ''}`}><span>{t.races[r.id]}{same && ` (${t.you})`}</span><span className="font-bold">{formatTime(s)}</span><span className="text-right">{unit === 'km' ? perKm(s / r.km) : perMi(s / r.km)}</span></li>;
              })}
            </ul>
            <p className="text-xs text-muted-foreground">{outside ? t.predictOut : t.predictNote}</p>
          </section>
        </>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">{t.chart}</summary>
        <table data-testid="treadmill" className="mt-2 w-full border-2 border-border text-right tabular-nums sm:max-w-md">
          <thead><tr className="bg-muted">{['km/h', 'mph', '/km', '/mi'].map(h => <th key={h} className="px-2 py-1">{h}</th>)}</tr></thead>
          <tbody>{Array.from({ length: 15 }, (_, i) => 6 + i).map(v => <tr key={v} className="border-t border-border"><td className="px-2 py-1 font-bold">{v}</td><td className="px-2 py-1">{num(v / KM_PER_MILE, lang)}</td><td className="px-2 py-1">{formatTime(paceForSpeed(v))}</td><td className="px-2 py-1">{formatTime(paceForSpeed(v) * KM_PER_MILE)}</td></tr>)}</tbody>
        </table>
      </details>
      <p className="text-sm"><a href={localizePath('/tools/calories-burned-calculator', lang)} className="font-bold underline">{t.burn}</a></p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'Riegel, Athletic Records and Human Endurance, American Scientist 1981 (as described on Wikipedia)', url: 'https://en.wikipedia.org/wiki/Peter_Riegel' },
        { name: 'Vickers & Vertosick 2016, race times in recreational endurance runners', url: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5000509/' },
      ]} />
    </div>
  );
}
