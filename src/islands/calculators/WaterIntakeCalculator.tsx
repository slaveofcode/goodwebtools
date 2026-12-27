import { useState } from 'react';
import { akgWater, checkWater, drinkTimes, waterNeed, type BodyState, type Climate } from '@/tools/calculators/water.lib';
import type { Sex } from '@/tools/calculators/tdee.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { DecimalInput } from './DecimalInput';
import { Caution, Choice, Field, SectionTitle, Sources, Stat, UnitChoice, WeightInput, fieldClass, num, type Units } from './HealthUi';

const EN = {
  intro: 'Find out how much to drink in a day from your weight, activity and weather, and compare it with the Indonesian nutrition reference. Worked out on your device.',
  sex: 'Sex', male: 'Male', female: 'Female', age: 'Age', years: 'years', weight: 'Weight', exercise: 'Exercise a day', min: 'min',
  climate: 'Your day is', climates: { cool: 'Cool or air-conditioned', mild: 'Mild', hot: 'Hot, or outdoors' } as Record<Climate, string>,
  state: 'Pregnant or breastfeeding?', states: { none: 'No', pregnant: 'Pregnant', nursing6: 'Breastfeeding, first 6 months', nursing12: 'Breastfeeding, months 7 to 12' } as Record<BodyState, string>,
  glass: 'Glass size', custom: 'Other size', customMl: 'Size', perKg: 'Water per kg of body weight', perKgHint: 'A rule of thumb. 30 to 35 ml per kg is common for adults; older adults often use 30.', more: 'Advanced',
  errors: { age: 'Enter an age from 1 to 120.', weight: 'Enter an adult weight from 25 to 300 kg (55 to 660 lb).', perKg: 'Water per kg must be from 20 to 50 ml.', exercise: 'Exercise must be 600 minutes a day or less.', glass: 'Enter a glass size from 50 to 3000 ml.' },
  drink: 'Drink about', glasses: (n: string, ml: string) => `${n} × ${ml} ml`, glassWord: 'glasses', total: 'All water, with food', totalSub: 'About a fifth usually comes from food such as fruit, vegetables, soup and rice.',
  akg: 'Indonesian reference (AKG 2019)', akgSub: 'Ministry of Health figure for your age and sex, per day.',
  how: 'How this adds up', rows: { base: (k: string) => `Your weight × ${k} ml`, child: 'AKG figure for this age', extra: 'Pregnancy or breastfeeding', heat: 'Hot day', exercise: 'Lost while exercising', food: 'From food', drink: 'Left to drink' },
  plan: 'Spread over the day', wake: 'Wake up', bed: 'Go to bed', planNote: 'The last glass is two hours before bed, so you wake up less at night.', planShort: 'These times are too close together to plan.',
  tip: 'All drinks without alcohol count: water, tea, coffee and milk. Pale yellow urine is a simple sign that you drink enough.',
  caution: 'This is a general estimate, not medical advice. If you have kidney, heart or liver disease, or take water tablets, follow the limit your doctor gave you. Do not drink several litres in a short time: too much water at once is dangerous.',
  link: 'Work out your daily calories too',
};
const ID: typeof EN = {
  intro: 'Cari tahu berapa banyak Anda perlu minum dalam sehari dari berat badan, aktivitas, dan cuaca, lalu bandingkan dengan angka kecukupan gizi Kemenkes. Dihitung di perangkat Anda.',
  sex: 'Jenis kelamin', male: 'Pria', female: 'Wanita', age: 'Usia', years: 'tahun', weight: 'Berat badan', exercise: 'Olahraga per hari', min: 'menit',
  climate: 'Hari Anda', climates: { cool: 'Sejuk atau ber-AC', mild: 'Sedang', hot: 'Panas, atau di luar ruangan' },
  state: 'Sedang hamil atau menyusui?', states: { none: 'Tidak', pregnant: 'Hamil', nursing6: 'Menyusui, 6 bulan pertama', nursing12: 'Menyusui, bulan ke-7 sampai 12' },
  glass: 'Ukuran gelas', custom: 'Ukuran lain', customMl: 'Isi', perKg: 'Air per kg berat badan', perKgHint: 'Ini patokan umum. Orang dewasa biasanya 30 sampai 35 ml per kg; lansia sering memakai 30.', more: 'Lanjutan',
  errors: { age: 'Isi usia dari 1 sampai 120.', weight: 'Isi berat badan dewasa dari 25 sampai 300 kg.', perKg: 'Air per kg harus dari 20 sampai 50 ml.', exercise: 'Olahraga paling lama 600 menit per hari.', glass: 'Isi ukuran gelas dari 50 sampai 3000 ml.' },
  drink: 'Minum sekitar', glasses: (n, ml) => `${n} × ${ml} ml`, glassWord: 'gelas', total: 'Semua air, termasuk makanan', totalSub: 'Sekitar seperlima biasanya berasal dari makanan seperti buah, sayur, kuah, dan nasi.',
  akg: 'Acuan Kemenkes (AKG 2019)', akgSub: 'Angka per hari untuk usia dan jenis kelamin Anda.',
  how: 'Rincian hitungan', rows: { base: k => `Berat badan × ${k} ml`, child: 'Angka AKG untuk usia ini', extra: 'Hamil atau menyusui', heat: 'Hari yang panas', exercise: 'Hilang saat olahraga', food: 'Dari makanan', drink: 'Yang perlu diminum' },
  plan: 'Jadwal minum seharian', wake: 'Bangun', bed: 'Tidur', planNote: 'Gelas terakhir dua jam sebelum tidur supaya Anda tidak sering terbangun.', planShort: 'Jam bangun dan jam tidur terlalu dekat untuk dibuat jadwal.',
  tip: 'Semua minuman tanpa alkohol dihitung: air putih, teh, kopi, dan susu. Urine berwarna kuning muda adalah tanda sederhana bahwa Anda cukup minum.',
  caution: 'Ini perkiraan umum, bukan nasihat medis. Jika Anda punya penyakit ginjal, jantung, atau hati, atau minum obat peluruh kencing, ikuti batas dari dokter Anda. Jangan minum beberapa liter dalam waktu singkat karena berbahaya.',
  link: 'Hitung juga kebutuhan kalori harian',
};

