import { useEffect, useState } from 'react';
import { AGE_GROUPS, bedtimes, formatClock, parseClock, rate, wakeTimes, type AgeId } from '@/tools/calculators/sleep.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { Alert } from '@/components/ui/Alert';
import { Choice, Field, SectionTitle, Sources, fieldClass, num } from './HealthUi';

type Mode = 'wake' | 'bed' | 'now';

const EN = {
  intro: 'Find a bedtime or wake-up time that lets you finish whole sleep cycles, so the alarm is less likely to catch you in deep sleep.',
  mode: 'What do you know?', modes: { wake: 'I must wake up at', bed: 'I go to bed at', now: 'I go to bed now' } as Record<Mode, string>,
  wakeAt: 'Wake-up time', bedAt: 'Bedtime', age: 'Age', latency: 'Minutes to fall asleep', cycle: 'Length of one cycle (minutes)', cycleHint: '90 is a common average. Real cycles run from about 70 to 120 minutes and change through the night.', more: 'Advanced',
  bad: 'Choose a time first.', goBed: 'Go to bed at', wakeUp: 'Set your alarm for', nowIs: (x: string) => `It is ${x} now.`,
  hours: (h: string) => `${h} hours asleep`, cycles: (n: number) => `${n} cycles`, shift: { '-1': 'the day before', 0: '', 1: 'next day' } as Record<string, string>,
  rate: { good: 'Recommended', short: 'Too short', long: 'Longer than needed' },
  young: 'Children under 6 have shorter cycles and naps, so counting 90-minute cycles does not work for them. Aim for the total hours instead:', perDay: (a: number, b: number) => `${a} to ${b} hours in 24 hours`, naps: 'naps included',
  table: 'Recommended sleep by age', ages: { newborn: '0 to 3 months', infant: '4 to 12 months', toddler: '1 to 2 years', preschool: '3 to 5 years', school: '6 to 12 years', teen: '13 to 18 years', adult: '19 to 64 years', older: '65 and older' } as Record<AgeId, string>,
  nap: 'For a daytime nap, 10 to 20 minutes keeps you out of deep sleep. Nap before mid-afternoon so you still sleep at night.',
  note: 'Total sleep matters more than hitting an exact cycle. This is a planning aid, not medical advice. See a doctor if you sleep badly for weeks, snore loudly with pauses in breathing, or stay sleepy during the day.',
  alarm: 'Set a timer or alarm', noise: 'Play calm noise to fall asleep',
};
const ID: typeof EN = {
  intro: 'Cari jam tidur atau jam bangun yang pas dengan siklus tidur penuh, supaya alarm tidak membangunkan Anda saat tidur nyenyak.',
  mode: 'Apa yang sudah Anda tentukan?', modes: { wake: 'Harus bangun jam', bed: 'Tidur jam', now: 'Tidur sekarang' },
  wakeAt: 'Jam bangun', bedAt: 'Jam tidur', age: 'Usia', latency: 'Menit sampai tertidur', cycle: 'Lama satu siklus (menit)', cycleHint: '90 menit adalah rata-rata umum. Siklus sebenarnya sekitar 70 sampai 120 menit dan berubah sepanjang malam.', more: 'Lanjutan',
  bad: 'Pilih jamnya dulu.', goBed: 'Tidurlah pukul', wakeUp: 'Pasang alarm pukul', nowIs: x => `Sekarang pukul ${x}.`,
  hours: h => `Tidur ${h} jam`, cycles: n => `${n} siklus`, shift: { '-1': 'sehari sebelumnya', 0: '', 1: 'besok' },
  rate: { good: 'Dianjurkan', short: 'Terlalu singkat', long: 'Lebih dari cukup' },
  young: 'Anak di bawah 6 tahun punya siklus lebih pendek dan masih tidur siang, jadi hitungan siklus 90 menit tidak cocok. Utamakan total jam tidurnya:', perDay: (a, b) => `${a} sampai ${b} jam dalam 24 jam`, naps: 'termasuk tidur siang',
  table: 'Lama tidur yang dianjurkan menurut usia', ages: { newborn: '0 sampai 3 bulan', infant: '4 sampai 12 bulan', toddler: '1 sampai 2 tahun', preschool: '3 sampai 5 tahun', school: '6 sampai 12 tahun', teen: '13 sampai 18 tahun', adult: '19 sampai 64 tahun', older: '65 tahun ke atas' },
  nap: 'Untuk tidur siang, 10 sampai 20 menit cukup agar tidak masuk ke tidur nyenyak. Lakukan sebelum sore supaya malamnya tetap bisa tidur.',
  note: 'Total jam tidur lebih penting daripada tepat di ujung siklus. Ini bantuan untuk merencanakan, bukan nasihat medis. Periksa ke dokter jika sulit tidur berminggu-minggu, mendengkur keras dengan jeda napas, atau tetap mengantuk di siang hari.',
  alarm: 'Pasang timer atau alarm', noise: 'Putar suara tenang untuk tidur',
};

const YOUNG: AgeId[] = ['newborn', 'infant', 'toddler', 'preschool'];

