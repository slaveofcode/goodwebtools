import { useEffect, useMemo, useState } from 'react';
import { rupiah } from '@/tools/calculators/money.lib';
import { formatDecimal } from '@/tools/calculators/decimal.lib';
import { formatTanggal, todayIso } from '@/tools/documents/doc-common.lib';
import { FINE_RULES, SWDKLLJ, SWD_CARD, calcVehicleTax, finePct, pkbFromNjkb, type FineRule, type VehicleId } from '@/tools/calculators/pkb.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { DateInput, Notice, Result, Row, Section, SelectInput, Sources } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Estimate your yearly motorcycle or car tax in Indonesia and what a late payment adds: PKB, opsen, SWDKLLJ and the fines, also when several years are unpaid. Take the amounts from your STNK or tax notice, or work them out from the vehicle’s value.',
  warn: 'Each province sets its own rates, fines and discounts, and published examples do not agree. Choose or edit the fine rule below. Amnesty programmes (pemutihan) can remove the fine. The amount from Samsat is the one that counts. This page does not look up number plates and is not connected to Samsat.',
  amounts: 'Yearly tax', from: 'Amounts', stnk: 'I have them on my STNK / tax notice', value: 'Work out from the vehicle value (NJKB)', pkb: 'PKB for one year', opsen: 'Opsen PKB', opsenHint: '0 if it is not on your notice. Jakarta has no opsen.',
  njkb: 'Vehicle value (NJKB)', njkbHint: 'On the province’s tax site. It is lower than the shop price.', weight: 'Weight factor', weightHint: 'Usually 1 for motorcycles and cars.', province: 'Rate for the first vehicle', rate: 'PKB rate', opsenPct: 'Opsen, % of the PKB',
  provinces: { jakarta: 'Jakarta (2%, no opsen)', jabar: 'West Java (1.12%)', jateng: 'Central Java (1.05%)', other: 'Another province (type the rate)' },
  vehicle: 'Vehicle (for SWDKLLJ)', vehicles: { motor: 'Motorcycle 50–250 cc', bigmotor: 'Motorcycle above 250 cc', car: 'Private car, jeep, pick-up up to 2,400 cc', truck: 'Truck or goods vehicle above 2,400 cc', bus: 'Private bus or minibus', smallmotor: 'Motorcycle below 50 cc (exempt)' } as Record<VehicleId, string>,
  dates: 'When', due: 'First unpaid due date', dueHint: 'The tax date on your STNK, in the first year you did not pay.', pay: 'Payment date', extra: 'Other fees (new STNK and plate)', extraHint: 'Every five years. Leave empty for the yearly tax.',
  rule: 'Late fine on PKB and opsen', rules: { pp35: '1% a month, at most 24 months (PP 35/2023)', two: '2% a month, at most 24 months (older rule)', year25: '25% a year, counted by month', first25: '25% at once, then 2% a month', custom: 'My own rule' },
  first: 'First month', next: 'Each next month', cap: 'At most (months)', ruleHint: 'PP 35/2023 is the national rule for regional taxes. Some Samsat pages and news examples still use 2% or 25%.',
  total: 'Estimated total', fines: 'Of which fines', onTime: 'No fine: paid on time.', late: '{m} months late', year: 'Due {d}', tax: 'PKB + opsen', swd: 'SWDKLLJ + Rp3.000 card', fine: 'Fine on PKB + opsen ({p}%)', swdFine: 'SWDKLLJ fine', bad: 'Fill in both dates.', clipped: 'Only the first 10 years are shown.',
  swdNote: 'SWDKLLJ fine (PMK 16/2017): 25% up to 90 days late, 50% up to 180, 75% up to 270, then 100%, at most Rp100.000 a year.', sources: 'Checked in December 2026:',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Perkirakan pajak tahunan motor atau mobil dan tambahan kalau telat bayar: PKB, opsen, SWDKLLJ, dan dendanya, termasuk jika menunggak beberapa tahun. Ambil angka dari STNK atau lembar pajak, atau hitung dari nilai kendaraan.',
    warn: 'Setiap provinsi punya tarif, denda, dan diskon sendiri, dan contoh yang beredar tidak seragam. Pilih atau ubah aturan denda di bawah. Program pemutihan bisa menghapus denda. Yang berlaku adalah angka dari Samsat. Halaman ini tidak mengecek pelat nomor dan tidak terhubung ke Samsat.',
    amounts: 'Pajak setahun', from: 'Angka pajak', stnk: 'Ada di STNK / lembar pajak', value: 'Hitung dari nilai kendaraan (NJKB)', pkb: 'PKB setahun', opsen: 'Opsen PKB', opsenHint: 'Isi 0 jika tidak ada di lembar pajak. Jakarta tidak memungut opsen.',
    njkb: 'Nilai jual kendaraan (NJKB)', njkbHint: 'Ada di situs pajak provinsi. Nilainya lebih rendah dari harga toko.', weight: 'Bobot', weightHint: 'Umumnya 1 untuk motor dan mobil.', province: 'Tarif kendaraan pertama', rate: 'Tarif PKB', opsenPct: 'Opsen, % dari PKB',
    provinces: { jakarta: 'Jakarta (2%, tanpa opsen)', jabar: 'Jawa Barat (1,12%)', jateng: 'Jawa Tengah (1,05%)', other: 'Provinsi lain (isi tarif)' },
    vehicle: 'Kendaraan (untuk SWDKLLJ)', vehicles: { motor: 'Motor 50–250 cc', bigmotor: 'Motor di atas 250 cc', car: 'Mobil pribadi, jeep, pikap sampai 2.400 cc', truck: 'Truk atau mobil barang di atas 2.400 cc', bus: 'Bus atau minibus pribadi', smallmotor: 'Motor di bawah 50 cc (bebas)' },
    dates: 'Waktu', due: 'Jatuh tempo pertama yang belum dibayar', dueHint: 'Tanggal pajak di STNK, pada tahun pertama Anda belum membayar.', pay: 'Tanggal bayar', extra: 'Biaya lain (ganti STNK dan pelat)', extraHint: 'Setiap lima tahun. Kosongkan untuk pajak tahunan.',
    rule: 'Denda telat atas PKB dan opsen', rules: { pp35: '1% per bulan, maks. 24 bulan (PP 35/2023)', two: '2% per bulan, maks. 24 bulan (aturan lama)', year25: '25% per tahun, dihitung per bulan', first25: '25% langsung, lalu 2% per bulan', custom: 'Aturan saya sendiri' },
    first: 'Bulan pertama', next: 'Tiap bulan berikutnya', cap: 'Paling lama (bulan)', ruleHint: 'PP 35/2023 adalah aturan nasional untuk pajak daerah. Sebagian halaman Samsat dan contoh di berita masih memakai 2% atau 25%.',
    total: 'Perkiraan total', fines: 'Termasuk denda', onTime: 'Tanpa denda: dibayar tepat waktu.', late: 'telat {m} bulan', year: 'Jatuh tempo {d}', tax: 'PKB + opsen', swd: 'SWDKLLJ + kartu Rp3.000', fine: 'Denda PKB + opsen ({p}%)', swdFine: 'Denda SWDKLLJ', bad: 'Isi kedua tanggal.', clipped: 'Hanya 10 tahun pertama yang ditampilkan.',
    swdNote: 'Denda SWDKLLJ (PMK 16/2017): 25% sampai telat 90 hari, 50% sampai 180, 75% sampai 270, lalu 100%, paling banyak Rp100.000 per tahun.', sources: 'Dicek pada Desember 2026:',
  },
};
const RATES = { jakarta: [2, 0], jabar: [1.12, 66], jateng: [1.05, 66] } as const;
type Province = keyof typeof RATES | 'other';
type RuleId = keyof typeof FINE_RULES | 'custom';

