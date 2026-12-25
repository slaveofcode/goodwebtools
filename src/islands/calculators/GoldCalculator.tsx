import { useEffect, useId, useMemo, useState } from 'react';
import { Coins, Percent, TrendingUp, HeartHandshake } from 'lucide-react';
import { RupiahInput } from './RupiahInput';
import { formatRupiahInput, parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { buyback, goldValue, karatToPurity, KARATS, nisabValue, purityToKarat } from '@/tools/calculators/gold.lib';
import { NISAB_GOLD_GRAMS } from '@/tools/calculators/zakat.lib';
import { localizePath, type Lang } from '@/i18n/config';

type Tab = 'value' | 'karat' | 'buyback' | 'zakat';
const PRICE_KEY = 'gwt:gold-calculator:price';

const TR = {
  en: {
    intro: 'Work out what your gold is worth from today’s price, convert karat to purity, and see the profit or loss when you sell it back. There is no live price feed: type today’s price per gram (for example Antam 24K or the buyback price). Runs in your browser.',
    price: 'Today’s 24K gold price per gram', priceHint: 'Your last price is remembered on this device.',
    tabs: { value: 'Value', karat: 'Karat ⇄ purity', buyback: 'Buyback profit', zakat: 'Zakat' } as Record<Tab, string>,
    weight: 'Weight (grams)', karat: 'Karat', custom: 'Other purity (%)', purity: 'Purity (%)',
    perGram: 'Price per gram at this karat', pure: 'Pure gold content', value: 'Value of your gold',
    karatIn: 'Karat (K)', purityIn: 'Purity (%)', tableK: 'Karat', tableP: 'Purity', tableG: 'Price / gram',
    karatNote: 'Karat is parts of gold in 24: 18K = 18/24 = 75%. Shops in Indonesia sometimes label lower purities differently (for example “emas 17K” at 70%), so check the purity stamped on the item.',
    buyPrice: 'Buy price per gram', buyDate: 'Bought on', sellPrice: 'Buyback / sell price per gram', sellDate: 'Sold on',
    cost: 'You paid', proceeds: 'You get back', gain: 'Profit / loss', gainPct: 'Return', yearly: 'Per year (CAGR)', days: (d: number) => `${d.toLocaleString('en')} days held`,
    underYear: 'Held under a year — a yearly rate would mislead.',
    spread: 'The buyback price is usually lower than the selling price on the same day (the spread), so gold bought recently is often worth less than you paid.',
    nisab: `Nisab for zakat on gold (${NISAB_GOLD_GRAMS} g)`, owned: 'Gold you have kept for a year (grams of 24K)', due: 'Zakat due (2.5%)', notDue: 'Below the nisab — no zakat on this gold.',
    zakatLink: 'Open the zakat calculator', zakatMore: 'for zakat on savings, income and other wealth.',
    noPrice: 'Type today’s gold price first.',
  },
  id: {
    intro: 'Hitung nilai emas Anda dari harga hari ini, ubah karat ke kadar, dan lihat untung atau rugi saat dijual kembali (buyback). Tidak ada harga otomatis: ketik harga per gram hari ini (misalnya Antam 24K atau harga buyback). Berjalan di browser Anda.',
    price: 'Harga emas 24K per gram hari ini', priceHint: 'Harga terakhir Anda diingat di perangkat ini.',
    tabs: { value: 'Nilai emas', karat: 'Karat ⇄ kadar', buyback: 'Untung buyback', zakat: 'Zakat' } as Record<Tab, string>,
    weight: 'Berat (gram)', karat: 'Karat', custom: 'Kadar lain (%)', purity: 'Kadar (%)',
    perGram: 'Harga per gram untuk karat ini', pure: 'Kandungan emas murni', value: 'Nilai emas Anda',
    karatIn: 'Karat (K)', purityIn: 'Kadar (%)', tableK: 'Karat', tableP: 'Kadar', tableG: 'Harga / gram',
    karatNote: 'Karat adalah bagian emas dari 24: 18K = 18/24 = 75%. Toko emas di Indonesia kadang menamai kadar rendah secara berbeda (misalnya “emas 17K” berkadar 70%), jadi periksa kadar yang tertera pada perhiasan.',
    buyPrice: 'Harga beli per gram', buyDate: 'Tanggal beli', sellPrice: 'Harga buyback / jual per gram', sellDate: 'Tanggal jual',
    cost: 'Modal', proceeds: 'Uang kembali', gain: 'Untung / rugi', gainPct: 'Imbal hasil', yearly: 'Per tahun (CAGR)', days: (d: number) => `Disimpan ${d.toLocaleString('id-ID')} hari`,
    underYear: 'Disimpan kurang dari setahun — angka per tahun akan menyesatkan.',
    spread: 'Harga buyback biasanya lebih rendah daripada harga jual di hari yang sama (selisih/spread), jadi emas yang baru dibeli sering bernilai lebih rendah dari modal.',
    nisab: `Nisab zakat emas (${NISAB_GOLD_GRAMS} g)`, owned: 'Emas yang tersimpan setahun (gram 24K)', due: 'Zakat wajib (2,5%)', notDue: 'Di bawah nisab — emas ini tidak wajib dizakati.',
    zakatLink: 'Buka kalkulator zakat', zakatMore: 'untuk zakat tabungan, penghasilan, dan harta lainnya.',
    noPrice: 'Ketik harga emas hari ini dulu.',
  },
};

const dec = (s: string) => { const n = Number(String(s).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function GoldCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const loc = lang === 'id' ? 'id-ID' : 'en';
  const uid = useId();
  const [price, setPrice] = useState('');
  const [tab, setTab] = useState<Tab>('value');
  const [weight, setWeight] = useState('10');
  const [karat, setKarat] = useState('24');
  const [custom, setCustom] = useState('75');
  const [kIn, setKIn] = useState('18');
  const [pIn, setPIn] = useState('75');
  const [bWeight, setBWeight] = useState('10');
  const [buyPrice, setBuyPrice] = useState('');
  const [buyDate, setBuyDate] = useState('2024-01-02');
  const [sellPrice, setSellPrice] = useState('');
  const [sellDate, setSellDate] = useState('');
  const [owned, setOwned] = useState('100');

  useEffect(() => {
    try { const p = localStorage.getItem(PRICE_KEY); if (p) setPrice(formatRupiahInput(p)); } catch { /* ignore */ }
    setSellDate(todayIso());
  }, []);
  const changePrice = (v: string) => {
    setPrice(v);
    try { if (v) localStorage.setItem(PRICE_KEY, v); else localStorage.removeItem(PRICE_KEY); } catch { /* ignore */ }
  };

  const p24 = parseRupiah(price);
  const purity = karat === 'custom' ? dec(custom) : karatToPurity(Number(karat));
  const v = goldValue({ weight: dec(weight), purity, price24: p24 });
  const bb = useMemo(() => buyback({ weight: dec(bWeight), buyPrice: parseRupiah(buyPrice), sellPrice: parseRupiah(sellPrice || price), buyDate, sellDate }),
    [bWeight, buyPrice, sellPrice, price, buyDate, sellDate]);
  const nf = (n: number, d = 2) => n.toLocaleString(loc, { maximumFractionDigits: d });
  const ownedValue = dec(owned) * p24;
  const zakatDue = dec(owned) >= NISAB_GOLD_GRAMS;

  const input = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const field = (id: string, label: string, value: string, onChange: (s: string) => void, props: Record<string, string> = {}) => (
    <div className="min-w-0 space-y-1 text-sm">
      <label htmlFor={`${uid}-${id}`} className="block font-semibold">{label}</label>
      <input id={`${uid}-${id}`} value={value} onChange={e => onChange(e.target.value)} inputMode="decimal" className={input} {...props} />
    </div>
  );
  const big = (label: string, value: string, testId: string) => (
    <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
      <div className="text-xs font-bold uppercase tracking-wide">{label}</div>
      <div data-testid={testId} className="text-3xl font-black tabular-nums">{value}</div>
    </div>
  );
  const tile = (label: string, value: string, testId?: string) => (
    <div className="border-2 border-border p-3 text-center">
      <div data-testid={testId} className="text-lg font-black tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <RupiahInput label={t.price} value={price} onChange={changePrice} testId="price" hint={t.priceHint} />

      <div role="tablist" className="flex flex-wrap gap-1">
        {(['value', 'karat', 'buyback', 'zakat'] as const).map(k => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-sm font-medium transition-all ${tab === k ? 'border-border bg-accent text-accent-foreground shadow-brutal' : 'border-border hover:shadow-brutal'}`}>
            {k === 'value' ? <Coins className="h-4 w-4" /> : k === 'karat' ? <Percent className="h-4 w-4" /> : k === 'buyback' ? <TrendingUp className="h-4 w-4" /> : <HeartHandshake className="h-4 w-4" />}
            {t.tabs[k]}
          </button>
        ))}
      </div>

      {tab === 'value' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {field('w', t.weight, weight, setWeight)}
            <div className="min-w-0 space-y-1 text-sm">
              <label htmlFor={`${uid}-k`} className="block font-semibold">{t.karat}</label>
              <select id={`${uid}-k`} value={karat} onChange={e => setKarat(e.target.value)} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
                {KARATS.map(k => <option key={k} value={k}>{k}K ({nf(karatToPurity(k), 1)}%)</option>)}
                <option value="custom">{t.custom}</option>
              </select>
            </div>
          </div>
          {karat === 'custom' && field('c', t.purity, custom, setCustom)}
          {!p24 ? <p className="text-sm text-muted-foreground">{t.noPrice}</p> : (
            <>
              {big(t.value, rupiah(v.value), 'value')}
              <div className="grid grid-cols-2 gap-2">
                {tile(t.perGram, rupiah(v.pricePerGram), 'per-gram')}
                {tile(t.pure, `${nf(v.pureGrams, 3)} g`, 'pure')}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'karat' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {field('ki', t.karatIn, kIn, s => { setKIn(s); setPIn(nf(karatToPurity(dec(s)), 2).replace(/\s/g, '')); })}
            {field('pi', t.purityIn, pIn, s => { setPIn(s); setKIn(nf(purityToKarat(dec(s)), 2).replace(/\s/g, '')); })}
          </div>
          <div className="overflow-x-auto border-2 border-border">
            <table data-testid="karat-table" className="w-full text-sm tabular-nums">
              <thead className="bg-muted text-left text-xs uppercase"><tr><th className="px-2 py-1">{t.tableK}</th><th className="px-2 py-1">{t.tableP}</th><th className="px-2 py-1 text-right">{t.tableG}</th></tr></thead>
              <tbody className="divide-y divide-border">
                {KARATS.map(k => (
                  <tr key={k}><td className="px-2 py-1 font-bold">{k}K</td><td className="px-2 py-1">{nf(karatToPurity(k), 2)}%</td><td className="px-2 py-1 text-right">{p24 ? rupiah(goldValue({ weight: 1, purity: karatToPurity(k), price24: p24 }).value) : '–'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">{t.karatNote}</p>
        </div>
      )}

      {tab === 'buyback' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {field('bw', t.weight, bWeight, setBWeight)}
            <RupiahInput label={t.buyPrice} value={buyPrice} onChange={setBuyPrice} testId="buy-price" />
            {field('bd', t.buyDate, buyDate, setBuyDate, { type: 'date' })}
            <RupiahInput label={t.sellPrice} value={sellPrice} onChange={setSellPrice} testId="sell-price" hint={!sellPrice && price ? `= ${rupiah(p24)}` : undefined} />
            {field('sd', t.sellDate, sellDate, setSellDate, { type: 'date' })}
          </div>
          {bb && (
            <>
              {big(t.gain, (bb.gain > 0 ? '+' : '') + rupiah(bb.gain), 'gain')}
              <div className="grid grid-cols-2 gap-2">
                {tile(t.cost, rupiah(bb.cost))}
                {tile(t.proceeds, rupiah(bb.proceeds))}
                {tile(t.gainPct, `${bb.gainPct > 0 ? '+' : ''}${nf(bb.gainPct)}%`, 'gain-pct')}
                {tile(t.yearly, bb.yearlyPct === null ? '–' : `${bb.yearlyPct > 0 ? '+' : ''}${nf(bb.yearlyPct)}%`, 'yearly')}
              </div>
              <p className="text-xs text-muted-foreground">{t.days(bb.days)}{bb.yearlyPct === null ? ` · ${t.underYear}` : ''}</p>
            </>
          )}
          <p className="text-xs text-muted-foreground">{t.spread}</p>
        </div>
      )}

      {tab === 'zakat' && (
        <div className="space-y-4">
          {!p24 ? <p className="text-sm text-muted-foreground">{t.noPrice}</p> : tile(t.nisab, rupiah(nisabValue(p24)), 'nisab')}
          {field('ow', t.owned, owned, setOwned)}
          {p24 > 0 && (zakatDue ? big(t.due, rupiah(ownedValue * 0.025), 'zakat') : <p data-testid="zakat" className="border-2 border-border p-3 text-sm">{t.notDue}</p>)}
          <p className="text-sm"><a href={localizePath('/tools/zakat-calculator', lang)} className="font-bold underline">{t.zakatLink}</a> {t.zakatMore}</p>
        </div>
      )}
    </div>
  );
}