export default function SleepCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = lang === 'id' ? ID : EN;
  const [mode, setMode] = useState<Mode>('wake');
  const [wake, setWake] = useState('06:00');
  const [bed, setBed] = useState('22:00');
  const [age, setAge] = useState<AgeId>('adult');
  const [latency, setLatency] = useState('15');
  const [cycle, setCycle] = useState('90');
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (mode !== 'now') return;
    const tick = () => { const d = new Date(); setNow(d.getHours() * 60 + d.getMinutes()); };
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [mode]);

  const clock = (m: number) => {
    if (lang === 'id') return formatClock(m, '.');
    const h = Math.floor(m / 60);
    return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  const group = AGE_GROUPS.find(g => g.id === age)!;
  const from = mode === 'now' ? now : parseClock(mode === 'wake' ? wake : bed);
  const options = from === null ? [] : mode === 'wake' ? bedtimes(from, Number(latency), Number(cycle)) : wakeTimes(from, Number(latency), Number(cycle));
  // Best choices first, the short nights last.
  const order = { good: 0, long: 1, short: 2 };
  const rated = options.map(o => ({ ...o, rate: rate(o.sleep, group) })).sort((a, b) => order[a.rate] - order[b.rate] || b.cycles - a.cycles);
  const young = YOUNG.includes(age);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <section className="space-y-3">
        <Choice label={t.mode} value={mode} onChange={setMode} options={(['wake', 'bed', 'now'] as Mode[]).map(id => ({ id, label: t.modes[id] }))} />
        <div className="grid items-start gap-3 sm:grid-cols-2">
          {mode === 'wake' && <Field label={t.wakeAt}><input type="time" value={wake} onChange={e => setWake(e.target.value)} className={`${fieldClass} text-lg font-bold`} /></Field>}
          {mode === 'bed' && <Field label={t.bedAt}><input type="time" value={bed} onChange={e => setBed(e.target.value)} className={`${fieldClass} text-lg font-bold`} /></Field>}
          {mode === 'now' && <p data-testid="now" className="self-center text-lg font-bold tabular-nums">{now !== null && t.nowIs(clock(now))}</p>}
          <Field label={t.age}><select value={age} onChange={e => setAge(e.target.value as AgeId)} className={fieldClass}>{AGE_GROUPS.map(g => <option key={g.id} value={g.id}>{t.ages[g.id]}</option>)}</select></Field>
        </div>
        {!young && (
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">{t.more}</summary>
            <div className="mt-2 grid items-start gap-3 sm:grid-cols-2">
              <Field label={t.latency}><select value={latency} onChange={e => setLatency(e.target.value)} className={fieldClass}>{[0, 5, 10, 15, 20, 30, 45, 60].map(n => <option key={n}>{n}</option>)}</select></Field>
              <Field label={t.cycle} hint={t.cycleHint}><select value={cycle} onChange={e => setCycle(e.target.value)} className={fieldClass}>{[70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120].map(n => <option key={n}>{n}</option>)}</select></Field>
            </div>
          </details>
        )}
      </section>

      {young ? (
        <p data-testid="young" className="border-2 border-border bg-muted p-4 text-sm">{t.young} <strong>{t.perDay(group.min, group.max)}, {t.naps}.</strong></p>
      ) : from === null ? (mode !== 'now' && <Alert variant="error">{t.bad}</Alert>) : (
        <section className="space-y-2">
          <SectionTitle>{mode === 'wake' ? t.goBed : t.wakeUp}</SectionTitle>
          <ol data-testid="options" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rated.map(o => (
              <li key={o.cycles} data-cycles={o.cycles} className={`border-2 border-border p-4 ${o.rate === 'good' ? 'bg-lime-200 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white' : 'bg-muted'}`}>
                <div className="text-2xl font-black tabular-nums">{clock(o.time)} {t.shift[o.dayShift] && <span className="text-xs font-semibold">{t.shift[o.dayShift]}</span>}</div>
                <div className="text-sm">{t.hours(num(o.sleep / 60, lang))} · {t.cycles(o.cycles)}</div>
                <div className="mt-1 text-xs font-bold uppercase">{t.rate[o.rate]}</div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="space-y-2">
        <SectionTitle>{t.table}</SectionTitle>
        <ul data-testid="ages" className="divide-y-2 divide-border border-2 border-border text-sm">
          {AGE_GROUPS.map(g => (
            <li key={g.id} className={`flex justify-between gap-3 px-3 py-2 ${g.id === age ? 'bg-lime-200 font-bold text-black dark:bg-lime-900/40 dark:text-white' : ''}`}><span>{t.ages[g.id]}</span><span className="tabular-nums">{g.min}–{g.max} {lang === 'id' ? 'jam' : 'hours'}</span></li>
          ))}
        </ul>
      </section>

      <p className="text-sm">{t.nap}</p>
      <p data-testid="note" className="text-sm">{t.note}</p>
      <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <a href={localizePath('/tools/timer-stopwatch', lang)} className="font-bold underline">{t.alarm}</a>
        <a href={localizePath('/tools/white-noise', lang)} className="font-bold underline">{t.noise}</a>
      </p>
      <Sources lang={lang} checked={lang === 'id' ? '27 Desember 2026' : '27 December 2026'} items={[
        { name: 'American Academy of Sleep Medicine 2016 (4 months to 18 years)', url: 'https://aasm.org/resources/pdf/pediatricsleepdurationconsensus.pdf' },
        { name: 'National Sleep Foundation 2015 (newborns, adults, 65+)', url: 'https://pubmed.ncbi.nlm.nih.gov/29073398/' },
        { name: 'Sleep Foundation, Sleep latency (10–20 minutes)', url: 'https://www.sleepfoundation.org/how-sleep-works/sleep-latency' },
      ]} />
    </div>
  );
}
