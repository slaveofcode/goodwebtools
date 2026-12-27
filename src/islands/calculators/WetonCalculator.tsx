import { useState } from 'react';
import { formatTanggal, todayIso } from '@/tools/documents/doc-common.lib';
import { WEEKDAYS } from '@/tools/calculators/hijri.lib';
import { match, nextWetons, selamatan, wetonOf, type Category, type WetonInfo } from '@/tools/calculators/neptu.lib';
import { CheckInput, DateInput, Result, Section, Sources, Tabs } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Find the Javanese weton and neptu of any date, add the neptu of two people the way old primbon books do, see when a weton comes round again, and count the selamatan days after a death. Everything runs in your browser.',
  mode: 'What do you want to do?', one: 'My weton', two: 'Two people', death: 'Selamatan days',
  birth: 'Date of birth', a: 'First person’s date of birth', b: 'Second person’s date of birth', died: 'Date of death', sunset: 'It happened after sunset (Maghrib)', sunsetHint: 'In Javanese counting a new day starts at sunset, so the weton is that of the next day.',
  weton: 'Weton', neptu: 'Neptu {t}: {d} {x} + {p} {y}', sum: 'Combined neptu', next: 'Next days with this weton', nextHint: 'A weton comes back every 35 days.', bad: 'Choose a date.', badTwo: 'Choose both dates.',
  by8: 'Count of eight (remainder after ÷ 8)', by9: 'Table that repeats every nine', differ: 'Published primbon tables do not agree, so both common counts are shown. They give a different answer for many totals.', culture: 'This is Javanese cultural heritage, not science or advice. It says nothing certain about two people, and no one should end a relationship over it.',
  day: 'Day {n}', dayOne: 'Day of death', selHint: 'The day of death counts as day 1, so day 40 is 39 days later. Families, villages and calendars can differ by a day.', faith: 'A selamatan is a custom. Views on it differ among scholars and families.', sources: 'Tables compared:',
  tableTitle: 'Neptu table', dayCol: 'Day', pasCol: 'Pasaran',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Cek weton dan neptu dari tanggal apa pun, jumlahkan neptu dua orang seperti di buku primbon, lihat kapan weton Anda datang lagi, dan hitung hari selamatan orang meninggal. Semua berjalan di browser Anda.',
    mode: 'Mau melakukan apa?', one: 'Weton saya', two: 'Dua orang', death: 'Hari selamatan',
    birth: 'Tanggal lahir', a: 'Tanggal lahir orang pertama', b: 'Tanggal lahir orang kedua', died: 'Tanggal meninggal', sunset: 'Terjadi setelah Magrib', sunsetHint: 'Dalam hitungan Jawa hari baru mulai saat matahari terbenam, jadi wetonnya ikut hari berikutnya.',
    weton: 'Weton', neptu: 'Neptu {t}: {d} {x} + {p} {y}', sum: 'Jumlah neptu', next: 'Hari dengan weton ini berikutnya', nextHint: 'Weton berulang setiap 35 hari.', bad: 'Pilih tanggal.', badTwo: 'Pilih kedua tanggal.',
    by8: 'Hitungan delapan (sisa bagi 8)', by9: 'Tabel yang berulang setiap sembilan', differ: 'Tabel primbon yang beredar tidak sama, jadi kedua hitungan yang umum ditampilkan. Untuk banyak jumlah neptu hasilnya berbeda.', culture: 'Ini warisan budaya Jawa, bukan ilmu pasti atau nasihat. Hasilnya tidak memastikan apa pun tentang dua orang, dan jangan dijadikan alasan mengakhiri hubungan.',
    day: 'Hari ke-{n}', dayOne: 'Hari meninggal', selHint: 'Hari meninggal dihitung sebagai hari ke-1, jadi hari ke-40 adalah 39 hari kemudian. Keluarga, daerah, dan kalender bisa berbeda satu hari.', faith: 'Selamatan adalah tradisi. Pandangan ulama dan keluarga tentangnya berbeda-beda.', sources: 'Tabel yang dibandingkan:',
    tableTitle: 'Tabel neptu', dayCol: 'Hari', pasCol: 'Pasaran',
  },
};
const CATS: Record<Lang, Record<Category, [string, string]>> = {
  en: {
    pegat: ['Pegat', 'said to face trials that can pull a couple apart'], ratu: ['Ratu', 'said to live in harmony and be respected'], jodoh: ['Jodoh', 'said to suit each other and accept each other’s faults'], topo: ['Topo', 'said to struggle at first and be happy later'],
    tinari: ['Tinari', 'said to find happiness and a living easily'], padu: ['Padu', 'said to argue often'], sujanan: ['Sujanan', 'said to face jealousy or unfaithfulness'], pesthi: ['Pesthi', 'said to have a calm and lasting home'],
  },
  id: {
    pegat: ['Pegat', 'konon menghadapi cobaan yang bisa memisahkan'], ratu: ['Ratu', 'konon rukun dan dihormati'], jodoh: ['Jodoh', 'konon cocok dan saling menerima kekurangan'], topo: ['Topo', 'konon berat di awal, bahagia di kemudian hari'],
    tinari: ['Tinari', 'konon bahagia dan mudah rezeki'], padu: ['Padu', 'konon sering bertengkar'], sujanan: ['Sujanan', 'konon diuji rasa cemburu atau perselingkuhan'], pesthi: ['Pesthi', 'konon rumah tangganya tenteram dan awet'],
  },
};
const SELAMATAN: Record<number, string> = { 3: 'Nelung dina', 7: 'Mitung dina', 40: 'Matang puluh', 100: 'Nyatus', 1000: 'Nyewu' };
const DAY_NEPTU = [5, 4, 3, 7, 8, 6, 9];
const PASARAN: [string, number][] = [['Legi', 5], ['Pahing', 9], ['Pon', 7], ['Wage', 4], ['Kliwon', 8]];

