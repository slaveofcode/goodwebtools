import { useEffect, useMemo, useState } from 'react';
import { rupiah } from '@/tools/calculators/money.lib';
import { formatDecimal } from '@/tools/calculators/decimal.lib';
import { todayIso } from '@/tools/documents/doc-common.lib';
import { calcSeverance, lawFor, pkwtCompensation, pkwtMonths, reasonsFor, severanceTax, tenure, type Law } from '@/tools/calculators/pesangon.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { CheckInput, DateInput, Notice, Result, Row, Section, SelectInput, Sources, Tabs } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Estimate what an employee in Indonesia receives when a job ends: severance (uang pesangon), long-service pay (UPMK), unused leave and other rights, or the compensation at the end of a fixed-term contract (PKWT). Everything is calculated in your browser.',
  law: 'New rules: UU 27/2026 on labour protection replaced the old labour law on 28 October 2026. The lowest severance multiplier is now 1×, no longer 0.5×. For a job that ended before that date this page uses PP 35/2021.',
  mode: 'What do you want to calculate?', permanent: 'Permanent employee', contract: 'Contract (PKWT)',
  wage: 'Monthly wage (base + fixed allowances)', wageHint: 'Leave out bonuses, overtime and attendance-based allowances.',
  start: 'First day of work', end: 'Last day of work', lastPkwt: 'Last day of the contract',
  how: 'Length of service', byDate: 'From dates', byYears: 'Type the years', years: 'Full years of service', months: 'Months of the contract',
  rule: 'Rules to use', reason: 'Why did the job end?', y: 'years', m: 'months', d: 'days', tenure: 'Length of service', badDate: 'Fill in both dates. The last day must come after the first.',
  rights: 'Rights that must also be paid', leave: 'Unused annual leave (days)', divisor: 'One day of leave is worth', div25: 'Wage ÷ 25 (6-day week)', div21: 'Wage ÷ 21 (5-day week)',
  travel: 'Travel home for you and your family', other: 'Other rights in the contract', pisah: 'Separation money (uang pisah)',
  pisahNew: 'If the company has no rule for it, the law sets at least one month of wage.', pisahOld: 'The amount is in the work agreement or company regulation.',
  total: 'Estimated total before tax', net: 'Estimated after tax', up: 'Severance (uang pesangon)', upmk: 'Long-service pay (UPMK)', leaveRow: 'Unused leave', monthsOf: '{n} months × {x}',
  tax: 'PPh 21 on severance (estimate)', taxHint: 'Final tax: 0% up to Rp50 million, 5% up to Rp100 million, 15% up to Rp500 million, 25% above, when it is paid within two calendar years (PP 68/2009, PMK 16/2010).',
  article: 'Article', unclear: 'UU 27/2026 does not list efficiency as a reason for termination, and we found no official guidance on it yet. The amount below uses 1× and 1×, as PP 35/2021 Article 43 (2) did, for reference only. Ask your local labour office (Disnaker) or a union.',
  small: 'Micro and small businesses may agree on another amount with the worker (UU 27/2026 Article 250). A better company regulation or collective agreement comes first. This is an estimate, not legal advice.',
  pkwtTotal: 'Contract compensation', pkwtSub: '{m} months ÷ 12 × one month of wage', pkwtNone: 'Compensation is owed from one full month of service.',
  pkwtLaw: 'Basis: UU 27/2026 Article 88, with the formula of PP 35/2021 Articles 15–16, which stays valid until a new government regulation is issued. Each extension is paid when it ends. Before tax.',
  sources: 'Read in December 2026:',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Perkirakan hak karyawan saat hubungan kerja berakhir: uang pesangon, uang penghargaan masa kerja (UPMK), sisa cuti dan hak lain, atau uang kompensasi saat kontrak PKWT selesai. Semua dihitung di browser Anda.',
    law: 'Aturan baru: UU 27/2026 tentang Pelindungan Ketenagakerjaan menggantikan UU lama sejak 28 Oktober 2026. Pengali pesangon paling rendah kini 1 kali, bukan lagi 0,5 kali. Untuk PHK sebelum tanggal itu, halaman ini memakai PP 35/2021.',
    mode: 'Mau menghitung apa?', permanent: 'Karyawan tetap (PKWTT)', contract: 'Karyawan kontrak (PKWT)',
    wage: 'Upah sebulan (pokok + tunjangan tetap)', wageHint: 'Jangan masukkan bonus, lembur, dan tunjangan yang tergantung kehadiran.',
    start: 'Hari pertama kerja', end: 'Hari terakhir kerja', lastPkwt: 'Hari terakhir kontrak',
    how: 'Masa kerja', byDate: 'Dari tanggal', byYears: 'Isi jumlah tahun', years: 'Masa kerja (tahun penuh)', months: 'Lama kontrak (bulan)',
    rule: 'Aturan yang dipakai', reason: 'Alasan berakhirnya hubungan kerja', y: 'tahun', m: 'bulan', d: 'hari', tenure: 'Masa kerja', badDate: 'Isi kedua tanggal. Hari terakhir harus setelah hari pertama.',
    rights: 'Hak lain yang juga harus dibayar', leave: 'Sisa cuti tahunan (hari)', divisor: 'Nilai satu hari cuti', div25: 'Upah ÷ 25 (6 hari kerja)', div21: 'Upah ÷ 21 (5 hari kerja)',
    travel: 'Ongkos pulang pekerja dan keluarga', other: 'Hak lain dalam perjanjian kerja', pisah: 'Uang pisah',
    pisahNew: 'Jika perusahaan tidak mengaturnya, undang-undang menetapkan paling sedikit satu bulan upah.', pisahOld: 'Besarannya diatur di perjanjian kerja, peraturan perusahaan, atau PKB.',
    total: 'Perkiraan total sebelum pajak', net: 'Perkiraan setelah pajak', up: 'Uang pesangon', upmk: 'Uang penghargaan masa kerja (UPMK)', leaveRow: 'Sisa cuti', monthsOf: '{n} bulan × {x}',
    tax: 'PPh 21 atas pesangon (perkiraan)', taxHint: 'Pajak final: 0% sampai Rp50 juta, 5% sampai Rp100 juta, 15% sampai Rp500 juta, 25% di atasnya, jika dibayar dalam dua tahun kalender (PP 68/2009, PMK 16/2010).',
    article: 'Pasal', unclear: 'UU 27/2026 tidak mencantumkan efisiensi sebagai alasan PHK, dan kami belum menemukan panduan resminya. Angka di bawah memakai 1 kali dan 1 kali seperti PP 35/2021 Pasal 43 ayat (2), hanya sebagai rujukan. Tanyakan ke Disnaker setempat atau serikat pekerja.',
    small: 'Usaha mikro dan kecil dapat menyepakati besaran lain dengan pekerja (UU 27/2026 Pasal 250). Peraturan perusahaan atau PKB yang lebih baik didahulukan. Ini perkiraan, bukan nasihat hukum.',
    pkwtTotal: 'Uang kompensasi PKWT', pkwtSub: '{m} bulan ÷ 12 × upah sebulan', pkwtNone: 'Uang kompensasi berlaku mulai masa kerja satu bulan penuh.',
    pkwtLaw: 'Dasar: UU 27/2026 Pasal 88, dengan rumus PP 35/2021 Pasal 15–16 yang tetap berlaku sampai ada peraturan pemerintah baru. Setiap perpanjangan dibayar saat masa itu selesai. Sebelum pajak.',
    sources: 'Dibaca pada Desember 2026:',
  },
};

