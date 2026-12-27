import { useState } from 'react';
import {
  navyBodyFat, fatCategory, idealWeights, bmiRanges, bmiBand, waistHeight, waistOverLimit,
  FAT_CATEGORIES, FAT_LIMITS, WAIST_LIMIT, WHO_BANDS, KEMENKES_2014, ASIA_PACIFIC, type FatCategory, type BmiBand, type BmiSet,
} from '@/tools/calculators/body-fat.lib';
import { computeBmi } from '@/tools/calculators/bmi.lib';
import type { Sex } from '@/tools/calculators/tdee.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { Caution, Choice, HeightInput, LengthInput, SectionTitle, Sources, Stat, UnitChoice, WeightInput, num, type Units } from './HealthUi';

const EN = {
  intro: 'Estimate your body fat with a tape measure, then compare healthy weight ranges for your height. Everything is worked out on your device.',
  sex: 'Sex', male: 'Male', female: 'Female', height: 'Height', weight: 'Weight', neck: 'Neck', waist: 'Waist', hip: 'Hips',
  tips: 'How to measure', tipList: [
    'Stand relaxed and breathe out. Keep the tape level and snug without pressing into the skin.',
    'Neck: just below the voice box, with the tape sloping slightly down at the front.',
    'Waist: men at the navel, women at the narrowest point. For the waist-to-height check, measure halfway between the lowest rib and the hip bone.',
    'Hips (women): around the widest part of the buttocks.',
  ],
  heightError: 'Enter a height from 100 to 250 cm (3 ft 3 in to 8 ft 2 in).', tapeError: 'These measurements do not fit together. The waist must be larger than the neck; check each number and the units.', tapeMissing: 'Fill in every measurement to see your body fat.',
  fat: 'Body fat', fatSub: 'US Navy method, usually within 3 to 4 points', fatMass: 'Fat', leanMass: 'Everything else (muscle, bone, water)',
  cat: { essential: 'Essential fat', athlete: 'Athletes', fitness: 'Fitness', average: 'Average', high: 'High' } as Record<FatCategory, string>, bands: 'Body fat bands (ACE)', below: 'under', above: 'and up', you: 'You',
  whtr: 'Waist to height', whtrLevel: { low: 'Low', healthy: 'Healthy', raised: 'Raised health risk', high: 'High health risk' }, whtrSub: (cm: string) => `Keep your waist below half your height: ${cm}.`,
  over: (n: string) => `Your waist is above ${n}, the limit the Indonesian Ministry of Health uses for central obesity.`,
  ideal: 'Healthy weight for your height', range: 'Healthy range', yours: 'Your BMI is', band: { thin: 'Underweight', normal: 'Normal', over: 'Overweight', obese: 'Obese' } as Record<BmiBand, string>,
  sets: { who: 'International (WHO), BMI 18.5–24.9', kemenkes: 'Indonesia (Permenkes 41/2014), BMI 18.5–25.0', asia: 'Asia-Pacific (KMK 2015/2023), BMI 18.5–22.9' } as Record<BmiSet, string>,
  formulas: 'Ideal weight formulas', formula: { broca: 'Broca (minus 10% men, 15% women)', devine: 'Devine (1974)', robinson: 'Robinson (1983)' }, none: 'Only defined from 152.4 cm (5 ft)',
  formulaNote: 'These formulas only look at height and sex. Devine and Robinson were made for working out medicine doses. A healthy range tells you more than one single number.',
  caution: 'This is an estimate for adults, not medical advice. It does not fit pregnancy, children or very muscular people. Talk to a doctor or dietitian before a big change in weight.',
  bmi: 'Only need your BMI? Open the BMI calculator', tdee: 'Work out your daily calories',
};
const ID: typeof EN = {
  intro: 'Perkirakan lemak tubuh Anda dengan pita ukur, lalu bandingkan rentang berat sehat untuk tinggi Anda. Semua dihitung di perangkat Anda.',
  sex: 'Jenis kelamin', male: 'Pria', female: 'Wanita', height: 'Tinggi badan', weight: 'Berat badan', neck: 'Lingkar leher', waist: 'Lingkar perut', hip: 'Lingkar pinggul',
  tips: 'Cara mengukur', tipList: [
    'Berdiri santai lalu embuskan napas. Pita harus rata dan pas, tidak menekan kulit.',
    'Leher: tepat di bawah jakun, dengan pita sedikit turun di bagian depan.',
    'Perut: pria setinggi pusar, wanita di bagian paling ramping. Untuk rasio perut dan tinggi, ukur di tengah antara tulang rusuk terbawah dan tulang pinggul.',
    'Pinggul (wanita): di bagian bokong yang paling lebar.',
  ],
  heightError: 'Isi tinggi badan antara 100 dan 250 cm.', tapeError: 'Ukuran ini tidak cocok satu sama lain. Lingkar perut harus lebih besar daripada leher; periksa setiap angka dan satuannya.', tapeMissing: 'Isi semua ukuran untuk melihat lemak tubuh.',
  fat: 'Lemak tubuh', fatSub: 'Metode US Navy, umumnya meleset 3 sampai 4 poin', fatMass: 'Lemak', leanMass: 'Selain lemak (otot, tulang, air)',
  cat: { essential: 'Lemak esensial', athlete: 'Atlet', fitness: 'Bugar', average: 'Rata-rata', high: 'Tinggi' }, bands: 'Kategori lemak tubuh (ACE)', below: 'di bawah', above: 'ke atas', you: 'Anda',
  whtr: 'Rasio perut dan tinggi', whtrLevel: { low: 'Rendah', healthy: 'Sehat', raised: 'Risiko kesehatan meningkat', high: 'Risiko kesehatan tinggi' }, whtrSub: cm => `Jaga lingkar perut di bawah setengah tinggi badan: ${cm}.`,
  over: n => `Lingkar perut Anda di atas ${n}, batas obesitas sentral menurut Kementerian Kesehatan.`,
  ideal: 'Berat sehat untuk tinggi Anda', range: 'Rentang sehat', yours: 'IMT Anda', band: { thin: 'Kurus', normal: 'Normal', over: 'Gemuk', obese: 'Obesitas' },
  sets: { who: 'Internasional (WHO), IMT 18,5–24,9', kemenkes: 'Indonesia (Permenkes 41/2014), IMT 18,5–25,0', asia: 'Asia-Pasifik (KMK 2015/2023), IMT 18,5–22,9' },
  formulas: 'Rumus berat badan ideal', formula: { broca: 'Broca (dikurangi 10% pria, 15% wanita)', devine: 'Devine (1974)', robinson: 'Robinson (1983)' }, none: 'Hanya berlaku mulai 152,4 cm',
  formulaNote: 'Rumus ini hanya melihat tinggi dan jenis kelamin. Devine dan Robinson dibuat untuk menghitung dosis obat. Rentang sehat lebih berguna daripada satu angka saja.',
  caution: 'Ini perkiraan untuk orang dewasa, bukan nasihat medis. Tidak cocok untuk ibu hamil, anak-anak, atau orang yang sangat berotot. Bicarakan dengan dokter atau ahli gizi sebelum mengubah berat badan secara besar-besaran.',
  bmi: 'Hanya perlu IMT? Buka kalkulator BMI', tdee: 'Hitung kebutuhan kalori harian',
};

