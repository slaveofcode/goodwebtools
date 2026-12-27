import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { rupiah } from '@/tools/calculators/money.lib';
import { PTKP_STATUSES, type PtkpStatus } from '@/tools/calculators/salary.lib';
import { calcSpt, calcUmkm, type Employer } from '@/tools/calculators/spt.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { CheckInput, Notice, Result, Row, Section, SelectInput, Sources, Tabs } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Estimate your yearly Indonesian income tax before you file. Copy the figures from your withholding slips (bukti potong A1 or A2), one for each employer, and see whether you still have to pay, are at zero, or paid too much. Small businesses can work out the final 0.5% tax. Nothing you type leaves your browser.',
  coretax: 'Since tax year 2025 there is one form for all individuals in Coretax, in place of the old 1770, 1770 S and 1770 SS. This page only helps you check the numbers. You file the return yourself at the tax office’s own site.',
  mode: 'Kind of income', employee: 'Employee (1770 S / 1770 SS)', business: 'Small business (0.5%)',
  slip: 'Employer {n}', gross: 'Gross income for the year', months: 'Months worked there', pension: 'Pension, JHT and JP you paid', withheld: 'PPh 21 withheld', add: 'Add an employer', remove: 'Remove employer {n}',
  rest: 'Status and other figures', status: 'PTKP status', statusHint: 'TK = single, K = married, then the number of dependants (at most 3), as on 1 January.', joint: 'My wife’s income is added to my return (K/I)', jointHint: 'Leave this off if she has one employer who already withheld her tax: her income is then listed as final.',
  other: 'Other net income (not final)', otherHint: 'For example side work or rent of goods, after costs.', zakat: 'Zakat or religious donation with proof', credit: 'Other tax withheld (PPh 22, 23)', instal: 'PPh 25 instalments paid',
  toPay: 'Still to pay (PPh 29)', zero: 'Nothing to pay', over: 'Overpaid', toPaySub: 'Pay this before you file. The deadline for individuals is normally 31 March.', zeroSub: 'You still have to file the return.', overSub: 'You can ask for it back. The tax office may check your return.',
  calc: 'How it is calculated', grossRow: 'Gross income', cost: 'Position cost (5%, at most Rp500.000 a month)', pensionRow: 'Pension, JHT and JP', otherRow: 'Other net income', net: 'Net income', ptkp: 'Tax-free income (PTKP)', pkp: 'Taxable income (PKP)', layer: '{r}% × {a}', tax: 'Tax for the year', credits: 'Tax already paid or withheld',
  two: 'You worked for more than one employer. Each one used the full tax-free amount and the lowest rates, so there is often tax left to pay.',
  turnover: 'Turnover', who: 'Who runs the business?', person: 'Individual', company: 'One-person company or cooperative', same: 'Same turnover every month', apply: 'Fill all months', month: 'Month', taxable: 'Taxed part', total: 'Final tax for the year', free: 'An individual pays nothing on the first Rp500 million of turnover in a year.',
  limit: 'Turnover is above Rp4.8 billion a year. The 0.5% final tax is not for you: normal rates and bookkeeping apply.', umkmNote: 'PP 20/2026 (in force since 22 April 2026) removed the time limit for individuals and one-person companies; a cooperative can use it for four tax years. It is not for freelance professions such as doctors, lawyers, consultants, artists and content creators. A husband’s and wife’s turnover count together for the Rp4.8 billion limit. Pay each month’s tax by the 15th of the next month.',
  estimate: 'An estimate with the rules known in December 2026, not tax advice. Final income (interest, building rent, prizes) is reported but not calculated here.', sources: 'Sources:',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Perkirakan pajak penghasilan setahun sebelum lapor SPT. Salin angka dari bukti potong A1 atau A2, satu untuk setiap pemberi kerja, lalu lihat apakah SPT Anda kurang bayar, nihil, atau lebih bayar. Pelaku UMKM bisa menghitung PPh final 0,5%. Data yang Anda isi tidak keluar dari browser.',
    coretax: 'Sejak tahun pajak 2025, semua orang pribadi memakai satu formulir SPT di Coretax, menggantikan 1770, 1770 S, dan 1770 SS. Halaman ini hanya membantu memeriksa angka. SPT tetap Anda laporkan sendiri di situs resmi pajak.',
    mode: 'Jenis penghasilan', employee: 'Karyawan (1770 S / 1770 SS)', business: 'UMKM (0,5%)',
    slip: 'Pemberi kerja {n}', gross: 'Penghasilan bruto setahun', months: 'Lama bekerja (bulan)', pension: 'Iuran pensiun, JHT, dan JP yang Anda bayar', withheld: 'PPh 21 yang dipotong', add: 'Tambah pemberi kerja', remove: 'Hapus pemberi kerja {n}',
    rest: 'Status dan angka lain', status: 'Status PTKP', statusHint: 'TK = tidak kawin, K = kawin, diikuti jumlah tanggungan (maksimal 3), menurut keadaan 1 Januari.', joint: 'Penghasilan istri digabung di SPT saya (K/I)', jointHint: 'Jangan centang jika istri hanya punya satu pemberi kerja yang sudah memotong pajaknya: penghasilannya dicatat sebagai final.',
    other: 'Penghasilan neto lain (bukan final)', otherHint: 'Misalnya kerja sampingan atau sewa barang, setelah biaya.', zakat: 'Zakat atau sumbangan keagamaan dengan bukti', credit: 'Pajak lain yang dipotong (PPh 22, 23)', instal: 'Angsuran PPh 25 yang dibayar',
    toPay: 'Kurang bayar (PPh 29)', zero: 'Nihil', over: 'Lebih bayar', toPaySub: 'Bayar sebelum lapor. Batas waktu orang pribadi biasanya 31 Maret.', zeroSub: 'SPT tetap wajib dilaporkan.', overSub: 'Anda bisa meminta pengembalian. Kantor pajak dapat memeriksa SPT Anda.',
    calc: 'Cara menghitungnya', grossRow: 'Penghasilan bruto', cost: 'Biaya jabatan (5%, maks. Rp500.000 per bulan)', pensionRow: 'Iuran pensiun, JHT, dan JP', otherRow: 'Penghasilan neto lain', net: 'Penghasilan neto', ptkp: 'Penghasilan tidak kena pajak (PTKP)', pkp: 'Penghasilan kena pajak (PKP)', layer: '{r}% × {a}', tax: 'Pajak setahun', credits: 'Pajak yang sudah dipotong atau dibayar',
    two: 'Anda punya lebih dari satu pemberi kerja. Masing-masing memakai PTKP penuh dan tarif terendah, jadi sering ada pajak yang masih harus dibayar.',
    turnover: 'Omzet', who: 'Siapa pemilik usahanya?', person: 'Orang pribadi', company: 'Perseroan perorangan atau koperasi', same: 'Omzet yang sama tiap bulan', apply: 'Isi semua bulan', month: 'Bulan', taxable: 'Bagian yang kena pajak', total: 'PPh final setahun', free: 'Orang pribadi tidak membayar pajak atas omzet Rp500 juta pertama dalam setahun.',
    limit: 'Omzet melebihi Rp4,8 miliar setahun. PPh final 0,5% tidak berlaku: pakai tarif biasa dan pembukuan.', umkmNote: 'PP 20/2026 (berlaku sejak 22 April 2026) menghapus batas waktu untuk orang pribadi dan perseroan perorangan; koperasi bisa memakainya empat tahun pajak. Tarif ini tidak berlaku untuk pekerjaan bebas seperti dokter, pengacara, konsultan, seniman, dan pembuat konten. Omzet suami dan istri digabung untuk batas Rp4,8 miliar. Setor pajak tiap bulan paling lambat tanggal 15 bulan berikutnya.',
    estimate: 'Perkiraan dengan aturan yang berlaku pada Desember 2026, bukan nasihat pajak. Penghasilan final (bunga, sewa bangunan, hadiah) tetap dilaporkan tetapi tidak dihitung di sini.', sources: 'Sumber:',
  },
};
const MONTHS: Record<Lang, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
};