const REASONS: Record<Lang, Record<string, string>> = {
  en: {
    efficiency: 'Efficiency / cost cutting', 'efficiency-loss': 'Efficiency because of losses', 'efficiency-prevent': 'Efficiency to prevent losses',
    'closure-loss': 'Company closed after two years of losses', 'closure-owner': 'Owner closed the company for good', 'closure-noloss': 'Company closed without losses',
    bankrupt: 'Debt suspension (PKPU) or bankruptcy', 'debt-noloss': 'Debt suspension (PKPU) without losses', 'force-majeure': 'Force majeure', 'force-close': 'Force majeure, company closed', 'force-open': 'Force majeure, company still open',
    merger: 'Merger, split or takeover', 'merger-worker': 'Merger or takeover, worker does not want to continue', 'merger-employer': 'Merger or takeover, employer does not take the worker', 'takeover-terms': 'Takeover changed the terms, worker declined',
    retirement: 'Retirement age', illness: 'Ill or disabled for more than 12 months', death: 'Death (paid to the heirs)', 'employer-fault': 'Worker asked for it because of the employer’s conduct',
    warnings: 'Violation after warning letters 1, 2 and 3', urgent: 'Urgent (serious) violation', resign: 'Resigned', absent: 'Absent 5 days in a row without news', 'employer-cleared': 'Employer cleared by the labour court',
    'detained-loss': 'Detained 6 months, company suffered loss', 'detained-noloss': 'Detained 6 months, no loss to the company',
  },
  id: {
    efficiency: 'Efisiensi', 'efficiency-loss': 'Efisiensi karena perusahaan rugi', 'efficiency-prevent': 'Efisiensi untuk mencegah kerugian',
    'closure-loss': 'Perusahaan tutup karena rugi 2 tahun', 'closure-owner': 'Pemilik menutup perusahaan secara permanen', 'closure-noloss': 'Perusahaan tutup bukan karena rugi',
    bankrupt: 'PKPU atau pailit', 'debt-noloss': 'PKPU bukan karena rugi', 'force-majeure': 'Keadaan memaksa (kahar)', 'force-close': 'Keadaan memaksa, perusahaan tutup', 'force-open': 'Keadaan memaksa, perusahaan tidak tutup',
    merger: 'Penggabungan, pemisahan, atau pengambilalihan', 'merger-worker': 'Merger/akuisisi, pekerja tidak bersedia lanjut', 'merger-employer': 'Merger/akuisisi, pemberi kerja tidak menerima pekerja', 'takeover-terms': 'Akuisisi mengubah syarat kerja, pekerja menolak',
    retirement: 'Memasuki usia pensiun', illness: 'Sakit atau disabilitas lebih dari 12 bulan', death: 'Meninggal dunia (untuk ahli waris)', 'employer-fault': 'Pekerja mengajukan karena perbuatan pemberi kerja',
    warnings: 'Pelanggaran setelah SP 1, 2, dan 3', urgent: 'Pelanggaran bersifat mendesak', resign: 'Mengundurkan diri (resign)', absent: 'Mangkir 5 hari berturut-turut', 'employer-cleared': 'Pemberi kerja dinyatakan tidak bersalah oleh PHI',
    'detained-loss': 'Ditahan 6 bulan, perusahaan dirugikan', 'detained-noloss': 'Ditahan 6 bulan, perusahaan tidak dirugikan',
  },
};

