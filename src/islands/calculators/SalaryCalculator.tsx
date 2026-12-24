import { useId, useMemo, useState } from 'react';
import { RupiahInput } from './RupiahInput';
import { parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { calcSalary, PTKP_STATUSES, JKK_TIERS, BPJS_CAPS, type PtkpStatus } from '@/tools/calculators/salary.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Work out an Indonesian employee’s take-home pay: BPJS deductions, PPh 21 withheld with the monthly TER rates (January–November) and the December reconciliation with the progressive Pasal 17 rates. Everything is calculated in your browser.',
    base: 'Base salary per month', allowance: 'Fixed allowances per month', allowanceHint: 'Allowances paid every month (transport, meal, position…).',
    nonFixed: 'Non-fixed income this month (optional)', nonFixedHint: 'Bonus, overtime or THR paid in the chosen month only.',
    zakat: 'Zakat through the employer per month (optional)',
    status: 'PTKP status', month: 'Month', bpjs: 'BPJS programmes',
    kes: 'BPJS Kesehatan (health)', jht: 'JHT (old-age savings)', jp: 'JP (pension)', jkm: 'JKM (death)', jkk: 'JKK (work accident) risk tier',
    noJkk: 'Not registered',
    statusNames: { 'TK/0': 'TK/0 — single, no dependants', 'TK/1': 'TK/1 — single, 1 dependant', 'TK/2': 'TK/2 — single, 2 dependants', 'TK/3': 'TK/3 — single, 3 dependants', 'K/0': 'K/0 — married, no dependants', 'K/1': 'K/1 — married, 1 dependant', 'K/2': 'K/2 — married, 2 dependants', 'K/3': 'K/3 — married, 3 dependants' } as Record<PtkpStatus, string>,
    takeHome: 'Take-home pay', inMonth: 'in', payslip: 'Payslip', employeeSide: 'Your deductions',
    baseRow: 'Base salary', allowanceRow: 'Fixed allowances', nonFixedRow: 'Non-fixed income',
    kesRow: 'BPJS Kesehatan 1%', jhtRow: 'JHT 2%', jpRow: 'JP 1%', zakatRow: 'Zakat',
    pphRow: 'PPh 21', pphTer: (cat: string, rate: number) => `TER ${cat} ${rate.toLocaleString('en')}% of taxable gross`,
    pphDec: 'December: annual tax − Jan–Nov withholding', refund: 'PPh 21 refund (over-withheld)',
    taxableGross: 'Taxable gross for PPh 21 (incl. employer JKK, JKM, BPJS Kesehatan)',
    employer: 'Paid by the employer (not deducted from you)', employerTotal: 'Total employer contributions', employerCost: 'Total cost to employer',
    kesEr: 'BPJS Kesehatan 4%', jhtEr: 'JHT 3.7%', jpEr: 'JP 2%', jkkEr: 'JKK', jkmEr: 'JKM 0.30%',
    capNote: `Wage caps: BPJS Kesehatan Rp${(BPJS_CAPS.kesehatan).toLocaleString('id-ID')}, JP Rp${BPJS_CAPS.jp.toLocaleString('id-ID')} (from March 2026).`,
    yearTitle: 'Year view', yearNote: 'Assumes the same fixed pay every month of the year, with the non-fixed income only in the chosen month.',
    monthCol: 'Month', grossCol: 'Taxable gross', terCol: 'TER', pphCol: 'PPh 21',
    decTitle: 'December reconciliation (Pasal 17)',
    annualGross: 'Gross income for the year', biayaJabatan: 'Job expense (5%, max Rp6,000,000)', pension: 'Your JHT + JP for the year',
    zakatYear: 'Zakat for the year', neto: 'Net income', ptkp: 'Non-taxable income (PTKP)', pkp: 'Taxable income (PKP, rounded down)',
    layer: (r: number) => `${r}% layer`, annualTax: 'PPh 21 for the year', withheld: 'Withheld January–November', december: 'December PPh 21',
    source: 'Rates: TER from PP 58/2023, rules from PMK 168/2023, Pasal 17 from UU HPP; BPJS rates and caps as of December 2026. An estimate, not tax advice.',
  },
  id: {
    intro: 'Hitung gaji bersih (take home pay) karyawan: potongan BPJS, PPh 21 yang dipotong dengan tarif efektif rata-rata (TER) bulanan untuk Januari–November, dan penghitungan ulang Desember dengan tarif progresif Pasal 17. Semua dihitung di browser Anda.',
    base: 'Gaji pokok per bulan', allowance: 'Tunjangan tetap per bulan', allowanceHint: 'Tunjangan yang dibayar setiap bulan (transport, makan, jabatan…).',
    nonFixed: 'Penghasilan tidak tetap bulan ini (opsional)', nonFixedHint: 'Bonus, lembur, atau THR yang dibayar hanya di bulan yang dipilih.',
    zakat: 'Zakat lewat pemberi kerja per bulan (opsional)',
    status: 'Status PTKP', month: 'Bulan', bpjs: 'Program BPJS',
    kes: 'BPJS Kesehatan', jht: 'JHT (Jaminan Hari Tua)', jp: 'JP (Jaminan Pensiun)', jkm: 'JKM (Jaminan Kematian)', jkk: 'Tingkat risiko JKK (Jaminan Kecelakaan Kerja)',
    noJkk: 'Tidak didaftarkan',
    statusNames: { 'TK/0': 'TK/0 — lajang, tanpa tanggungan', 'TK/1': 'TK/1 — lajang, 1 tanggungan', 'TK/2': 'TK/2 — lajang, 2 tanggungan', 'TK/3': 'TK/3 — lajang, 3 tanggungan', 'K/0': 'K/0 — kawin, tanpa tanggungan', 'K/1': 'K/1 — kawin, 1 tanggungan', 'K/2': 'K/2 — kawin, 2 tanggungan', 'K/3': 'K/3 — kawin, 3 tanggungan' } as Record<PtkpStatus, string>,
    takeHome: 'Gaji bersih (take home pay)', inMonth: 'bulan', payslip: 'Slip gaji', employeeSide: 'Potongan Anda',
    baseRow: 'Gaji pokok', allowanceRow: 'Tunjangan tetap', nonFixedRow: 'Penghasilan tidak tetap',
    kesRow: 'BPJS Kesehatan 1%', jhtRow: 'JHT 2%', jpRow: 'JP 1%', zakatRow: 'Zakat',
    pphRow: 'PPh 21', pphTer: (cat: string, rate: number) => `TER ${cat} ${rate.toLocaleString('id')}% dari penghasilan bruto`,
    pphDec: 'Desember: pajak setahun − potongan Jan–Nov', refund: 'Pengembalian PPh 21 (lebih potong)',
    taxableGross: 'Penghasilan bruto PPh 21 (termasuk JKK, JKM, BPJS Kesehatan dari pemberi kerja)',
    employer: 'Dibayar pemberi kerja (tidak memotong gaji Anda)', employerTotal: 'Total iuran pemberi kerja', employerCost: 'Total biaya pemberi kerja',
    kesEr: 'BPJS Kesehatan 4%', jhtEr: 'JHT 3,7%', jpEr: 'JP 2%', jkkEr: 'JKK', jkmEr: 'JKM 0,30%',
    capNote: `Batas upah: BPJS Kesehatan Rp${(BPJS_CAPS.kesehatan).toLocaleString('id-ID')}, JP Rp${BPJS_CAPS.jp.toLocaleString('id-ID')} (mulai Maret 2026).`,
    yearTitle: 'Tampilan setahun', yearNote: 'Diasumsikan gaji tetap sama setiap bulan, dan penghasilan tidak tetap hanya di bulan yang dipilih.',
    monthCol: 'Bulan', grossCol: 'Bruto', terCol: 'TER', pphCol: 'PPh 21',
    decTitle: 'Penghitungan Desember (Pasal 17)',
    annualGross: 'Penghasilan bruto setahun', biayaJabatan: 'Biaya jabatan (5%, maks. Rp6.000.000)', pension: 'Iuran JHT + JP Anda setahun',
    zakatYear: 'Zakat setahun', neto: 'Penghasilan neto', ptkp: 'Penghasilan Tidak Kena Pajak (PTKP)', pkp: 'Penghasilan Kena Pajak (PKP, dibulatkan ke bawah)',
    layer: (r: number) => `Lapisan ${r}%`, annualTax: 'PPh 21 setahun', withheld: 'Sudah dipotong Januari–November', december: 'PPh 21 Desember',
    source: 'Tarif: TER dari PP 58/2023, ketentuan dari PMK 168/2023, Pasal 17 dari UU HPP; tarif dan batas upah BPJS per Desember 2026. Hasilnya perkiraan, bukan nasihat pajak.',
  },
};