const GLASSES = ['200', '250', '330', '600'];
const toMin = (hhmm: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

export default function WaterIntakeCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const [units, setUnits] = useState<Units>('metric');
  const [sex, setSex] = useState<Sex>('male');
  const [age, setAge] = useState(30);
  const [kg, setKg] = useState(65);
  const [exercise, setExercise] = useState(30);
  const [climate, setClimate] = useState<Climate>('mild');
  const [state, setState] = useState<BodyState>('none');
  const [glass, setGlass] = useState('250');
  const [glassMl, setGlassMl] = useState(500);
  const [ownPerKg, setOwnPerKg] = useState<number | null>(null);
  const [wake, setWake] = useState('06:00');
  const [bed, setBed] = useState('22:00');

  const perKg = ownPerKg ?? (age >= 65 ? 30 : 35);
  const adult = age >= 19;
  const input = { sex, age, kg, perKg, exercise, climate, state: adult ? state : 'none' as BodyState };
  const ml = glass === 'custom' ? glassMl : Number(glass);
  const error = checkWater(input) ?? (ml >= 50 && ml <= 3000 ? null : 'glass' as const);
  const need = error ? null : waterNeed(input);
  const n = need ? Math.max(1, Math.round(need.drink / ml)) : 0;
  const plan = need && n <= 30 ? drinkTimes(n, toMin(wake), toMin(bed)) : [];
  const litre = (v: number) => `${num(v / 1000, lang, 1)} L`;
  const mls = (v: number) => `${num(v, lang, 0)} ml`;
  const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}${lang === 'id' ? '.' : ':'}${String(m % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap gap-3">
        <Choice label={t.sex} value={sex} onChange={setSex} options={[{ id: 'male', label: t.male }, { id: 'female', label: t.female }]} />
        <UnitChoice lang={lang} value={units} onChange={setUnits} />
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <DecimalInput label={t.age} value={age} onChange={setAge} lang={lang} suffix={t.years} />
        {(adult || age === 0) && <WeightInput label={t.weight} kg={kg} onChange={setKg} units={units} lang={lang} />}
        <DecimalInput label={t.exercise} value={exercise} onChange={setExercise} lang={lang} suffix={t.min} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t.climate}>
          <select value={climate} onChange={e => setClimate(e.target.value as Climate)} className={fieldClass}>{(Object.keys(t.climates) as Climate[]).map(k => <option key={k} value={k}>{t.climates[k]}</option>)}</select>
        </Field>
        {sex === 'female' && adult && (
          <Field label={t.state}>
            <select value={state} onChange={e => setState(e.target.value as BodyState)} className={fieldClass}>{(Object.keys(t.states) as BodyState[]).map(k => <option key={k} value={k}>{t.states[k]}</option>)}</select>
          </Field>
        )}
        <Field label={t.glass}>
          <select value={glass} onChange={e => setGlass(e.target.value)} className={fieldClass}>
            {GLASSES.map(g => <option key={g} value={g}>{g} ml</option>)}<option value="custom">{t.custom}</option>
          </select>
        </Field>
        {glass === 'custom' && <DecimalInput label={t.customMl} value={glassMl} onChange={setGlassMl} lang={lang} suffix="ml" />}
      </div>
      {adult && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">{t.more}</summary>
          <div className="mt-2 max-w-sm space-y-1"><DecimalInput label={t.perKg} value={perKg} onChange={setOwnPerKg} lang={lang} suffix="ml" /><p className="text-xs text-muted-foreground">{t.perKgHint}</p></div>
        </details>
      )}
      {error && <Alert variant="error">{t.errors[error]}</Alert>}

      {need && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat testId="drink" strong label={t.drink} value={<>{litre(need.drink)} <span className="text-base">= {n} {t.glassWord}</span></>} sub={t.glasses(String(n), num(ml, lang, 0))} />
            <Stat testId="total" label={t.total} value={litre(need.total)} sub={t.totalSub} />
            <Stat testId="akg" label={t.akg} value={mls(akgWater(sex, age, input.state))} sub={t.akgSub} />
          </div>

          <section className="space-y-2">
            <SectionTitle>{t.how}</SectionTitle>
            <dl data-testid="breakdown" className="divide-y-2 divide-border border-2 border-border text-sm">
              {([[adult ? t.rows.base(num(perKg, lang)) : t.rows.child, need.base], [t.rows.extra, need.extra], [t.rows.heat, need.heat], [t.rows.exercise, need.exercise], [t.rows.food, need.drink - need.total]] as [string, number][])
                .filter(([, v]) => v !== 0).map(([k, v]) => <div key={k} className="flex justify-between gap-3 px-3 py-2"><dt>{k}</dt><dd className="tabular-nums">{v < 0 ? '−' : '+'} {mls(Math.abs(v))}</dd></div>)}
              <div className="flex justify-between gap-3 px-3 py-2 font-bold"><dt>{t.rows.drink}</dt><dd className="tabular-nums">{mls(need.drink)}</dd></div>
            </dl>
          </section>

          {n > 1 && n <= 30 && (
            <section className="space-y-2">
              <SectionTitle>{t.plan}</SectionTitle>
              <div className="grid max-w-md grid-cols-2 gap-3">
                <Field label={t.wake}><input type="time" value={wake} onChange={e => setWake(e.target.value)} className={fieldClass} /></Field>
                <Field label={t.bed}><input type="time" value={bed} onChange={e => setBed(e.target.value)} className={fieldClass} /></Field>
              </div>
              {plan.length === 0 ? <p className="text-sm">{t.planShort}</p> : (
                <>
                  <ol data-testid="plan" className="flex flex-wrap gap-1.5">{plan.map((m, i) => <li key={i} className="border-2 border-border bg-muted px-2.5 py-1 text-sm font-bold tabular-nums">{clock(m)}</li>)}</ol>
                  <p className="text-xs text-muted-foreground">{t.planNote}</p>
                </>
              )}
            </section>
          )}
        </>
      )}

      <p className="text-sm">{t.tip}</p>
      <Caution testId="caution">{t.caution}</Caution>
      <p className="text-sm"><a href={localizePath('/tools/tdee-calculator', lang)} className="font-bold underline">{t.link}</a></p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'Permenkes 28/2019, Angka Kecukupan Gizi', url: 'https://jdih.kemkes.go.id/storage/documents/pdfs/2019permenkes028.pdf' },
        { name: 'ACSM 2007, Exercise and Fluid Replacement (0.4–0.8 L/h)', url: 'https://pubmed.ncbi.nlm.nih.gov/17277604/' },
        { name: 'EFSA 2010, Dietary Reference Values for water', url: 'https://www.efsa.europa.eu/en/efsajournal/pub/1459' },
      ]} />
      <p className="text-xs text-muted-foreground">{lang === 'id' ? 'Patokan ml per kg dan tambahan 500 ml untuk hari panas adalah kebiasaan umum, bukan aturan resmi.' : 'The ml per kg figure and the extra 500 ml for a hot day are common rules of thumb, not official limits.'}</p>
    </div>
  );
}