export default function PajakKendaraan({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [from, setFrom] = useState<'stnk' | 'value'>('stnk');
  const [pkb, setPkb] = useState(250_000);
  const [opsen, setOpsen] = useState(0);
  const [njkb, setNjkb] = useState(150_000_000);
  const [weight, setWeight] = useState(1);
  const [province, setProvince] = useState<Province>('jakarta');
  const [rate, setRate] = useState(2);
  const [opsenPct, setOpsenPct] = useState(0);
  const [vehicle, setVehicle] = useState<VehicleId>('motor');
  const [due, setDue] = useState('');
  const [pay, setPay] = useState('');
  // Set after mount: the page is built ahead of time, so "today" on the server is the build date.
  useEffect(() => { setDue(v => v || todayIso()); setPay(v => v || todayIso()); }, []);
  const [extra, setExtra] = useState(0);
  const [ruleId, setRuleId] = useState<RuleId>('pp35');
  const [custom, setCustom] = useState<FineRule>({ ...FINE_RULES.pp35 });

  const year = from === 'stnk' ? { pkb, opsen } : pkbFromNjkb(njkb, weight, rate, opsenPct);
  const rule = ruleId === 'custom' ? custom : FINE_RULES[ruleId];
  const swdBase = SWDKLLJ.find(v => v.id === vehicle)!.amount;
  const r = useMemo(() => calcVehicleTax({ pkb: year.pkb, opsen: year.opsen, swdBase, card: swdBase ? SWD_CARD : 0, extra, due, pay, rule }), [year.pkb, year.opsen, swdBase, extra, due, pay, rule]);
  const pickProvince = (p: Province) => { setProvince(p); if (p !== 'other') { setRate(RATES[p][0]); setOpsenPct(RATES[p][1]); } else setOpsenPct(66); };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Notice testId="warn">{t.warn}</Notice>
      <Section title={t.amounts}>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput label={t.from} value={from} onChange={setFrom} options={[{ value: 'stnk', label: t.stnk }, { value: 'value', label: t.value }]} />
          <SelectInput label={t.vehicle} value={vehicle} onChange={setVehicle} options={SWDKLLJ.map(v => ({ value: v.id, label: `${t.vehicles[v.id]}${v.amount ? ` · ${rupiah(v.amount)}` : ''}` }))} />
          {from === 'stnk' ? <>
            <RupiahNumber label={t.pkb} value={pkb} onChange={setPkb} />
            <RupiahNumber label={t.opsen} value={opsen} onChange={setOpsen} hint={t.opsenHint} />
          </> : <>
            <RupiahNumber label={t.njkb} value={njkb} onChange={setNjkb} hint={t.njkbHint} />
            <SelectInput label={t.province} value={province} onChange={pickProvince} options={(['jakarta', 'jabar', 'jateng', 'other'] as Province[]).map(p => ({ value: p, label: t.provinces[p] }))} />
            <DecimalInput label={t.rate} value={rate} onChange={v => { setRate(Math.min(20, v)); setProvince('other'); }} lang={lang} suffix="%" />
            <DecimalInput label={t.opsenPct} value={opsenPct} onChange={v => { setOpsenPct(Math.min(100, v)); setProvince('other'); }} lang={lang} suffix="%" />
            <div><DecimalInput label={t.weight} value={weight} onChange={v => setWeight(Math.min(5, v))} lang={lang} /><p className="mt-1 text-xs text-muted-foreground">{t.weightHint}</p></div>
          </>}
        </div>
      </Section>
      <Section title={t.dates}>
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput label={t.due} value={due} onChange={setDue} hint={t.dueHint} />
          <DateInput label={t.pay} value={pay} onChange={setPay} />
          <SelectInput label={t.rule} value={ruleId} onChange={v => { if (v === 'custom' && ruleId !== 'custom') setCustom({ ...FINE_RULES[ruleId] }); setRuleId(v); }} hint={t.ruleHint}
            options={(['pp35', 'two', 'year25', 'first25', 'custom'] as RuleId[]).map(v => ({ value: v, label: t.rules[v] }))} />
          <RupiahNumber label={t.extra} value={extra} onChange={setExtra} hint={t.extraHint} />
        </div>
        {ruleId === 'custom' && <div className="grid grid-cols-3 items-end gap-2">
          <DecimalInput label={t.first} value={custom.first} onChange={v => setCustom(c => ({ ...c, first: Math.min(100, v) }))} lang={lang} suffix="%" />
          <DecimalInput label={t.next} value={custom.next} onChange={v => setCustom(c => ({ ...c, next: Math.min(100, v) }))} lang={lang} suffix="%" />
          <DecimalInput label={t.cap} value={custom.cap} onChange={v => setCustom(c => ({ ...c, cap: Math.min(120, Math.floor(v)) }))} lang={lang} />
        </div>}
      </Section>

      {r.rows.length === 0 ? <p className="text-sm font-semibold">{t.bad}</p> : <>
        <Result testId="total" label={t.total} value={rupiah(r.total)} sub={r.rows.some(x => x.months) ? `${t.fines}: ${rupiah(r.fines)}` : t.onTime} />
        {r.rows.map(x => (
          <dl key={x.due} data-testid="year" className="space-y-2 border-2 border-border p-3">
            <Row strong k={<>{t.year.replace('{d}', formatTanggal(x.due, lang))}{x.months > 0 && ` · ${t.late.replace('{m}', String(x.months))}`}</>} v={rupiah(x.total)} />
            <Row k={t.tax} v={rupiah(x.tax)} />
            <Row k={t.swd} v={rupiah(x.swd)} />
            {x.months > 0 && <><Row k={t.fine.replace('{p}', formatDecimal(Math.round(finePct(rule, x.months) * 100) / 100, lang))} v={rupiah(x.fine)} /><Row k={t.swdFine} v={rupiah(x.swdFine)} /></>}
          </dl>
        ))}
        {r.clipped && <p className="text-sm">{t.clipped}</p>}
      </>}
      <p className="text-xs text-muted-foreground">{t.swdNote}</p>
      <Sources label={t.sources} items={[['UU 1/2022', 'https://jdih.kemenkeu.go.id/dok/uu-1-tahun-2022'], ['PP 35/2023', 'https://jdih.kemenkeu.go.id/dok/pp-35-tahun-2023'], ['PMK 16/2017', 'https://jdih.kemenkeu.go.id/download/934d9eef-ccdb-4b60-89b9-ee768b653808/16~PMK.010~2017Per.pdf'], [lang === 'id' ? 'Tarif provinsi (detikOto)' : 'Province rates (detikOto)', 'https://oto.detik.com/berita/d-8360148/segini-beda-tarif-pajak-kendaraan-di-jawa-tengah-jawa-barat-hingga-jakarta']]} />
    </div>
  );
}
