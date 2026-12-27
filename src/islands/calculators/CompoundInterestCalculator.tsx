import { useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { checkPlan, deposito, doublingYears, effectiveRate, grow, solveGoal, DEPOSIT_TAX, MAX_MONEY, MAX_RATE, type GoalKind, type GrowthRow, type Plan, type PlanError } from '@/tools/calculators/compound.lib';
import { formatRupiahInput, parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { formatMath } from '@/tools/calculators/mathnum.lib';
import { downloadService } from '@/services/download';
import type { Lang } from '@/i18n/config';
import { DecimalInput } from './DecimalInput';
import { RupiahInput } from './RupiahInput';
import { GrowthChart } from './GrowthChart';
import { ResultBox, TabBar, selectCls } from './MathParts';

const TR = {
  en: {
    intro: 'See how savings or an investment could grow with monthly deposits, work out what a goal needs, or calculate an Indonesian time deposit after tax.',
    mode: 'What to work out', tabs: { grow: 'Growth', goal: 'Reach a goal', deposito: 'Time deposit (deposito)' }, currency: 'Currency',
    initial: 'Starting amount', monthly: 'Deposit every month', rate: 'Return per year', years: 'Years', freq: 'Compounded', freqs: { 1: 'Once a year', 2: 'Twice a year', 4: 'Every 3 months', 12: 'Every month', 365: 'Every day' } as Record<number, string>,
    more: 'More options', start: 'Deposit at the start of the month', raise: 'Raise the deposit each year by', inflation: 'Inflation per year',
    rateNote: 'The return and inflation filled in are examples, not predictions. Use the rate of your own product after its fees and tax.',
    final: (y: string) => `Balance after ${y}`, paid: 'Money you put in', interest: 'Interest earned', real: 'Worth in today’s money', eff: 'Effective rate per year', double: 'Doubling time', never: 'Never', yearUnit: (y: string) => (y === '1' ? '1 year' : `${y} years`), monthUnit: (m: number) => (m === 1 ? '1 month' : `${m} months`), short: (m: number) => (m % 12 === 0 ? `Yr ${m / 12}` : `${m} mo`),
    chart: 'Growth of the balance per year: money paid in and interest', table: 'Year by year', year: 'Year', balance: 'Balance', csv: 'Download CSV', file: 'investment-growth.csv',
    note: 'An estimate with a fixed return. Real investments go up and down and can lose money. Fees and taxes are not included. This is not financial advice.',
    goal: 'Goal', find: 'What do you want to know?', finds: { monthly: 'How much to deposit each month', initial: 'How much to start with', years: 'How long it takes', rate: 'What return I need' } as Record<GoalKind, string>, today: 'The goal is in today’s prices, so raise it with inflation',
    answers: { monthly: 'Deposit each month', initial: 'Start with', years: 'Time needed', rate: 'Return needed per year' } as Record<GoalKind, string>, reached: 'You reach this goal without adding anything.', neverGoal: 'This plan does not reach the goal within 100 years, or would need more than 100% a year. Deposit more or lower the goal.', goalErr: 'Fill in a goal above 0 (at most 1,000 trillion).', goalLater: 'Goal with inflation', firstDeposit: 'In the first year; it rises each year as set below.',
    err: { money: 'Fill in a starting amount or a monthly deposit.', years: 'Fill in a time from 1 month (0.1 years) to 100 years.', rate: 'Percentages can be from 0 to 100.', large: 'This amount is too large.' } as Record<PlanError, string>,
    principal: 'Amount deposited', bankRate: 'Interest per year', tenor: 'Term', rolls: 'Number of terms in a row', aro: 'At the end of each term', aros: { keep: 'Take the interest, renew the principal', add: 'Add the interest to the principal' }, other: 'My savings and deposits at this bank are above the tax-free limit in total', tax: 'Tax on interest', free: 'Tax-free up to a balance of',
    net: 'Interest after tax', gross: 'Interest before tax', taxPaid: 'Tax (withheld by the bank)', end: 'Principal plus interest', netRate: 'Rate after tax', term: 'Term', perTerm: 'Per term', depErr: 'Fill in an amount above 0, percentages from 0 to 100 and 1 to 120 whole terms.',
    taxNote: 'The bank withholds a final income tax of 20% of the interest. Nothing is withheld when the total of your deposits and savings at the bank is not above Rp7.5 million and is not split up (Government Regulation 131/2000, changed by 123/2015; checked December 2026). Change the numbers above if the rule changes.', bankNote: 'An estimate that counts a month as 1/12 of a year. Banks count the actual days, so the amount can differ slightly. Deposits are guaranteed by LPS only up to a maximum amount and interest rate; see lps.go.id for the current limits.',
  },
  id: {
    intro: 'Lihat perkiraan pertumbuhan tabungan atau investasi dengan setoran bulanan, hitung kebutuhan untuk mencapai target, atau hitung bunga deposito setelah pajak.',
    mode: 'Yang ingin dihitung', tabs: { grow: 'Pertumbuhan', goal: 'Capai target', deposito: 'Deposito' }, currency: 'Mata uang',
    initial: 'Modal awal', monthly: 'Setoran tiap bulan', rate: 'Imbal hasil per tahun', years: 'Lama (tahun)', freq: 'Bunga dihitung', freqs: { 1: 'Setahun sekali', 2: 'Dua kali setahun', 4: 'Tiap 3 bulan', 12: 'Tiap bulan', 365: 'Tiap hari' } as Record<number, string>,
    more: 'Pilihan lain', start: 'Setor di awal bulan', raise: 'Setoran naik tiap tahun sebesar', inflation: 'Inflasi per tahun',
    rateNote: 'Imbal hasil dan inflasi yang terisi hanya contoh, bukan ramalan. Pakai angka produk Anda sendiri setelah biaya dan pajaknya.',
    final: (y: string) => `Saldo setelah ${y}`, paid: 'Uang yang disetor', interest: 'Bunga yang didapat', real: 'Nilainya dengan harga hari ini', eff: 'Bunga efektif per tahun', double: 'Waktu menjadi dua kali lipat', never: 'Tidak pernah', yearUnit: (y: string) => `${y} tahun`, monthUnit: (m: number) => `${m} bulan`, short: (m: number) => (m % 12 === 0 ? `Th ${m / 12}` : `${m} bln`),
    chart: 'Pertumbuhan saldo per tahun: uang yang disetor dan bunga', table: 'Rincian per tahun', year: 'Tahun', balance: 'Saldo', csv: 'Unduh CSV', file: 'pertumbuhan-investasi.csv',
    note: 'Perkiraan dengan imbal hasil tetap. Investasi sebenarnya bisa naik turun dan bisa rugi. Biaya dan pajak belum dihitung. Ini bukan nasihat keuangan.',
    goal: 'Target', find: 'Apa yang ingin diketahui?', finds: { monthly: 'Setoran tiap bulan', initial: 'Modal awal yang diperlukan', years: 'Lama waktunya', rate: 'Imbal hasil yang diperlukan' } as Record<GoalKind, string>, today: 'Target memakai harga hari ini, jadi naikkan sesuai inflasi',
    answers: { monthly: 'Setor tiap bulan', initial: 'Mulai dengan', years: 'Waktu yang diperlukan', rate: 'Imbal hasil per tahun yang diperlukan' } as Record<GoalKind, string>, reached: 'Target ini tercapai tanpa menambah apa pun.', neverGoal: 'Rencana ini tidak mencapai target dalam 100 tahun, atau perlu lebih dari 100% per tahun. Tambah setoran atau turunkan targetnya.', goalErr: 'Isi target di atas 0 (paling besar 1.000 triliun).', goalLater: 'Target setelah inflasi', firstDeposit: 'Untuk tahun pertama; naik tiap tahun sesuai pengaturan di bawah.',
    err: { money: 'Isi modal awal atau setoran bulanan.', years: 'Isi lama dari 1 bulan (0,1 tahun) sampai 100 tahun.', rate: 'Persentase bisa dari 0 sampai 100.', large: 'Jumlah ini terlalu besar.' } as Record<PlanError, string>,
    principal: 'Nominal deposito', bankRate: 'Bunga per tahun', tenor: 'Tenor', rolls: 'Berapa kali tenor berturut-turut', aro: 'Saat jatuh tempo', aros: { keep: 'Bunga diambil, pokok diperpanjang', add: 'Bunga ditambahkan ke pokok' }, other: 'Total tabungan dan deposito saya di bank ini di atas batas bebas pajak', tax: 'Pajak bunga', free: 'Bebas pajak sampai saldo',
    net: 'Bunga setelah pajak', gross: 'Bunga sebelum pajak', taxPaid: 'Pajak (dipotong bank)', end: 'Pokok ditambah bunga', netRate: 'Bunga bersih per tahun', term: 'Tenor ke-', perTerm: 'Rincian per tenor', depErr: 'Isi nominal di atas 0, persentase dari 0 sampai 100, dan 1 sampai 120 kali tenor (bilangan bulat).',
    taxNote: 'Bank memotong PPh final 20% dari bunga. Pajak tidak dipotong jika jumlah deposito dan tabungan Anda di bank itu tidak melebihi Rp7,5 juta dan bukan jumlah yang dipecah-pecah (PP 131/2000 yang diubah dengan PP 123/2015; diperiksa Desember 2026). Ubah angka di atas jika aturannya berubah.', bankNote: 'Perkiraan dengan satu bulan dihitung 1/12 tahun. Bank menghitung jumlah hari sebenarnya, jadi hasilnya bisa sedikit berbeda. LPS menjamin simpanan hanya sampai batas jumlah dan bunga tertentu; lihat batas terbaru di lps.go.id.',
  },
};
type Tab = 'grow' | 'goal' | 'deposito';
const CURRENCIES = ['IDR', 'USD', 'EUR', 'GBP', 'SGD', 'MYR', 'AUD', 'JPY'];
const START: Plan = { initial: 10_000_000, monthly: 1_000_000, rate: 6, perYear: 12, years: 10, atStart: false, raise: 0, inflation: 3 };
const DEPOSIT = { principal: 50_000_000, rate: 4, tenor: 3, rolls: 4, compound: false, tax: DEPOSIT_TAX.rate, taxFree: DEPOSIT_TAX.free, other: false };

export default function CompoundInterestCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [tab, setTab] = useState<Tab>('grow');
  const [cur, setCur] = useState('IDR');
  const [p, setP] = useState<Plan>(START);
  const [goal, setGoal] = useState(500_000_000);
  const [find, setFind] = useState<GoalKind>('monthly');
  const [today, setToday] = useState(false);
  const [d, setD] = useState(DEPOSIT);
  const set = (x: Partial<Plan>) => setP(o => ({ ...o, ...x })), dep = (x: Partial<typeof DEPOSIT>) => setD(o => ({ ...o, ...x }));

  const locale = L === 'id' ? 'id-ID' : 'en-US', idr = cur === 'IDR';
  const huge = (n: number) => Math.abs(n) >= 1e18;
  const intl = (n: number, o: Intl.NumberFormatOptions, loc = locale) => new Intl.NumberFormat(loc, o).format(n);
  const money = (n: number) => (huge(n) ? `${cur} ${intl(n, { notation: 'scientific', maximumFractionDigits: 4 })}` : idr ? rupiah(n) : intl(n, { style: 'currency', currency: cur }));
  const short = (n: number) => (huge(n) ? intl(n, { notation: 'scientific', maximumFractionDigits: 1 }) : intl(n, { notation: 'compact', maximumFractionDigits: 1 }));
  const pct = (n: number) => `${formatMath(Number(n.toFixed(2)), L)}%`;
  const span = (months: number) => { const y = Math.floor(months / 12), m = months % 12; return [y && t.yearUnit(String(y)), m && t.monthUnit(m)].filter(Boolean).join(' '); };

  const amount = (label: string, value: number, onChange: (n: number) => void, asIdr = idr) => asIdr
    ? <RupiahInput label={label} value={value ? formatRupiahInput(String(Math.round(value))) : ''} onChange={x => onChange(Math.min(parseRupiah(x), MAX_MONEY * 10))} />
    : <DecimalInput label={label} value={value} onChange={onChange} lang={L} suffix={cur} />;
  const percent = (label: string, value: number, onChange: (n: number) => void) => <DecimalInput label={label} value={value} onChange={onChange} lang={L} suffix="%" />;
  const cells = (list: [string, string, string][]) => <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">{list.map(([id, a, b]) => <div key={id} className="min-w-0 border-2 border-border p-3"><dt className="text-xs text-muted-foreground">{a}</dt><dd data-testid={id} className="break-words text-base font-bold tabular-nums">{b}</dd></div>)}</dl>;

  // A goal fills in its own missing number, then shows the same chart as the growth tab.
  const asked: Plan = tab === 'goal' ? { ...p, ...(find === 'years' ? { years: 1 } : find === 'rate' ? { rate: 0 } : { [find]: 1 }) } : p;
  const problem = checkPlan(asked), goalOk = goal > 0 && goal <= MAX_MONEY;
  const answer = tab === 'goal' && !problem && goalOk ? solveGoal(p, goal, find, today) : null;
  const plan = tab === 'grow' ? p : typeof answer === 'number' ? { ...p, [find]: answer } : null;
  const rows = plan && !problem ? grow(plan) : [], last = rows[rows.length - 1];

  const planErr = problem ? <Alert variant="error">{t.err[problem]}</Alert> : null;
  const csv = () => {
    const n = (x: number) => String(Number(x.toFixed(2)));
    const text = [[t.year, t.paid, t.interest, t.balance, t.real].join(','), ...rows.map(r => [n(r.months / 12), n(r.paid), n(r.interest), n(r.balance), n(r.real)].join(','))].join('\r\n');
    void downloadService.download(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }), t.file);
  };
  const report = last && plan && (
    <>
      {cells([
        ...(tab === 'goal' ? [['final', t.final(span(last.months)), money(last.balance)] as [string, string, string]] : []),
        ['paid', t.paid, money(last.paid)], ['interest', t.interest, money(last.interest)], ['real', t.real, money(last.real)], ['eff', t.eff, pct(effectiveRate(plan.rate, plan.perYear))],
        ['double', t.double, Number.isFinite(doublingYears(plan.rate, plan.perYear)) ? t.yearUnit(formatMath(Number(doublingYears(plan.rate, plan.perYear).toFixed(1)), L)) : t.never],
      ])}
      <GrowthChart rows={rows} label={t.chart} names={{ paid: t.paid, interest: t.interest, balance: t.balance }} money={money} short={short} year={t.short} />
      <details className="border-2 border-border p-3 text-sm">
        <summary className="cursor-pointer font-bold">{t.table}</summary>
        <Table head={[t.year, t.paid, t.interest, t.balance, t.real]} rows={rows.slice(1).map((r: GrowthRow) => [formatMath(Number((r.months / 12).toFixed(2)), L), money(r.paid), money(r.interest), money(r.balance), money(r.real)])} id="yearly" />
      </details>
      <Button variant="secondary" onClick={csv}>{t.csv}</Button>
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </>
  );

  const depOk = d.principal > 0 && d.principal <= MAX_MONEY && [d.rate, d.tax].every(x => x <= MAX_RATE) && Number.isInteger(d.rolls) && d.rolls >= 1 && d.rolls <= 120;
  const r = depOk ? deposito(d) : null;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TabBar label={t.mode} value={tab} onChange={setTab} tabs={(['grow', 'goal', 'deposito'] as const).map(id => ({ id, name: t.tabs[id] }))} />

      {tab !== 'deposito' ? (
        <>
          {tab === 'goal' && (
            <div className="grid items-end gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.find}</span><select value={find} onChange={e => setFind(e.target.value as GoalKind)} className={selectCls}>{(['monthly', 'initial', 'years', 'rate'] as const).map(k => <option key={k} value={k}>{t.finds[k]}</option>)}</select></label>
              {amount(t.goal, goal, setGoal)}
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={today} onChange={e => setToday(e.target.checked)} className="h-4 w-4 shrink-0 accent-accent" />{t.today}</label>
            </div>
          )}
          <div data-testid="plan" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
            {!(tab === 'goal' && find === 'initial') && amount(t.initial, p.initial, x => set({ initial: x }))}
            {!(tab === 'goal' && find === 'monthly') && amount(t.monthly, p.monthly, x => set({ monthly: x }))}
            {!(tab === 'goal' && find === 'rate') && percent(t.rate, p.rate, x => set({ rate: x }))}
            {!(tab === 'goal' && find === 'years') && <DecimalInput label={t.years} value={p.years} onChange={x => set({ years: x })} lang={L} />}
            {percent(t.inflation, p.inflation, x => set({ inflation: x }))}
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.currency}</span><select value={cur} onChange={e => setCur(e.target.value)} className={selectCls}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
          </div>
          <details className="border-2 border-border p-3 text-sm">
            <summary className="cursor-pointer font-bold">{t.more}</summary>
            <div className="mt-3 grid items-end gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.freq}</span><select value={p.perYear} onChange={e => set({ perYear: Number(e.target.value) })} className={selectCls}>{[1, 2, 4, 12, 365].map(k => <option key={k} value={k}>{t.freqs[k]}</option>)}</select></label>
              {percent(t.raise, p.raise, x => set({ raise: x }))}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.atStart} onChange={e => set({ atStart: e.target.checked })} className="h-4 w-4 shrink-0 accent-accent" />{t.start}</label>
            </div>
          </details>
          <p className="text-xs text-muted-foreground">{t.rateNote}</p>
          {planErr}
          {tab === 'grow' && last && <ResultBox title={t.final(span(last.months))}>{money(last.balance)}</ResultBox>}
          {tab === 'goal' && !problem && !goalOk && <Alert variant="error">{t.goalErr}</Alert>}
          {answer === 'reached' && <Alert variant="success">{t.reached}</Alert>}
          {answer === 'never' && <Alert variant="error">{t.neverGoal}</Alert>}
          {typeof answer === 'number' && last && (
            <><ResultBox title={t.answers[find]}>{find === 'years' ? span(last.months) : find === 'rate' ? pct(answer) : money(idr ? Math.ceil(answer - 1e-6) : answer)}</ResultBox>
              {find === 'monthly' && p.raise > 0 && <p className="text-sm">{t.firstDeposit}</p>}
              {today && <p className="text-sm">{t.goalLater}: <strong>{money(goal * (1 + p.inflation / 100) ** (last.months / 12))}</strong></p>}</>
          )}
          {report}
        </>
      ) : (
        <>
          <div data-testid="deposit" className="grid items-end gap-3 min-[420px]:grid-cols-2">
            {amount(t.principal, d.principal, x => dep({ principal: x }), true)}
            {percent(t.bankRate, d.rate, x => dep({ rate: x }))}
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.tenor}</span><select value={d.tenor} onChange={e => dep({ tenor: Number(e.target.value) })} className={selectCls}>{[1, 3, 6, 12, 24].map(m => <option key={m} value={m}>{t.monthUnit(m)}</option>)}</select></label>
            <DecimalInput label={t.rolls} value={d.rolls} onChange={x => dep({ rolls: x })} lang={L} suffix="×" />
            <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.aro}</span><select value={d.compound ? 'add' : 'keep'} onChange={e => dep({ compound: e.target.value === 'add' })} className={selectCls}>{(['keep', 'add'] as const).map(k => <option key={k} value={k}>{t.aros[k]}</option>)}</select></label>
            {percent(t.tax, d.tax, x => dep({ tax: x }))}
            {amount(t.free, d.taxFree, x => dep({ taxFree: x }), true)}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.other} onChange={e => dep({ other: e.target.checked })} className="h-4 w-4 shrink-0 accent-accent" />{t.other}</label>
          <p className="text-xs text-muted-foreground">{t.taxNote}</p>
          {r ? (
            <>
              <ResultBox title={`${t.net} (${span(d.tenor * d.rolls)})`}>{rupiah(r.net)}</ResultBox>
              {cells([['gross', t.gross, rupiah(r.gross)], ['tax', t.taxPaid, rupiah(r.tax)], ['end', t.end, rupiah(r.end)], ['net-rate', t.netRate, pct(r.gross > 0 ? (d.rate * r.net) / r.gross : 0)]])}
              {d.rolls > 1 && <details className="border-2 border-border p-3 text-sm"><summary className="cursor-pointer font-bold">{t.perTerm}</summary><Table head={[t.term, t.principal, t.gross, t.taxPaid, t.net]} rows={r.rows.map(x => [String(x.term), rupiah(x.start), rupiah(x.gross), rupiah(x.tax), rupiah(x.net)])} id="terms" /></details>}
              <p className="text-xs text-muted-foreground">{t.bankNote}</p>
            </>
          ) : <Alert variant="error">{t.depErr}</Alert>}
        </>
      )}
    </div>
  );
}

function Table({ head, rows, id }: { head: string[]; rows: string[][]; id: string }) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table data-testid={id} className="w-full whitespace-nowrap text-right text-xs tabular-nums">
        <thead><tr className="border-b-2 border-border">{head.map((h, i) => <th key={h} scope="col" className={i ? 'px-2 py-1' : 'py-1 text-left'}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr key={r[0]} className="border-b border-border">{r.map((c, i) => <td key={i} className={i ? 'px-2 py-1' : 'py-1 text-left font-bold'}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