export default function WetonCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en, cats = CATS[lang] ?? CATS.en, days = WEEKDAYS[lang] ?? WEEKDAYS.en;
  const [mode, setMode] = useState<'one' | 'two' | 'death'>('one');
  const [birth, setBirth] = useState('');
  const [other, setOther] = useState('');
  const [died, setDied] = useState('');
  const [sunset, setSunset] = useState(false);
  const [today] = useState(() => todayIso());
  const a = wetonOf(birth), b = wetonOf(other);
  const label = (w: WetonInfo) => `${days[w.weekday]} ${w.pasaran}`;
  const detail = (w: WetonInfo) => t.neptu.replace('{t}', String(w.total)).replace('{d}', days[w.weekday]).replace('{x}', String(w.dayNeptu)).replace('{p}', w.pasaran).replace('{y}', String(w.pasaranNeptu));
  const both = a && b ? { sum: a.total + b.total, ...match(a.total + b.total) } : null;
  const list = selamatan(died, sunset);
  const dateLine = (iso: string) => { const w = wetonOf(iso)!; return <><span className="font-semibold">{label(w)}</span><span className="tabular-nums">{formatTanggal(iso, lang)}</span></>; };
  const li = 'flex flex-wrap justify-between gap-x-3 border-b border-border py-1.5 text-sm last:border-0';

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Tabs label={t.mode} value={mode} onChange={setMode} options={[{ value: 'one', label: t.one }, { value: 'two', label: t.two }, { value: 'death', label: t.death }]} />

      {mode === 'one' && <>
        <DateInput label={t.birth} value={birth} onChange={setBirth} />
        <CheckNote hint={t.sunsetHint} />
        {a ? <>
          <Result testId="weton" label={t.weton} value={label(a)} sub={detail(a)} />
          <Section title={t.next}><p className="text-sm text-muted-foreground">{t.nextHint}</p>
            <ul className="border-2 border-border px-3 py-1" data-testid="next">{nextWetons(birth, today, 6).map(d => <li key={d} className={li}>{dateLine(d)}</li>)}</ul></Section>
        </> : <p className="text-sm font-semibold">{t.bad}</p>}
      </>}

      {mode === 'two' && <>
        <div className="grid gap-3 sm:grid-cols-2"><DateInput label={t.a} value={birth} onChange={setBirth} /><DateInput label={t.b} value={other} onChange={setOther} /></div>
        {a && b && both ? <>
          <Result testId="sum" label={t.sum} value={both.sum} sub={<>{label(a)} ({a.total}) + {label(b)} ({b.total})</>} />
          <div className="grid gap-3 sm:grid-cols-2">
            {([['by8', t.by8, both.by8], ['by9', t.by9, both.by9]] as [string, string, Category][]).map(([k, title, c]) => (
              <div key={k} data-testid={k} className="border-2 border-border p-3"><p className="text-xs font-semibold text-muted-foreground">{title}</p><p className="text-xl font-black">{cats[c][0]}</p><p className="text-sm">{cats[c][1]}</p></div>
            ))}
          </div>
          <p className="text-sm">{t.differ}</p>
        </> : <p className="text-sm font-semibold">{t.badTwo}</p>}
        <p data-testid="culture" className="border-2 border-border bg-yellow-300 p-3 text-sm font-medium text-black">{t.culture}</p>
        <Sources label={t.sources} items={[['detikJateng', 'https://www.detik.com/jateng/budaya/d-6522064/hitungan-weton-jawa-untuk-pernikahan-tata-cara-makna-contoh-dan-ramalan'], ['Medcom', 'https://www.medcom.id/gaya/family/8kozqArb-weton-jodoh-perhitungan-pernikahan-jawa']]} />
      </>}

      {mode === 'death' && <>
        <DateInput label={t.died} value={died} onChange={setDied} />
        <CheckInput label={t.sunset} checked={sunset} onChange={setSunset} />
        <CheckNote hint={t.sunsetHint} />
        {list.length ? <ul className="border-2 border-border px-3 py-1" data-testid="selamatan">
          {list.map(x => <li key={x.day} className={li}><span className="w-full font-bold">{x.day === 1 ? t.dayOne : `${t.day.replace('{n}', String(x.day))} · ${SELAMATAN[x.day]}`}</span>{dateLine(x.date)}</li>)}
        </ul> : <p className="text-sm font-semibold">{t.bad}</p>}
        <p className="text-sm">{t.selHint}</p>
        <p className="text-xs text-muted-foreground">{t.faith}</p>
        <Sources label={t.sources} items={[['detikJateng', 'https://www.detik.com/jateng/budaya/d-8041779/cara-menghitung-1000-hari-orang-meninggal-menurut-jawa-dan-tradisinya']]} />
      </>}

      <details className="border-2 border-border p-3 text-sm"><summary className="cursor-pointer font-semibold">{t.tableTitle}</summary>
        <div className="mt-2 grid grid-cols-2 gap-4">
          <ul><li className="font-bold">{t.dayCol}</li>{days.map((d, i) => <li key={d} className="flex justify-between"><span>{d}</span><span className="tabular-nums">{DAY_NEPTU[i]}</span></li>)}</ul>
          <ul><li className="font-bold">{t.pasCol}</li>{PASARAN.map(([p, n]) => <li key={p} className="flex justify-between"><span>{p}</span><span className="tabular-nums">{n}</span></li>)}</ul>
        </div>
      </details>
    </div>
  );
}

const CheckNote = ({ hint }: { hint: string }) => <p className="text-xs text-muted-foreground">{hint}</p>;
