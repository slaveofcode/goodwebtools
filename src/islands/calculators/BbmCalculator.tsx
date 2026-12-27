import { useState } from 'react';
import { rupiah } from '@/tools/calculators/money.lib';
import { tripCost, type UseUnit } from '@/tools/calculators/bbm.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { CheckInput, Result, Row, SelectInput } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Work out the fuel cost of a trip by motorcycle or car. Enter the distance, how far your vehicle goes on a litre and the price at the pump. Add toll and parking, go there and back, and split it with your passengers.',
  distance: 'Distance one way', round: 'There and back', use: 'Fuel use', unit: 'Unit', kmpl: 'km per litre', l100: 'litres per 100 km', price: 'Fuel price per litre', priceHint: 'Type today’s price at your fuel station. Rp10.000 is only an example.',
  toll: 'Toll one way', other: 'Parking and other costs', people: 'People who share the cost', example: 'Typical use', pick: 'Choose an example, or type your own',
  examples: ['Motorcycle 110–125 cc: 50 km/l', 'Motorcycle 150 cc: 40 km/l', 'Small city car: 16 km/l', 'Family car (MPV): 11 km/l', 'SUV: 9 km/l'],
  useHint: 'Not sure? Fill the tank, drive, fill it again: the kilometres driven ÷ the litres you added.',
  total: 'Total cost', each: '{x} for each of {n} people', litres: 'Fuel needed', tollRow: 'Toll', km: 'Distance', fuel: 'Fuel', perKm: 'Fuel per km', empty: 'Enter the distance, fuel use and price.', litre: 'litres', note: 'Traffic, load, hills and air conditioning change the real use. Amounts per person are rounded up.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Hitung biaya bensin untuk perjalanan motor atau mobil. Isi jarak, konsumsi BBM kendaraan, dan harga di SPBU. Tambahkan tol dan parkir, hitung pulang-pergi, lalu bagi dengan penumpang.',
    distance: 'Jarak sekali jalan', round: 'Pulang-pergi', use: 'Konsumsi BBM', unit: 'Satuan', kmpl: 'km per liter', l100: 'liter per 100 km', price: 'Harga BBM per liter', priceHint: 'Isi harga hari ini di SPBU Anda. Rp10.000 hanya contoh.',
    toll: 'Tol sekali jalan', other: 'Parkir dan biaya lain', people: 'Jumlah orang yang patungan', example: 'Konsumsi umum', pick: 'Pilih contoh, atau isi sendiri',
    examples: ['Motor 110–125 cc: 50 km/l', 'Motor 150 cc: 40 km/l', 'Mobil kecil: 16 km/l', 'Mobil keluarga (MPV): 11 km/l', 'SUV: 9 km/l'],
    useHint: 'Belum tahu? Isi penuh, pakai jalan, isi penuh lagi: kilometer yang ditempuh ÷ liter yang ditambahkan.',
    total: 'Total biaya', each: '{x} untuk tiap orang ({n} orang)', litres: 'BBM yang dibutuhkan', tollRow: 'Tol', km: 'Jarak', fuel: 'BBM', perKm: 'BBM per km', empty: 'Isi jarak, konsumsi BBM, dan harga.', litre: 'liter', note: 'Macet, muatan, tanjakan, dan AC mengubah konsumsi nyata. Bagian per orang dibulatkan ke atas.',
  },
};
const EXAMPLES = [50, 40, 16, 11, 9];

export default function BbmCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [distance, setDistance] = useState(150);
  const [roundTrip, setRoundTrip] = useState(false);
  const [use, setUse] = useState(12);
  const [unit, setUnit] = useState<UseUnit>('kmpl');
  const [price, setPrice] = useState(10_000);
  const [toll, setToll] = useState(0);
  const [other, setOther] = useState(0);
  const [people, setPeople] = useState(1);
  const r = tripCost({ distance, roundTrip, use, unit, price, toll, other, people });
  const num = (n: number) => new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: 2 }).format(n);
  const sample = unit === 'kmpl' ? EXAMPLES.indexOf(use) : -1;
  // Keep the same consumption when the unit changes: 12.5 km/l = 8 l/100 km, and the other way round.
  const changeUnit = (u: UseUnit) => { if (u !== unit) { setUnit(u); setUse(v => (v ? Math.round((100 / v) * 100) / 100 : 0)); } };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2"><DecimalInput label={t.distance} value={distance} onChange={v => setDistance(Math.min(100_000, v))} lang={lang} suffix="km" /><CheckInput label={t.round} checked={roundTrip} onChange={setRoundTrip} /></div>
        <RupiahNumber label={t.price} value={price} onChange={setPrice} hint={t.priceHint} />
        <SelectInput label={t.example} value={String(sample)} onChange={v => { if (v !== '-1') { setUnit('kmpl'); setUse(EXAMPLES[Number(v)]); } }} options={[{ value: '-1', label: t.pick }, ...t.examples.map((label, i) => ({ value: String(i), label }))]} />
        <div className="space-y-1"><div className="grid grid-cols-2 items-end gap-2">
          <DecimalInput label={t.use} value={use} onChange={v => setUse(Math.min(1000, v))} lang={lang} />
          <SelectInput label={t.unit} value={unit} onChange={changeUnit} options={[{ value: 'kmpl', label: t.kmpl }, { value: 'l100', label: t.l100 }]} />
        </div><p className="text-xs text-muted-foreground">{t.useHint}</p></div>
        <RupiahNumber label={t.toll} value={toll} onChange={setToll} />
        <RupiahNumber label={t.other} value={other} onChange={setOther} />
        <DecimalInput label={t.people} value={people} onChange={v => setPeople(Math.min(100, Math.floor(v)))} lang={lang} />
      </div>
      {r ? <>
        <Result testId="total" label={t.total} value={rupiah(r.total)} sub={people > 1 ? t.each.replace('{x}', rupiah(r.perPerson)).replace('{n}', String(people)) : undefined} />
        <dl className="space-y-2 border-2 border-border p-3">
          <Row k={t.km} v={`${num(r.km)} km`} />
          <Row k={t.litres} v={`${num(r.litres)} ${t.litre}`} />
          <Row k={t.fuel} v={rupiah(r.fuel)} />
          {r.toll > 0 && <Row k={t.tollRow} v={rupiah(r.toll)} />}
          {r.other > 0 && <Row k={t.other} v={rupiah(r.other)} />}
          <Row k={t.perKm} v={rupiah(r.perKm)} />
        </dl>
      </> : <p className="text-sm font-semibold" data-testid="empty">{t.empty}</p>}
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
