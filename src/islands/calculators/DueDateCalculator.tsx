import { useEffect, useState } from 'react';
import {
  checkDating, dayZero, dueDate, gestation, milestones, redate, CYCLE_MIN, CYCLE_MAX, type Dating, type DatingMethod, type MilestoneId,
} from '@/tools/calculators/pregnancy.lib';
import { addDays, daysBetween } from '@/tools/calculators/datedur.lib';
import { Alert } from '@/components/ui/Alert';
import { localizePath, type Lang } from '@/i18n/config';
import { Caution, Choice, Field, SectionTitle, Sources, Stat, fieldClass, longDate, useToday } from './HealthUi';

type Labels = Record<MilestoneId, [string, string]>;

const EN = {
  intro: 'Find your estimated due date and how far along you are today. Start from your last period, the conception date, an IVF transfer or an ultrasound. Nothing you enter leaves your device or is saved.',
  how: 'Work it out from',
  method: { lmp: 'Last period', conception: 'Conception', ivf: 'IVF transfer', ultrasound: 'Ultrasound' } as Record<DatingMethod, string>,
  date: { lmp: 'First day of your last period', conception: 'Date of conception', ivf: 'Transfer date', ultrasound: 'Date of the scan' } as Record<DatingMethod, string>,
  cycle: 'Usual cycle length (days)', cycleHint: 'From the first day of one period to the first day of the next. 28 is average.',
  embryo: 'Embryo age at transfer', day: (n: number) => `Day ${n}`,
  scan: 'Age measured in the scan', weeks: 'Weeks', days: 'Days',
  compare: 'First day of your last period (optional)', compareHint: 'Fill this in to see whether the scan changes your due date.',
  errors: {
    date: 'Choose a date to see your due date.', range: 'This date is too far away. Check the year.',
    cycle: `Cycle length must be between ${CYCLE_MIN} and ${CYCLE_MAX} days.`, scan: 'Enter the weeks (4 to 42) and days (0 to 6) written on your scan.',
  },
  due: 'Estimated due date', dueSub: 'Only about 1 baby in 20 arrives on this exact day. Two weeks either side is common.',
  today: 'Today', age: (w: number, d: number) => `${w} weeks ${d} ${d === 1 ? 'day' : 'days'}`, trimester: (n: number) => ['First', 'Second', 'Third'][n - 1] + ' trimester',
  left: 'Time left', leftDays: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`, leftWeeks: (n: string) => `about ${n} weeks`,
  over: (n: number) => `${n} ${n === 1 ? 'day' : 'days'} past`, overSub: 'Past the due date. Stay in contact with your midwife or doctor.',
  before: 'Day zero is still ahead', beforeSub: 'This is a plan, not a pregnancy yet.', past: 'This pregnancy is over by now', pastSub: 'More than 44 weeks have passed.',
  progress: 'Progress to 40 weeks', conceived: 'Likely conception', window: 'Usual birth window (37 to 42 weeks)',
  timeline: 'Your dates', when: 'When', week: 'Week', what: 'What', state: { past: 'Passed', now: 'Now', next: '' },
  keep: (g: number, l: number) => `Your period date and the scan differ by ${g} ${g === 1 ? 'day' : 'days'}. Up to ${l} days is within the ACOG limit at this stage, so the due date from your last period normally stays:`,
  swap: (g: number, l: number) => `Your period date and the scan differ by ${g} days, more than the ${l} days ACOG allows at this stage. The due date from the scan is normally used:`,
  anc: 'In Indonesia, the Ministry of Health asks for at least 6 check-ups: 1 up to week 12, 2 between weeks 12 and 24, and 3 after week 24.',
  caution: 'This is an estimate, not medical advice. Your midwife or doctor sets the official due date, usually with an early ultrasound. Get help straight away for bleeding, strong pain, a bad headache, or if your baby moves less.',
  cycleLink: 'Trying to conceive? See your fertile days', miles: {
    test: ['Period is late', 'A home pregnancy test is usually reliable from here'],
    heartbeat: ['Heartbeat often visible', 'On an early scan, around 6 to 7 weeks'],
    dating: ['Dating scan', 'The most accurate time to confirm the due date'],
    second: ['Second trimester starts', ''],
    anatomy: ['Anatomy scan', 'Checks how the baby is growing'],
    glucose: ['Diabetes screening', 'Usual window for the glucose test'],
    third: ['Third trimester starts', ''],
    earlyTerm: ['Early term', 'Before this, a birth is preterm'],
    fullTerm: ['Full term', ''],
    due: ['Due date', ''],
    lateTerm: ['Late term', 'Extra checks are common'],
    postTerm: ['Post-term', 'Birth is usually planned before this'],
  } as Labels,
};
const ID: typeof EN = {
  intro: 'Cari hari perkiraan lahir (HPL) dan usia kehamilan Anda hari ini. Mulai dari haid terakhir, tanggal pembuahan, transfer embrio bayi tabung, atau USG. Data Anda tidak dikirim dan tidak disimpan.',
  how: 'Hitung dari',
  method: { lmp: 'Haid terakhir', conception: 'Pembuahan', ivf: 'Bayi tabung (IVF)', ultrasound: 'USG' },
  date: { lmp: 'Hari pertama haid terakhir (HPHT)', conception: 'Tanggal pembuahan', ivf: 'Tanggal transfer embrio', ultrasound: 'Tanggal USG' },
  cycle: 'Panjang siklus haid (hari)', cycleHint: 'Dari hari pertama haid sampai hari pertama haid berikutnya. Rata-rata 28 hari.',
  embryo: 'Usia embrio saat transfer', day: n => `Hari ke-${n}`,
  scan: 'Usia kehamilan menurut USG', weeks: 'Minggu', days: 'Hari',
  compare: 'Hari pertama haid terakhir (opsional)', compareHint: 'Isi untuk melihat apakah hasil USG mengubah HPL Anda.',
  errors: {
    date: 'Pilih tanggal untuk melihat HPL.', range: 'Tanggal ini terlalu jauh. Periksa tahunnya.',
    cycle: `Panjang siklus harus antara ${CYCLE_MIN} dan ${CYCLE_MAX} hari.`, scan: 'Isi minggu (4 sampai 42) dan hari (0 sampai 6) sesuai hasil USG.',
  },
  due: 'Hari perkiraan lahir (HPL)', dueSub: 'Hanya sekitar 1 dari 20 bayi lahir tepat di tanggal ini. Maju atau mundur dua minggu itu wajar.',
  today: 'Hari ini', age: (w, d) => `${w} minggu ${d} hari`, trimester: n => `Trimester ${n}`,
  left: 'Sisa waktu', leftDays: n => `${n} hari`, leftWeeks: n => `sekitar ${n} minggu`,
  over: n => `Lewat ${n} hari`, overSub: 'Sudah melewati HPL. Tetap hubungi bidan atau dokter Anda.',
  before: 'Hari pertama belum tiba', beforeSub: 'Ini baru rencana, belum kehamilan.', past: 'Kehamilan ini sudah selesai', pastSub: 'Sudah lewat lebih dari 44 minggu.',
  progress: 'Perjalanan menuju 40 minggu', conceived: 'Perkiraan pembuahan', window: 'Rentang lahir umum (37 sampai 42 minggu)',
  timeline: 'Tanggal penting Anda', when: 'Kapan', week: 'Minggu', what: 'Peristiwa', state: { past: 'Lewat', now: 'Sekarang', next: '' },
  keep: (g, l) => `HPHT dan USG berbeda ${g} hari. Selisih sampai ${l} hari masih dalam batas ACOG pada usia ini, jadi biasanya HPL dari haid terakhir tetap dipakai:`,
  swap: (g, l) => `HPHT dan USG berbeda ${g} hari, lebih dari batas ${l} hari menurut ACOG pada usia ini. Biasanya HPL dari USG yang dipakai:`,
  anc: 'Kementerian Kesehatan menganjurkan minimal 6 kali periksa kehamilan (ANC): 1 kali sampai minggu ke-12, 2 kali antara minggu ke-12 dan ke-24, dan 3 kali setelah minggu ke-24.',
  caution: 'Ini perkiraan, bukan nasihat medis. HPL resmi ditentukan bidan atau dokter, biasanya dengan USG awal. Segera cari pertolongan jika ada perdarahan, nyeri hebat, sakit kepala berat, atau gerakan bayi berkurang.',
  cycleLink: 'Sedang program hamil? Lihat masa subur Anda', miles: {
    test: ['Haid terlambat', 'Test pack umumnya sudah bisa diandalkan mulai hari ini'],
    heartbeat: ['Detak jantung sering mulai terlihat', 'Pada USG awal, sekitar minggu ke-6 sampai ke-7'],
    dating: ['USG penentuan usia', 'Waktu paling akurat untuk memastikan HPL'],
    second: ['Trimester 2 dimulai', ''],
    anatomy: ['USG anatomi', 'Memeriksa perkembangan organ bayi'],
    glucose: ['Skrining diabetes', 'Waktu umum untuk tes gula darah'],
    third: ['Trimester 3 dimulai', ''],
    earlyTerm: ['Cukup bulan awal', 'Lahir sebelum ini disebut prematur'],
    fullTerm: ['Cukup bulan penuh', ''],
    due: ['HPL', ''],
    lateTerm: ['Lewat HPL satu minggu', 'Biasanya perlu pemeriksaan tambahan'],
    postTerm: ['Lewat bulan', 'Persalinan biasanya direncanakan sebelum ini'],
  },
};

const METHODS: DatingMethod[] = ['lmp', 'conception', 'ivf', 'ultrasound'];
/** Whole numbers only; anything else becomes NaN so it is reported, not guessed. */
const whole = (s: string) => (/^\s*\d{1,3}\s*$/.test(s) ? Number(s) : NaN);

export default function DueDateCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const today = useToday();
  const [method, setMethod] = useState<DatingMethod>('lmp');
  const [date, setDate] = useState('');
  const [cycle, setCycle] = useState('28');
  const [embryoDay, setEmbryoDay] = useState('5');
  const [w, setW] = useState('12');
  const [d, setD] = useState('0');
  const [lmp, setLmp] = useState('');
  // A first example, so the page is not empty.
  useEffect(() => { if (today) setDate(cur => cur || addDays(today, -70)); }, [today]);

  const input: Dating = { method, date, cycle: whole(cycle), embryoDay: Number(embryoDay), scanWeeks: whole(w), scanDays: whole(d) };
  const error = today ? checkDating(input, today) : null;
  const ready = today !== '' && !error;

  const compared = ready && method === 'ultrasound' && lmp && !checkDating({ ...input, method: 'lmp', date: lmp, cycle: 28 }, today) && daysBetween(lmp, date) > 0
    ? redate(daysBetween(lmp, date), input.scanWeeks * 7 + input.scanDays) : null;
  const zero = !ready ? '' : compared?.use === 'lmp' ? lmp : dayZero(input);
  const g = ready ? gestation(zero, today) : null;
  const due = ready ? dueDate(zero) : '';
  const show = (iso: string) => longDate(iso, lang);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <section className="space-y-3">
        <SectionTitle>{t.how}</SectionTitle>
        <Choice label={t.how} value={method} onChange={setMethod} options={METHODS.map(id => ({ id, label: t.method[id] }))} />
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <Field label={t.date[method]}><input type="date" value={date} onChange={e => setDate(e.target.value)} className={fieldClass} /></Field>
          {method === 'lmp' && <Field label={t.cycle} hint={t.cycleHint}><input value={cycle} onChange={e => setCycle(e.target.value)} inputMode="numeric" className={fieldClass} /></Field>}
          {method === 'ivf' && (
            <Field label={t.embryo}>
              <select value={embryoDay} onChange={e => setEmbryoDay(e.target.value)} className={fieldClass}>
                {[2, 3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{t.day(n)}</option>)}
              </select>
            </Field>
          )}
          {method === 'ultrasound' && (
            <fieldset className="min-w-0 space-y-1 text-sm">
              <legend className="font-semibold">{t.scan}</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex min-w-0 items-center gap-2"><input value={w} onChange={e => setW(e.target.value)} inputMode="numeric" className={fieldClass} />{t.weeks}</label>
                <label className="flex min-w-0 items-center gap-2"><input value={d} onChange={e => setD(e.target.value)} inputMode="numeric" className={fieldClass} />{t.days}</label>
              </div>
            </fieldset>
          )}
          {method === 'ultrasound' && <Field label={t.compare} hint={t.compareHint}><input type="date" value={lmp} onChange={e => setLmp(e.target.value)} className={fieldClass} /></Field>}
        </div>
        {error && <Alert variant="error">{t.errors[error]}</Alert>}
      </section>

      {g && (
        <>
          {compared && <p data-testid="redate" className="border-2 border-border bg-muted p-3 text-sm">{compared.use === 'scan' ? t.swap(compared.gap, compared.limit) : t.keep(compared.gap, compared.limit)} <strong>{show(due)}</strong></p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat testId="due" strong label={t.due} value={show(due)} sub={t.dueSub} />
            {g.state === 'before' ? <Stat testId="age" label={t.today} value={t.before} sub={t.beforeSub} />
              : g.state === 'past' ? <Stat testId="age" label={t.today} value={t.past} sub={t.pastSub} />
                : <Stat testId="age" label={t.today} value={t.age(g.weeks, g.days)} sub={t.trimester(g.trimester)} />}
            {(g.state === 'ongoing' || g.state === 'overdue') && (
              g.left >= 0 ? <Stat testId="left" label={t.left} value={t.leftDays(g.left)} sub={t.leftWeeks(String(Math.round(g.left / 7)))} />
                : <Stat testId="left" label={t.left} value={t.over(-g.left)} sub={t.overSub} />
            )}
          </div>
          {(g.state === 'ongoing' || g.state === 'overdue') && (
            <div role="progressbar" aria-label={t.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(g.percent)} className="relative h-5 border-2 border-border bg-muted">
              <div className="h-full bg-accent" style={{ width: `${g.percent}%` }} />
              {[35, 70].map(p => <span key={p} className="absolute inset-y-0 border-l-2 border-border" style={{ left: `${p}%` }} />)}
            </div>
          )}
          <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
            <dt className="font-semibold">{t.conceived}</dt><dd>{show(addDays(zero, 14))}</dd>
            <dt className="font-semibold">{t.window}</dt><dd>{show(addDays(zero, 259))} – {show(addDays(zero, 294))}</dd>
          </dl>

          <section className="space-y-2">
            <SectionTitle>{t.timeline}</SectionTitle>
            <ol data-testid="timeline" className="divide-y-2 divide-border border-2 border-border text-sm">
              {milestones(zero, today).map(m => (
                <li key={m.id} data-milestone={m.id} className={`grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 p-2.5 sm:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)] ${m.state === 'past' ? 'text-muted-foreground' : ''} ${m.state === 'now' ? 'bg-lime-200 text-black dark:bg-lime-900/40 dark:text-white' : ''}`}>
                  <span className="font-bold tabular-nums" aria-label={`${t.week} ${m.week}${m.toWeek ? `–${m.toWeek}` : ''}`}>{m.week}{m.toWeek ? `–${m.toWeek}` : ''}</span>
                  <span className="min-w-0"><strong className="block">{t.miles[m.id][0]}{t.state[m.state] && <span className="ml-2 text-xs font-bold uppercase">({t.state[m.state]})</span>}</strong>{t.miles[m.id][1] && <span className="block text-xs">{t.miles[m.id][1]}</span>}</span>
                  <span className="col-start-2 min-w-0 tabular-nums sm:col-start-3 sm:text-right">{show(m.from)}{m.to ? ` – ${show(m.to)}` : ''}</span>
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">{t.anc}</p>
          </section>
        </>
      )}

      <Caution testId="caution">{t.caution}</Caution>
      <p className="text-sm"><a href={localizePath('/tools/ovulation-calculator', lang)} className="font-bold underline">{t.cycleLink}</a></p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'ACOG Committee Opinion 700, Methods for Estimating the Due Date', url: 'https://www.acog.org/clinical/clinical-guidance/committee-opinion/articles/2017/05/methods-for-estimating-the-due-date' },
        { name: 'NHS, 12-week scan', url: 'https://www.nhs.uk/pregnancy/your-pregnancy-care/12-week-scan/' },
        { name: 'NHS, 20-week scan', url: 'https://www.nhs.uk/pregnancy/your-pregnancy-care/20-week-scan/' },
        { name: 'Kemenkes, KMK HK.01.07/MENKES/2015/2023 (ANC)', url: 'https://renbut.kemkes.go.id/regulasi/Buku%20KMK%20No%202015%20tahun%202023%20tentang%20Petunjuk%20Teknis%20ILP.pdf' },
      ]} />
    </div>
  );
}
