import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { rupiah } from '@/tools/calculators/money.lib';
import { GROUPS, PPN_PCT, applianceUse, group, kwhToCost, tokenToKwh, type Appliance } from '@/tools/calculators/listrik.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { CheckInput, Result, Row, Section, SelectInput, Sources, Tabs, TextField } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'See how many kWh a PLN token gives you, what a number of kWh costs, and what each appliance adds to your monthly bill. Choose your power connection, then check the tariff and the local tax. Everything runs in your browser.',
  mode: 'What do you want to know?', token: 'Token → kWh', bill: 'kWh → Rp', use: 'Appliance use',
  home: 'Your connection', group: 'Power and tariff group', sub: 'subsidised', nonsub: 'not subsidised', homeUse: 'home', business: 'business', gov: 'government office',
  tariff: 'Tariff per kWh', tariffHint: 'PLN tariff for October–December 2026. Change it when a new tariff is announced.', ppj: 'Local electricity tax (PBJT / PPJ)', ppjJkt: 'Jakarta’s rate for this group. Other regions differ, at most 10%: look at your receipt.', ppjOther: 'Set by your city or regency, at most 10%. Look at your receipt.', ppn: 'PPN', ppnHint: 'Only homes with more than 6,600 VA pay PPN on electricity (effectively 11%).',
  amount: 'Token amount', quick: 'Common amounts', admin: 'Admin fee', onTop: 'The admin fee is added on top of the token amount', kwh: 'kWh used',
  get: 'You get about', pay: 'You pay', energy: 'Electricity', stamp: 'Stamp duty (above Rp5 million)', total: 'Estimated cost', perKwh: 'Real price per kWh with tax',
  appliances: 'Appliances', name: 'Appliance', watts: 'Watt', hours: 'Hours a day', days: 'Days a month', qty: 'How many', add: 'Add an appliance', remove: 'Remove', month: 'a month', monthTotal: 'Estimated a month',
  appHint: 'The watts are examples: read them on the label. A fridge or air conditioner switches itself off and on, so count fewer hours than it is plugged in.',
  lasts: 'With this use a token of {a} lasts about {d} days.', note: 'An estimate, not connected to PLN. Postpaid customers also have a minimum bill, and an old debt or instalment is taken from a token first.', sources: 'Tariffs and rules, checked on 27 December 2026:',
  presets: ['LED lamps', 'Fridge', 'Rice cooker (cooking)', 'Air conditioner 1 PK', 'TV', 'Washing machine'],
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Lihat berapa kWh yang didapat dari token PLN, berapa biaya sejumlah kWh, dan berapa tambahan tagihan dari setiap peralatan rumah. Pilih daya listrik Anda, lalu periksa tarif dan pajak daerahnya. Semua berjalan di browser Anda.',
    mode: 'Apa yang ingin Anda ketahui?', token: 'Token → kWh', bill: 'kWh → Rp', use: 'Pemakaian peralatan',
    home: 'Sambungan listrik Anda', group: 'Daya dan golongan tarif', sub: 'subsidi', nonsub: 'nonsubsidi', homeUse: 'rumah tangga', business: 'bisnis', gov: 'kantor pemerintah',
    tariff: 'Tarif per kWh', tariffHint: 'Tarif PLN Oktober–Desember 2026. Ubah jika tarif baru diumumkan.', ppj: 'Pajak listrik daerah (PBJT / PPJ)', ppjJkt: 'Tarif Jakarta untuk golongan ini. Daerah lain berbeda, maksimal 10%: lihat struk Anda.', ppjOther: 'Ditetapkan kota atau kabupaten Anda, maksimal 10%. Lihat struk Anda.', ppn: 'PPN', ppnHint: 'Hanya rumah dengan daya di atas 6.600 VA yang kena PPN listrik (efektif 11%).',
    amount: 'Nominal token', quick: 'Nominal umum', admin: 'Biaya admin', onTop: 'Biaya admin ditambahkan di luar nominal token', kwh: 'Pemakaian kWh',
    get: 'Anda mendapat sekitar', pay: 'Anda membayar', energy: 'Listrik', stamp: 'Bea meterai (di atas Rp5 juta)', total: 'Perkiraan biaya', perKwh: 'Harga nyata per kWh dengan pajak',
    appliances: 'Peralatan rumah', name: 'Peralatan', watts: 'Watt', hours: 'Jam per hari', days: 'Hari per bulan', qty: 'Jumlah', add: 'Tambah peralatan', remove: 'Hapus', month: 'per bulan', monthTotal: 'Perkiraan per bulan',
    appHint: 'Angka watt hanya contoh: baca di labelnya. Kulkas dan AC mati-hidup sendiri, jadi hitung jam lebih sedikit dari lamanya tercolok.',
    lasts: 'Dengan pemakaian ini, token {a} cukup untuk sekitar {d} hari.', note: 'Perkiraan, tidak terhubung ke PLN. Pelanggan pascabayar juga punya rekening minimum, dan tunggakan atau angsuran dipotong lebih dulu dari token.', sources: 'Tarif dan aturan, dicek pada 27 Desember 2026:',
    presets: ['Lampu LED', 'Kulkas', 'Rice cooker (memasak)', 'AC 1 PK', 'TV', 'Mesin cuci'],
  },
};
interface Item extends Appliance { id: number; name: string }
const PRESET: Appliance[] = [
  { watts: 10, hours: 8, days: 30, qty: 5 }, { watts: 100, hours: 10, days: 30, qty: 1 }, { watts: 400, hours: 1, days: 30, qty: 1 },
  { watts: 800, hours: 5, days: 30, qty: 1 }, { watts: 80, hours: 5, days: 30, qty: 1 }, { watts: 350, hours: 1, days: 12, qty: 1 },
];
const QUICK = [20_000, 50_000, 100_000, 200_000, 500_000, 1_000_000];