function Row({ label, value, strong, minus, testId }: { label: string; value: number; strong?: boolean; minus?: boolean; testId?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span data-testid={testId} className={`tabular-nums ${strong ? 'font-bold' : ''}`}>{minus && value > 0 ? '− ' : ''}{rupiah(value)}</span>
    </div>
  );
}

const currentMonth = () => new Date().getMonth() + 1;

export default function SalaryCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [base, setBase] = useState('8.000.000');
  const [allowance, setAllowance] = useState('2.000.000');
  const [nonFixed, setNonFixed] = useState('');
  const [zakat, setZakat] = useState('');
  const [status, setStatus] = useState<PtkpStatus>('TK/0');
  const [month, setMonth] = useState(currentMonth);
  const [kes, setKes] = useState(true);
  const [jht, setJht] = useState(true);
  const [jp, setJp] = useState(true);
  const [jkm, setJkm] = useState(true);
  const [jkk, setJkk] = useState<number | null>(JKK_TIERS[0]);

  const r = useMemo(() => calcSalary({
    base: parseRupiah(base), allowance: parseRupiah(allowance), nonFixed: parseRupiah(nonFixed), zakat: parseRupiah(zakat),
    status, month, kesehatan: kes, jht, jp, jkm, jkk,
  }), [base, allowance, nonFixed, zakat, status, month, kes, jht, jp, jkm, jkk]);

  const monthName = (m: number) => new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', { month: 'long' }).format(new Date(2026, m - 1, 1));
  const pctFmt = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en') + '%';
  const select = 'w-full border-2 border-border bg-background px-2 py-2 text-sm';
  const box = 'h-4 w-4 accent-accent';
  const isDec = month === 12;
  const refund = isDec && r.pph < 0;


  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahInput label={t.base} value={base} onChange={setBase} testId="base" />
        <RupiahInput label={t.allowance} value={allowance} onChange={setAllowance} hint={t.allowanceHint} testId="allowance" />
        <div className="space-y-1 text-sm"><label htmlFor={`${uid}-status`} className="block font-semibold">{t.status}</label>
          <select id={`${uid}-status`} value={status} onChange={e => setStatus(e.target.value as PtkpStatus)} className={select}>
            {PTKP_STATUSES.map(s => <option key={s} value={s}>{t.statusNames[s]}</option>)}
          </select></div>
        <div className="space-y-1 text-sm"><label htmlFor={`${uid}-month`} className="block font-semibold">{t.month}</label>
          <select id={`${uid}-month`} value={month} onChange={e => setMonth(Number(e.target.value))} className={select}>
            {Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{monthName(i + 1)}</option>)}
          </select></div>
        <RupiahInput label={t.nonFixed} value={nonFixed} onChange={setNonFixed} hint={t.nonFixedHint} testId="non-fixed" />
        <RupiahInput label={t.zakat} value={zakat} onChange={setZakat} />
      </div>

      <fieldset className="space-y-2 border-2 border-border p-3">
        <legend className="px-1 text-sm font-semibold">{t.bpjs}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className={box} checked={kes} onChange={e => setKes(e.target.checked)} />{t.kes}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className={box} checked={jht} onChange={e => setJht(e.target.checked)} />{t.jht}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className={box} checked={jp} onChange={e => setJp(e.target.checked)} />{t.jp}</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className={box} checked={jkm} onChange={e => setJkm(e.target.checked)} />{t.jkm}</label>
        </div>
        <div className="space-y-1 text-sm"><label htmlFor={`${uid}-jkk`} className="block font-semibold">{t.jkk}</label>
          <select id={`${uid}-jkk`} value={jkk ?? ''} onChange={e => setJkk(e.target.value === '' ? null : Number(e.target.value))} className={select}>
            <option value="">{t.noJkk}</option>
            {JKK_TIERS.map(v => <option key={v} value={v}>{pctFmt(v)}</option>)}
          </select></div>
        <p className="text-xs text-muted-foreground">{t.capNote}</p>
      </fieldset>

      <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
        <div className="text-xs font-bold uppercase tracking-wide">{t.takeHome} — {t.inMonth} {monthName(month)}</div>
        <div data-testid="take-home" className="text-3xl font-black tabular-nums sm:text-4xl">{rupiah(r.takeHome)}</div>
      </div>

      <section className="space-y-2">
        <h3 className="text-sm font-bold">{t.payslip}</h3>
        <div className="divide-y divide-border border-2 border-border">
          <Row label={t.baseRow} value={parseRupiah(base)} />
          <Row label={t.allowanceRow} value={parseRupiah(allowance)} />
          {parseRupiah(nonFixed) > 0 && <Row label={t.nonFixedRow} value={parseRupiah(nonFixed)} />}
          {kes && <Row label={t.kesRow} value={r.bpjs.employee.kesehatan} minus />}
          {jht && <Row label={t.jhtRow} value={r.bpjs.employee.jht} minus />}
          {jp && <Row label={t.jpRow} value={r.bpjs.employee.jp} minus />}
          {parseRupiah(zakat) > 0 && <Row label={t.zakatRow} value={parseRupiah(zakat)} minus />}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-sm">
            <span className="text-muted-foreground">
              {refund ? t.refund : t.pphRow}
              <span className="block text-xs">{isDec ? t.pphDec : t.pphTer(r.terCategory, r.terRate ?? 0)}</span>
            </span>
            <span data-testid="pph" className="tabular-nums">{refund ? '+ ' + rupiah(-r.pph) : (r.pph > 0 ? '− ' : '') + rupiah(r.pph)}</span>
          </div>
          <Row label={t.takeHome} value={r.takeHome} strong />
        </div>
        <p className="text-xs text-muted-foreground">{t.taxableGross}: <span className="tabular-nums" data-testid="taxable-gross">{rupiah(r.taxableGross)}</span></p>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold">{t.employer}</h3>
        <div className="divide-y divide-border border-2 border-border">
          {kes && <Row label={t.kesEr} value={r.bpjs.employer.kesehatan} />}
          {jht && <Row label={t.jhtEr} value={r.bpjs.employer.jht} />}
          {jp && <Row label={t.jpEr} value={r.bpjs.employer.jp} />}
          {jkk != null && <Row label={`${t.jkkEr} ${pctFmt(jkk)}`} value={r.bpjs.employer.jkk} />}
          {jkm && <Row label={t.jkmEr} value={r.bpjs.employer.jkm} />}
          <Row label={t.employerTotal} value={r.bpjs.employer.total} strong testId="employer-total" />
          <Row label={t.employerCost} value={r.employerCost} />
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-bold">{t.yearTitle}</h3>
        <p className="text-xs text-muted-foreground">{t.yearNote}</p>
        <div className="overflow-x-auto border-2 border-border">
          <table className="w-full text-right text-xs tabular-nums" data-testid="year-table">
            <thead className="bg-muted">
              <tr><th className="p-2 text-left">{t.monthCol}</th><th className="p-2">{t.grossCol}</th><th className="p-2">{t.terCol}</th><th className="p-2">{t.pphCol}</th></tr>
            </thead>
            <tbody>
              {r.year.monthlyGross.map((g, i) => (
                <tr key={i} className={`border-t border-border ${i + 1 === month ? 'bg-lime-100 font-bold dark:bg-lime-900/40' : ''}`}>
                  <td className="p-2 text-left">{monthName(i + 1)}</td>
                  <td className="p-2">{rupiah(g)}</td>
                  <td className="p-2">{i < 11 ? pctFmt(r.year.terRates[i]) : 'Ps. 17'}</td>
                  <td className="p-2">{rupiah(r.year.withheld[i])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h4 className="pt-2 text-sm font-bold">{t.decTitle}</h4>
        <div className="divide-y divide-border border-2 border-border" data-testid="december">
          <Row label={t.annualGross} value={r.year.annual.gross} />
          <Row label={t.biayaJabatan} value={r.year.annual.biayaJabatan} minus />
          {r.year.annual.pension > 0 && <Row label={t.pension} value={r.year.annual.pension} minus />}
          {r.year.annual.zakat > 0 && <Row label={t.zakatYear} value={r.year.annual.zakat} minus />}
          <Row label={t.neto} value={r.year.annual.neto} />
          <Row label={t.ptkp} value={r.year.annual.ptkp} minus />
          <Row label={t.pkp} value={r.year.annual.pkp} />
          {r.year.annual.layers.map(l => <Row key={l.rate} label={`${t.layer(l.rate)} × ${rupiah(l.amount)}`} value={l.tax} />)}
          <Row label={t.annualTax} value={r.year.annual.tax} strong />
          <Row label={t.withheld} value={r.year.withheldJanNov} minus />
          <Row label={t.december} value={r.year.december} strong testId="december-pph" />
        </div>
      </section>

      <p className="text-xs text-muted-foreground">{t.source}</p>
    </div>
  );
}