export default function SptTahunan({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState<'employee' | 'business'>('employee');
  const [jobs, setJobs] = useState<Employer[]>([{ id: 1, gross: 120_000_000, months: 12, pension: 0, withheld: 3_000_000 }]);
  const [status, setStatus] = useState<PtkpStatus>('TK/0');
  const [jointWife, setJointWife] = useState(false);
  const [otherNet, setOtherNet] = useState(0);
  const [zakat, setZakat] = useState(0);
  const [otherCredit, setOtherCredit] = useState(0);
  const [instalments, setInstalments] = useState(0);
  const [who, setWho] = useState<'person' | 'company'>('person');
  const [turnover, setTurnover] = useState<number[]>(() => Array(12).fill(0));
  const [same, setSame] = useState(60_000_000);

  const set = (id: number, p: Partial<Employer>) => setJobs(v => v.map(j => (j.id === id ? { ...j, ...p } : j)));
  const r = useMemo(() => calcSpt({ employers: jobs, otherNet, zakat, status, jointWife, otherCredit, instalments }), [jobs, otherNet, zakat, status, jointWife, otherCredit, instalments]);
  const u = useMemo(() => calcUmkm(turnover, who === 'person'), [turnover, who]);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Notice testId="coretax">{t.coretax}</Notice>
      <Tabs label={t.mode} value={mode} onChange={setMode} options={[{ value: 'employee', label: t.employee }, { value: 'business', label: t.business }]} />

      {mode === 'employee' ? <>
        {jobs.map((j, i) => (
          <fieldset key={j.id} data-testid="job" className="min-w-0 border-2 border-border p-3">
            <legend className="px-1 font-bold">{t.slip.replace('{n}', String(i + 1))}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <RupiahNumber label={t.gross} value={j.gross} onChange={gross => set(j.id, { gross })} />
              <DecimalInput label={t.months} value={j.months} onChange={v => set(j.id, { months: Math.min(12, Math.floor(v)) })} lang={lang} />
              <RupiahNumber label={t.pension} value={j.pension} onChange={pension => set(j.id, { pension })} />
              <RupiahNumber label={t.withheld} value={j.withheld} onChange={withheld => set(j.id, { withheld })} />
            </div>
            {jobs.length > 1 && <Button variant="ghost" className="mt-2" aria-label={t.remove.replace('{n}', String(i + 1))} onClick={() => setJobs(v => v.filter(q => q.id !== j.id))}><Trash2 className="h-4 w-4" /></Button>}
          </fieldset>
        ))}
        <Button variant="secondary" disabled={jobs.length >= 10} onClick={() => setJobs(v => [...v, { id: Math.max(...v.map(j => j.id)) + 1, gross: 0, months: 12, pension: 0, withheld: 0 }])}><Plus className="h-4 w-4" />{t.add}</Button>
        {jobs.length > 1 && <p className="text-sm">{t.two}</p>}

        <Section title={t.rest}>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectInput label={t.status} value={status} onChange={setStatus} options={PTKP_STATUSES.map(s => ({ value: s, label: s }))} hint={t.statusHint} />
            <RupiahNumber label={t.other} value={otherNet} onChange={setOtherNet} hint={t.otherHint} />
            <RupiahNumber label={t.zakat} value={zakat} onChange={setZakat} />
            <RupiahNumber label={t.credit} value={otherCredit} onChange={setOtherCredit} />
            <RupiahNumber label={t.instal} value={instalments} onChange={setInstalments} />
          </div>
          {status.startsWith('K/') && <><CheckInput label={t.joint} checked={jointWife} onChange={setJointWife} /><p className="text-xs text-muted-foreground">{t.jointHint}</p></>}
        </Section>

        <Result testId="balance" label={r.balance > 0 ? t.toPay : r.balance < 0 ? t.over : t.zero} value={rupiah(Math.abs(r.balance))} sub={r.balance > 0 ? t.toPaySub : r.balance < 0 ? t.overSub : t.zeroSub} />
        <Section title={t.calc}>
          <dl className="space-y-2 border-2 border-border p-3" data-testid="steps">
            <Row k={t.grossRow} v={rupiah(r.gross)} />
            <Row k={t.cost} v={rupiah(-r.positionCost)} muted />
            {r.pension > 0 && <Row k={t.pensionRow} v={rupiah(-r.pension)} muted />}
            {r.otherNet > 0 && <Row k={t.otherRow} v={rupiah(r.otherNet)} />}
            {r.zakat > 0 && <Row k={t.zakat} v={rupiah(-r.zakat)} muted />}
            <Row k={t.net} v={rupiah(r.net)} strong />
            <Row k={t.ptkp} v={rupiah(-r.ptkp)} muted />
            <Row k={t.pkp} v={rupiah(r.pkp)} strong />
            {r.layers.map(l => <Row key={l.rate} k={t.layer.replace('{r}', String(l.rate)).replace('{a}', rupiah(l.amount))} v={rupiah(l.tax)} muted />)}
            <Row k={t.tax} v={rupiah(r.tax)} strong />
            <Row k={t.credits} v={rupiah(-r.credits)} muted />
          </dl>
        </Section>
      </> : <>
        <Section title={t.turnover}>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectInput label={t.who} value={who} onChange={setWho} options={[{ value: 'person', label: t.person }, { value: 'company', label: t.company }]} hint={who === 'person' ? t.free : undefined} />
            <div className="space-y-2"><RupiahNumber label={t.same} value={same} onChange={setSame} />
              <Button variant="secondary" onClick={() => setTurnover(Array(12).fill(same))}>{t.apply}</Button></div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {MONTHS[lang].map((m, i) => (
              <RupiahNumber key={m} label={m} value={turnover[i]} onChange={v => setTurnover(p => p.map((q, k) => (k === i ? v : q)))} hint={u.rows[i].tax > 0 ? `PPh ${rupiah(u.rows[i].tax)}` : undefined} />
            ))}
          </div>
        </Section>
        {u.overLimit && <Notice testId="over-limit">{t.limit}</Notice>}
        <Result testId="umkm" label={t.total} value={rupiah(u.tax)} sub={`${t.turnover}: ${rupiah(u.turnover)} · ${t.taxable}: ${rupiah(u.taxable)}`} />
        <p className="text-sm">{t.umkmNote}</p>
      </>}
      <p className="text-xs text-muted-foreground">{t.estimate}</p>
      <Sources label={t.sources} items={[['UU 7/2021', 'https://jdih.kemenkeu.go.id/dok/uu-7-tahun-2021'], ['PMK 168/2023', 'https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023'], ['PP 20/2026', 'https://jdih.kemenkeu.go.id/dok/pp-20-tahun-2026'], ['PMK 81/2024', 'https://jdih.kemenkeu.go.id/dok/pmk-81-tahun-2024'], ['Panduan SPT Coretax', 'https://pajak.go.id/sites/default/files/2026-02/Panduan%20SPT%20OP%20Coretax%20Form%20V.24022026.pdf']]} />
    </div>
  );
}