export default function TokenListrik({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [mode, setMode] = useState<'token' | 'bill' | 'use'>('token');
  const [gid, setGid] = useState('r1-1300');
  const [tariff, setTariff] = useState(group('r1-1300').tariff);
  const [ppj, setPpj] = useState(2.4);
  const [ppn, setPpn] = useState(0);
  const [amount, setAmount] = useState(100_000);
  const [admin, setAdmin] = useState(2_500);
  const [onTop, setOnTop] = useState(true);
  const [kwh, setKwh] = useState(150);
  const [items, setItems] = useState<Item[]>(() => PRESET.map((p, i) => ({ ...p, id: i + 1, name: t.presets[i] })));

  const g = group(gid);
  const pick = (id: string) => { const n = group(id); setGid(id); setTariff(n.tariff); setPpn(n.ppn ? PPN_PCT : 0); if (n.ppjJakarta !== null) setPpj(n.ppjJakarta); };
  const kind = (id: string) => (id.startsWith('b') ? t.business : id.startsWith('p') ? t.gov : t.homeUse);
  const num = (n: number, digits = 2) => new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-US', { maximumFractionDigits: digits }).format(n);

  const tok = tokenToKwh({ amount, admin, adminOnTop: onTop, tariff, ppj, ppn });
  const bill = kwhToCost({ kwh, admin, tariff, ppj, ppn });
  const used = useMemo(() => applianceUse(items), [items]);
  const cost = (k: number) => k * tariff * (1 + (ppj + ppn) / 100);
  const set = (id: number, p: Partial<Item>) => setItems(v => v.map(x => (x.id === id ? { ...x, ...p } : x)));

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Tabs label={t.mode} value={mode} onChange={setMode} options={[{ value: 'token', label: t.token }, { value: 'bill', label: t.bill }, { value: 'use', label: t.use }]} />
      <Section title={t.home}>
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectInput label={t.group} value={gid} onChange={pick} options={GROUPS.map(x => ({ value: x.id, label: `${x.power} · ${x.code} · ${kind(x.id)}${x.subsidised ? ` (${t.sub})` : x.id === 'r1-900' ? ` (${t.nonsub})` : ''}` }))} />
          <div><DecimalInput label={t.tariff} value={tariff} onChange={setTariff} lang={lang} suffix="Rp" /><p className="mt-1 text-xs text-muted-foreground">{t.tariffHint}</p></div>
          <div><DecimalInput label={t.ppj} value={ppj} onChange={v => setPpj(Math.min(10, v))} lang={lang} suffix="%" /><p className="mt-1 text-xs text-muted-foreground">{g.ppjJakarta === null ? t.ppjOther : t.ppjJkt}</p></div>
          <div><DecimalInput label={t.ppn} value={ppn} onChange={v => setPpn(Math.min(20, v))} lang={lang} suffix="%" /><p className="mt-1 text-xs text-muted-foreground">{t.ppnHint}</p></div>
        </div>
      </Section>

      {mode !== 'use' && <div className="grid gap-3 sm:grid-cols-2">
        {mode === 'token'
          ? <div className="space-y-2"><RupiahNumber label={t.amount} value={amount} onChange={setAmount} />
              <div role="group" aria-label={t.quick} className="flex flex-wrap gap-1">{QUICK.map(q => <button key={q} type="button" onClick={() => setAmount(q)} className="border-2 border-border bg-muted px-2 py-1 text-xs font-bold">{rupiah(q)}</button>)}</div></div>
          : <DecimalInput label={t.kwh} value={kwh} onChange={v => setKwh(Math.min(1e7, v))} lang={lang} suffix="kWh" />}
        <div className="space-y-2"><RupiahNumber label={t.admin} value={admin} onChange={setAdmin} />{mode === 'token' && <CheckInput label={t.onTop} checked={onTop} onChange={setOnTop} />}</div>
      </div>}

      {mode === 'token' && <>
        <Result testId="kwh" label={t.get} value={`${num(tok.kwh)} kWh`} sub={`${t.pay} ${rupiah(tok.pay)}`} />
        <dl className="space-y-2 border-2 border-border p-3">
          <Row k={t.energy} v={rupiah(tok.energy)} sub={`${num(tok.kwh)} kWh × Rp${num(tariff)}`} />
          <Row k={`${t.ppj} ${num(ppj)}%`} v={rupiah(tok.ppj)} />
          {ppn > 0 && <Row k={`${t.ppn} ${num(ppn)}%`} v={rupiah(tok.ppn)} />}
          {tok.stamp > 0 && <Row k={t.stamp} v={rupiah(tok.stamp)} />}
          <Row k={t.admin} v={rupiah(tok.admin)} />
          <Row strong k={t.pay} v={rupiah(tok.pay)} />
        </dl>
      </>}
      {mode === 'bill' && <>
        <Result testId="cost" label={t.total} value={rupiah(bill.total)} sub={`${t.perKwh}: ${rupiah(cost(1))}`} />
        <dl className="space-y-2 border-2 border-border p-3">
          <Row k={t.energy} v={rupiah(bill.energy)} sub={`${num(kwh)} kWh × Rp${num(tariff)}`} />
          <Row k={`${t.ppj} ${num(ppj)}%`} v={rupiah(bill.ppj)} />
          {ppn > 0 && <Row k={`${t.ppn} ${num(ppn)}%`} v={rupiah(bill.ppn)} />}
          {bill.stamp > 0 && <Row k={t.stamp} v={rupiah(bill.stamp)} />}
          <Row k={t.admin} v={rupiah(bill.admin)} />
        </dl>
      </>}
      {mode === 'use' && <Section title={t.appliances}>
        <p className="text-sm text-muted-foreground">{t.appHint}</p>
        <ul className="space-y-3">
          {items.map((x, i) => (
            <li key={x.id} data-testid="appliance" className="space-y-2 border-2 border-border p-3">
              <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><TextField label={t.name} value={x.name} onChange={name => set(x.id, { name })} /></div>
                <button type="button" aria-label={`${t.remove} ${x.name || i + 1}`} onClick={() => setItems(v => v.filter(q => q.id !== x.id))} className="border-2 border-border bg-muted p-2"><Trash2 className="h-4 w-4" /></button></div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <DecimalInput label={t.watts} value={x.watts} onChange={v => set(x.id, { watts: Math.min(100_000, v) })} lang={lang} />
                <DecimalInput label={t.hours} value={x.hours} onChange={v => set(x.id, { hours: Math.min(24, v) })} lang={lang} />
                <DecimalInput label={t.days} value={x.days} onChange={v => set(x.id, { days: Math.min(31, v) })} lang={lang} />
                <DecimalInput label={t.qty} value={x.qty} onChange={v => set(x.id, { qty: Math.min(1000, Math.floor(v)) })} lang={lang} />
              </div>
              <p className="text-right text-sm font-bold tabular-nums">{num(used.rows[i], 1)} kWh · {rupiah(cost(used.rows[i]))} {t.month}</p>
            </li>
          ))}
        </ul>
        <Button variant="secondary" disabled={items.length >= 60} onClick={() => setItems(v => [...v, { id: Math.max(0, ...v.map(q => q.id)) + 1, name: '', watts: 100, hours: 1, days: 30, qty: 1 }])}><Plus className="h-4 w-4" />{t.add}</Button>
        <Result testId="use" label={t.monthTotal} value={rupiah(cost(used.total))} sub={<>{num(used.total, 1)} kWh{used.total > 0 && tok.kwh > 0 && <span className="block">{t.lasts.replace('{a}', rupiah(amount)).replace('{d}', num((tok.kwh / used.total) * 30, 0))}</span>}</>} />
      </Section>}
      <p className="text-xs text-muted-foreground">{t.note}</p>
      <Sources label={t.sources} items={[['CNBC Indonesia', 'https://www.cnbcindonesia.com/news/20261224063506-4-796967/resmi-tarif-listrik-13-golongan-pelanggan-pln-per-24-desember-2026'], ['Kompas', 'https://money.kompas.com/read/2026/11/02/083952426/tarif-listrik-pln-november-2026-cek-daftar-lengkap-semua-golongan'], [lang === 'id' ? 'Subsidi (Metro TV)' : 'Subsidised (Metro TV)', 'https://www.metrotvnews.com/read/NA0CzpEz-daftar-lengkap-tarif-listrik-pln-akhir-oktober-2026-per-kwh'], [lang === 'id' ? 'PPJ Jakarta (Kompas TV)' : 'Jakarta tax (Kompas TV)', 'https://www.kompas.tv/info-publik/680238/tarif-listrik-pln-resmi-berlaku-13-19-juli-2026-ini-rinciannya-dan-simulasi-token'], ['PP 49/2022', 'https://jdih.kemenkeu.go.id/dok/pp-49-tahun-2022']]} />
    </div>
  );
}
