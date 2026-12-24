import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { RupiahInput } from './RupiahInput';
import { parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { parsePercent } from '@/tools/calculators/discount.lib';
import { calcLoan, type LoanMethod, type RatePer } from '@/tools/calculators/loan.lib';
import { localizePath, type Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Work out the monthly instalment of a personal, motorbike or car loan with flat or annuity (effective) interest, see the total interest and the full schedule, and compare the two methods. Runs in your browser.',
    amount: 'Loan amount or price', dp: 'Down payment % (optional)', admin: 'Admin / provision fee (optional)',
    tenor: 'Tenor (months)', rate: 'Interest rate %', per: 'Rate is per', perMonth: 'month', perYear: 'year',
    method: 'Interest method', flat: 'Flat', annuity: 'Annuity (effective)',
    flatHint: 'Interest on the original amount every month — same instalment, same interest.',
    annuityHint: 'Interest on the remaining balance — same instalment, interest shrinks over time.',
    monthly: 'Monthly instalment', loan: 'Loan', dpRow: 'Down payment', totalInterest: 'Total interest', totalPaid: 'Total instalments',
    totalCost: 'Total cost (DP + fee + instalments)',
    compare: 'Flat vs annuity',
    compareText: (flatM: string, annM: string, diff: string, eff: string, flatR: string) =>
      `At the same ${flatR}% a year, a flat loan costs ${flatM} a month and an annuity loan ${annM} — the flat loan charges ${diff} more interest in total. A flat ${flatR}% is really about ${eff}% a year on the balance you still owe, so compare offers by their effective rate.`,
    showSchedule: 'Show instalment schedule', hideSchedule: 'Hide schedule',
    month: 'Month', interestCol: 'Interest', principalCol: 'Principal', instalmentCol: 'Instalment', balance: 'Balance',
    kpr: 'Buying a home? The', kprLink: 'KPR / Mortgage Calculator', kprEnd: 'handles long home-loan tenors.',
    note: 'An estimate: lenders may round, add insurance or charge a different fee. Check the offer letter.',
  },
  id: {
    intro: 'Hitung cicilan bulanan pinjaman (KTA, kredit motor, atau mobil) dengan bunga flat atau anuitas (efektif), lihat total bunga dan tabel angsuran lengkap, lalu bandingkan kedua metode. Berjalan di browser Anda.',
    amount: 'Jumlah pinjaman atau harga', dp: 'Uang muka / DP % (opsional)', admin: 'Biaya admin / provisi (opsional)',
    tenor: 'Tenor (bulan)', rate: 'Suku bunga %', per: 'Bunga per', perMonth: 'bulan', perYear: 'tahun',
    method: 'Metode bunga', flat: 'Flat', annuity: 'Anuitas (efektif)',
    flatHint: 'Bunga dihitung dari pokok awal setiap bulan — cicilan dan bunga sama terus.',
    annuityHint: 'Bunga dihitung dari sisa pokok — cicilan sama, bunganya makin kecil.',
    monthly: 'Cicilan per bulan', loan: 'Pokok pinjaman', dpRow: 'Uang muka', totalInterest: 'Total bunga', totalPaid: 'Total cicilan',
    totalCost: 'Total biaya (DP + admin + cicilan)',
    compare: 'Flat vs anuitas',
    compareText: (flatM: string, annM: string, diff: string, eff: string, flatR: string) =>
      `Dengan bunga yang sama ${flatR}% per tahun, cicilan flat ${flatM} per bulan dan cicilan anuitas ${annM} — total bunga flat ${diff} lebih besar. Bunga flat ${flatR}% sebenarnya setara sekitar ${eff}% per tahun dari sisa pinjaman, jadi bandingkan penawaran dari bunga efektifnya.`,
    showSchedule: 'Tampilkan tabel angsuran', hideSchedule: 'Sembunyikan tabel',
    month: 'Bulan', interestCol: 'Bunga', principalCol: 'Pokok', instalmentCol: 'Cicilan', balance: 'Sisa',
    kpr: 'Mau beli rumah? Gunakan', kprLink: 'Kalkulator KPR', kprEnd: 'untuk tenor KPR yang panjang.',
    note: 'Perkiraan: pemberi pinjaman bisa membulatkan, menambah asuransi, atau memakai biaya lain. Cek surat penawarannya.',
  },
};