const BANDS: Record<BmiSet, [number, number]> = { who: WHO_BANDS, kemenkes: KEMENKES_2014, asia: ASIA_PACIFIC };

export default function BodyFatCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const [units, setUnits] = useState<Units>('metric');
  const [sex, setSex] = useState<Sex>('male');
  const [height, setHeight] = useState(170);
  const [weight, setWeight] = useState(68);
  const [neck, setNeck] = useState(38);
  const [waist, setWaist] = useState(84);
  const [hip, setHip] = useState(98);

  const len = (cm: number) => (units === 'metric' ? `${num(cm, lang)} cm` : `${num(cm / 2.54, lang)} in`);
  const kg = (n: number) => (units === 'metric' ? `${num(n, lang)} kg` : `${num(n / 0.45359237, lang)} lb`);
  const okHeight = height >= 99.9 && height <= 250;
  const complete = neck > 0 && waist > 0 && (sex === 'male' || hip > 0);
  const fat = okHeight ? navyBodyFat({ sex, height, neck, waist, hip }) : null;
  const cat = fat === null ? null : fatCategory(sex, fat);
  const okWeight = weight >= 20 && weight <= 400;
  const bmi = okHeight && okWeight ? computeBmi(weight, height) : null;
  const w = okHeight && waist >= 30 && waist <= 300 ? waistHeight(waist, height) : null;
  const ideal = okHeight ? idealWeights(sex, height) : null;
  const ranges = okHeight ? bmiRanges(height) : null;
  const limits = FAT_LIMITS[sex];

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap gap-3">
        <Choice label={t.sex} value={sex} onChange={setSex} options={[{ id: 'male', label: t.male }, { id: 'female', label: t.female }]} />
        <UnitChoice lang={lang} value={units} onChange={setUnits} />
      </div>
      <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <HeightInput label={t.height} cm={height} onChange={setHeight} units={units} lang={lang} />
        <WeightInput label={t.weight} kg={weight} onChange={setWeight} units={units} lang={lang} />
        <LengthInput label={t.neck} cm={neck} onChange={setNeck} units={units} lang={lang} />
        <LengthInput label={t.waist} cm={waist} onChange={setWaist} units={units} lang={lang} />
        {sex === 'female' && <LengthInput label={t.hip} cm={hip} onChange={setHip} units={units} lang={lang} />}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">{t.tips}</summary>
        <ul className="mt-2 list-inside list-disc space-y-1">{t.tipList.map(x => <li key={x}>{x}</li>)}</ul>
      </details>

      {!okHeight ? <Alert variant="error">{t.heightError}</Alert>
        : !complete ? <p className="text-sm font-semibold">{t.tapeMissing}</p>
          : fat === null && <Alert variant="error">{t.tapeError}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2">
        {fat !== null && cat && <Stat testId="fat" strong label={t.fat} value={<>{num(fat, lang)}% <span className="text-base">{t.cat[cat]}</span></>}
          sub={<>{okWeight && <span className="block font-semibold">{t.fatMass}: {kg((weight * fat) / 100)} · {t.leanMass}: {kg(weight * (1 - fat / 100))}</span>}{t.fatSub}</>} />}
        {w && <Stat testId="whtr" label={t.whtr} value={<>{w.ratio.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: 2 })} <span className="text-base">{t.whtrLevel[w.level]}</span></>}
          sub={<>{t.whtrSub(len(height / 2))}{waistOverLimit(sex, waist) && <span className="mt-1 block font-semibold">{t.over(len(WAIST_LIMIT[sex]))}</span>}</>} />}
      </div>

      {fat !== null && (
        <section className="space-y-2">
          <SectionTitle>{t.bands}</SectionTitle>
          <ul data-testid="bands" className="divide-y-2 divide-border border-2 border-border text-sm">
            {FAT_CATEGORIES.map((c, i) => (
              <li key={c} className={`flex justify-between gap-2 px-3 py-2 ${c === cat ? 'bg-lime-200 font-bold text-black dark:bg-lime-900/40 dark:text-white' : ''}`}>
                <span>{t.cat[c]}{c === cat && ` (${t.you})`}</span>
                <span className="tabular-nums">{i === 0 ? `${t.below} ${limits[1]}%` : i === limits.length - 1 ? `${limits[i]}% ${t.above}` : `${limits[i]}–${limits[i + 1] - 1}%`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ranges && ideal && (
        <section className="space-y-3">
          <SectionTitle>{t.ideal}</SectionTitle>
          <ul data-testid="ranges" className="divide-y-2 divide-border border-2 border-border text-sm">
            {(['who', 'kemenkes', 'asia'] as BmiSet[]).map(k => (
              <li key={k} data-set={k} className="grid gap-x-3 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                <span>{t.sets[k]}</span>
                <span className="font-bold tabular-nums sm:text-right">{kg(ranges[k].min)} – {kg(ranges[k].max)}</span>
                {bmi !== null && <span className="text-xs text-muted-foreground sm:col-span-2">{t.yours} {num(bmi, lang)}: {t.band[bmiBand(bmi, BANDS[k])]}</span>}
              </li>
            ))}
          </ul>
          <SectionTitle>{t.formulas}</SectionTitle>
          <ul data-testid="formulas" className="divide-y-2 divide-border border-2 border-border text-sm">
            {(['broca', 'devine', 'robinson'] as const).map(k => (
              <li key={k} className="flex justify-between gap-3 px-3 py-2"><span>{t.formula[k]}</span><span className={ideal[k] === null ? 'text-right text-xs text-muted-foreground' : 'shrink-0 font-bold tabular-nums'}>{ideal[k] === null ? t.none : kg(ideal[k]!)}</span></li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">{t.formulaNote}</p>
        </section>
      )}

      <Caution testId="caution">{t.caution}</Caution>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a href={localizePath('/tools/bmi-calculator', lang)} className="font-bold underline">{t.bmi}</a>
        <a href={localizePath('/tools/tdee-calculator', lang)} className="font-bold underline">{t.tdee}</a>
      </p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'Hodgdon & Beckett, Naval Health Research Center 1984 (US Navy)' },
        { name: 'NICE NG246 (waist-to-height ratio)', url: 'https://www.nice.org.uk/guidance/ng246/chapter/Identifying-and-assessing-overweight-obesity-and-central-adiposity' },
        { name: 'Permenkes 41/2014, Pedoman Gizi Seimbang', url: 'https://peraturan.bpk.go.id/Download/109856/Permenkes%20Nomor%2041%20Tahun%202014.pdf' },
        { name: 'KMK HK.01.07/MENKES/2015/2023', url: 'https://renbut.kemkes.go.id/regulasi/Buku%20KMK%20No%202015%20tahun%202023%20tentang%20Petunjuk%20Teknis%20ILP.pdf' },
      ]} />
    </div>
  );
}