const LINKS: [string, string][] = [
  ['UU 27/2026', 'https://jdih.kemnaker.go.id/asset/data_puu/2026uu027.pdf'],
  ['PP 35/2021', 'https://peraturan.go.id/files3/pp-no-35-tahun-2021_asli.pdf'],
  ['PP 68/2009', 'https://jdih.kemenkeu.go.id/dok/pp-68-tahun-2009'],
];

export default function PesangonCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en, names = REASONS[lang] ?? REASONS.en;
  const [mode, setMode] = useState<'permanent' | 'contract'>('permanent');
  const [wage, setWage] = useState(6_000_000);
  const [how, setHow] = useState<'dates' | 'years'>('dates');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  // Set after mount: the page is built ahead of time, so "today" on the server is the build date.
  useEffect(() => setEnd(v => v || todayIso()), []);
  const [years, setYears] = useState(0);
  const [months, setMonths] = useState(12);
  const [pickedLaw, setPickedLaw] = useState<Law | null>(null);
  const [reasonId, setReasonId] = useState('closure-loss');
  const [leaveDays, setLeaveDays] = useState(0);
  const [divisor, setDivisor] = useState<'25' | '21'>('25');
  const [travel, setTravel] = useState(0);
  const [other, setOther] = useState(0);
  const [pisah, setPisah] = useState<number | null>(null);
  const [withTax, setWithTax] = useState(true);

  const law = pickedLaw ?? (how === 'dates' && end ? lawFor(end) : 'uu27');
  const reasons = reasonsFor(law);
  const reason = reasons.find(r => r.id === reasonId) ?? reasons[0];
  const served = how === 'dates' ? tenure(start, end) : { years, months: 0, days: 0 };
  // UU 27/2026 Pasal 233 (2): one month when the company set nothing; PP 35/2021 names no minimum.
  const pisahValue = pisah ?? (law === 'uu27' ? wage : 0);
  const servedYears = served?.years;
  const r = useMemo(() => (servedYears !== undefined ? calcSeverance({
    wage, years: servedYears, law, reason: reason.id, leaveDays, leaveDivisor: Number(divisor), travel, other, uangPisah: pisahValue,
  }) : null), [wage, servedYears, law, reason.id, leaveDays, divisor, travel, other, pisahValue]);
  const tax = r && withTax ? severanceTax(r.total) : 0;
  const x = (n: number) => `${formatDecimal(n, lang)}×`;
  const pkMonths = how === 'dates' ? pkwtMonths(start, end) : months;
  const pk = pkMonths === null ? null : pkwtCompensation(wage, pkMonths);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Notice testId="law-note">{t.law}</Notice>
      <Tabs label={t.mode} value={mode} onChange={setMode} options={[{ value: 'permanent', label: t.permanent }, { value: 'contract', label: t.contract }]} />

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahNumber label={t.wage} value={wage} onChange={setWage} hint={t.wageHint} />
        <SelectInput label={t.how} value={how} onChange={setHow} options={[{ value: 'dates', label: t.byDate }, { value: 'years', label: mode === 'contract' ? t.months : t.byYears }]} />
        {how === 'dates' ? <>
          <DateInput label={t.start} value={start} onChange={setStart} />
          <DateInput label={mode === 'contract' ? t.lastPkwt : t.end} value={end} onChange={setEnd} />
        </> : mode === 'contract'
          ? <DecimalInput label={t.months} value={months} onChange={v => setMonths(Math.min(600, v))} lang={lang} />
          : <DecimalInput label={t.years} value={years} onChange={v => setYears(Math.min(70, Math.floor(v)))} lang={lang} />}
        {mode === 'permanent' && <>
          <SelectInput label={t.rule} value={law} onChange={v => setPickedLaw(v)} testId="law"
            options={[{ value: 'uu27', label: 'UU 27/2026 (≥ 28-10-2026)' }, { value: 'pp35', label: 'PP 35/2021 (< 28-10-2026)' }]} />
          <SelectInput label={t.reason} value={reason.id} onChange={setReasonId} testId="reason" options={reasons.map(q => ({ value: q.id, label: names[q.id] }))} />
        </>}
      </div>

      {mode === 'permanent' && (
        <Section title={t.rights}>
          <div className="grid gap-3 sm:grid-cols-2">
            <DecimalInput label={t.leave} value={leaveDays} onChange={v => setLeaveDays(Math.min(365, v))} lang={lang} />
            <SelectInput label={t.divisor} value={divisor} onChange={setDivisor} options={[{ value: '25', label: t.div25 }, { value: '21', label: t.div21 }]} />
            <RupiahNumber label={t.travel} value={travel} onChange={setTravel} />
            <RupiahNumber label={t.other} value={other} onChange={setOther} />
            {reason.uangPisah && <RupiahNumber label={t.pisah} value={pisahValue} onChange={setPisah} hint={law === 'uu27' ? t.pisahNew : t.pisahOld} />}
          </div>
          <CheckInput label={t.tax} checked={withTax} onChange={setWithTax} />
        </Section>
      )}

      {how === 'dates' && !(mode === 'permanent' ? served : pkMonths !== null) && <p className="text-sm font-semibold" data-testid="need-dates">{t.badDate}</p>}

      {mode === 'permanent' && r && served && (
        <section className="space-y-3" data-testid="result">
          {reason.unclear && <Notice testId="unclear">{t.unclear}</Notice>}
          <Result label={t.total} value={rupiah(r.total)} testId="total"
            sub={<>{t.tenure}: {served.years} {t.y}{how === 'dates' && ` ${served.months} ${t.m} ${served.days} ${t.d}`} · {law === 'uu27' ? 'UU 27/2026' : 'PP 35/2021'} {t.article} {reason.article}</>} />
          <dl className="space-y-2 border-2 border-border p-3">
            <Row k={t.up} v={rupiah(r.up)} sub={t.monthsOf.replace('{n}', String(r.upMonths)).replace('{x}', x(reason.up))} />
            <Row k={t.upmk} v={rupiah(r.upmk)} sub={t.monthsOf.replace('{n}', String(r.upmkMonths)).replace('{x}', x(reason.upmk))} />
            {r.leave > 0 && <Row k={t.leaveRow} v={rupiah(r.leave)} />}
            {r.travel > 0 && <Row k={t.travel} v={rupiah(r.travel)} />}
            {r.other > 0 && <Row k={t.other} v={rupiah(r.other)} />}
            {reason.uangPisah && <Row k={t.pisah} v={rupiah(r.uangPisah)} />}
            <div className="border-t-2 border-border pt-2"><Row strong k={t.total} v={rupiah(r.total)} /></div>
            {withTax && <><Row k={t.tax} v={rupiah(-tax)} muted sub={t.taxHint} /><Row strong k={t.net} v={rupiah(r.total - tax)} /></>}
          </dl>
          <p className="text-xs text-muted-foreground">{t.small}</p>
        </section>
      )}

      {mode === 'contract' && pk !== null && pkMonths !== null && (
        <section className="space-y-3">
          <Result label={t.pkwtTotal} value={rupiah(pk)} testId="pkwt" sub={pk || pkMonths >= 1 ? t.pkwtSub.replace('{m}', formatDecimal(Math.round(pkMonths * 100) / 100, lang)) : t.pkwtNone} />
          <p className="text-xs text-muted-foreground">{t.pkwtLaw}</p>
        </section>
      )}
      <Sources label={t.sources} items={LINKS} />
    </div>
  );
}