export default function LoanCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [amount, setAmount] = useState('20.000.000');
  const [dp, setDp] = useState('');
  const [admin, setAdmin] = useState('');
  const [months, setMonths] = useState('12');
  const [rate, setRate] = useState('1');
  const [per, setPer] = useState<RatePer>('month');
  const [method, setMethod] = useState<LoanMethod>('flat');
  const [showSchedule, setShowSchedule] = useState(false);

  const r = useMemo(() => calcLoan({
    amount: parseRupiah(amount), dpPct: parsePercent(dp), adminFee: parseRupiah(admin),
    months: Number(months) || 0, rate: parsePercent(rate), ratePer: per, method,
  }), [amount, dp, admin, months, rate, per, method]);

  const nf = (v: number) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en', { maximumFractionDigits: 2 });
  const input = 'w-full border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const select = 'w-full border-2 border-border bg-background px-2 py-2 text-sm';
  const has = r.schedule.length > 0;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahInput label={t.amount} value={amount} onChange={setAmount} testId="amount" />
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-tenor`} className="block font-semibold">{t.tenor}</label>
          <input id={`${uid}-tenor`} value={months} onChange={e => setMonths(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} />
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-rate`} className="block font-semibold">{t.rate}</label>
          <input id={`${uid}-rate`} value={rate} onChange={e => setRate(e.target.value)} inputMode="decimal" className={input} />
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-per`} className="block font-semibold">{t.per}</label>
          <select id={`${uid}-per`} value={per} onChange={e => setPer(e.target.value as RatePer)} className={select}>
            <option value="month">{t.perMonth}</option>
            <option value="year">{t.perYear}</option>
          </select>
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-dp`} className="block font-semibold">{t.dp}</label>
          <input id={`${uid}-dp`} value={dp} onChange={e => setDp(e.target.value)} inputMode="decimal" className={input} />
          {r.dp > 0 && <span className="block text-xs text-muted-foreground">{t.dpRow}: {rupiah(r.dp)}</span>}
        </div>
        <RupiahInput label={t.admin} value={admin} onChange={setAdmin} />
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">{t.method}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {(['flat', 'annuity'] as const).map(m => (
            <label key={m} className={`flex cursor-pointer items-start gap-2 border-2 border-border p-3 text-sm ${method === m ? 'bg-lime-100 dark:bg-lime-900/40' : ''}`}>
              <input type="radio" name={`${uid}-method`} checked={method === m} onChange={() => setMethod(m)} className="mt-0.5 h-4 w-4 accent-accent" />
              <span><span className="block font-bold">{m === 'flat' ? t.flat : t.annuity}</span>
                <span className="block text-xs text-muted-foreground">{m === 'flat' ? t.flatHint : t.annuityHint}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
        <div className="text-xs font-bold uppercase tracking-wide">{t.monthly}</div>
        <div data-testid="monthly" className="text-3xl font-black tabular-nums sm:text-4xl">{rupiah(r.monthly)}</div>
        <div className="mt-1 text-xs opacity-80">{t.loan}: {rupiah(r.principal)}</div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="border-2 border-border p-3 text-center">
          <div data-testid="total-interest" className="text-lg font-black tabular-nums">{rupiah(r.totalInterest)}</div>
          <div className="text-xs text-muted-foreground">{t.totalInterest}</div>
        </div>
        <div className="border-2 border-border p-3 text-center">
          <div data-testid="total-paid" className="text-lg font-black tabular-nums">{rupiah(r.totalPaid)}</div>
          <div className="text-xs text-muted-foreground">{t.totalPaid}</div>
        </div>
        {(r.dp > 0 || r.adminFee > 0) && (
          <div className="col-span-2 border-2 border-border p-3 text-center">
            <div data-testid="total-cost" className="text-lg font-black tabular-nums">{rupiah(r.totalCost)}</div>
            <div className="text-xs text-muted-foreground">{t.totalCost}</div>
          </div>
        )}
      </div>

      {has && r.annualRate > 0 && (
        <section className="space-y-1 border-2 border-border p-3">
          <h3 className="text-sm font-bold">{t.compare}</h3>
          <p data-testid="compare" className="text-sm">
            {t.compareText(rupiah(r.compare.flat.monthly), rupiah(r.compare.annuity.monthly),
              rupiah(r.compare.flat.totalInterest - r.compare.annuity.totalInterest), nf(r.compare.flatEffectiveRate), nf(r.annualRate))}
          </p>
        </section>
      )}

      {has && (
        <Button variant="secondary" onClick={() => setShowSchedule(s => !s)}>{showSchedule ? t.hideSchedule : t.showSchedule}</Button>
      )}
      {showSchedule && has && (
        <div className="max-h-96 overflow-auto border-2 border-border">
          <table className="w-full text-right text-xs tabular-nums" data-testid="schedule">
            <thead className="sticky top-0 bg-muted">
              <tr><th className="p-2 text-left">{t.month}</th><th className="p-2">{t.instalmentCol}</th><th className="p-2">{t.interestCol}</th><th className="p-2">{t.principalCol}</th><th className="p-2">{t.balance}</th></tr>
            </thead>
            <tbody>
              {r.schedule.map(row => (
                <tr key={row.month} className="border-t border-border">
                  <td className="p-2 text-left">{row.month}</td>
                  <td className="p-2">{rupiah(row.interest + row.principal)}</td>
                  <td className="p-2">{rupiah(row.interest)}</td>
                  <td className="p-2">{rupiah(row.principal)}</td>
                  <td className="p-2">{rupiah(row.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-sm">{t.kpr} <a href={localizePath('/tools/kpr-calculator', lang)} className="font-bold underline">{t.kprLink}</a> {t.kprEnd}</p>
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
