import { useId, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { RupiahInput } from './RupiahInput';
import { parseRupiah, rupiah } from '@/tools/calculators/money.lib';
import { calcDiscount, parsePercent } from '@/tools/calculators/discount.lib';
import { PPN_RATES } from '@/tools/dev/tax.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    intro: 'Work out the price after a discount — including stacked discounts like 50% + 20%, “buy 2 get 1”, a voucher in rupiah and PPN. Runs in your browser.',
    price: 'Price per item', qty: 'Quantity', discount: (n: number) => `Discount ${n} (%)`, addDiscount: 'Add another discount',
    removeDiscount: (n: number) => `Remove discount ${n}`, stackedHint: 'Each discount comes off the price left after the one before.',
    fixed: 'Voucher / fixed discount (optional)', bxgy: 'Buy X get Y free', buy: 'Buy', get: 'Get free',
    ppn: 'PPN', noPpn: 'No PPN', addPpn: (r: number) => `Add PPN ${r}%`,
    final: 'You pay', save: 'You save', effective: 'Effective discount', original: 'Original price',
    freeRow: (n: number) => `${n} free item${n === 1 ? '' : 's'}`, stepRow: (p: string) => `Discount ${p}`, fixedRow: 'Voucher',
    net: 'Price after discounts', ppnRow: (r: number) => `PPN ${r}%`, total: 'Total to pay', perItem: 'Per item',
    note: 'Stacked discounts multiply: 50% + 20% leaves 50% × 80% = 40% of the price, so the effective discount is 60%, not 70%.',
  },
  id: {
    intro: 'Hitung harga setelah diskon — termasuk diskon bertingkat seperti 50% + 20%, “beli 2 gratis 1”, potongan voucher dalam rupiah, dan PPN. Berjalan di browser Anda.',
    price: 'Harga per barang', qty: 'Jumlah barang', discount: (n: number) => `Diskon ${n} (%)`, addDiscount: 'Tambah diskon lagi',
    removeDiscount: (n: number) => `Hapus diskon ${n}`, stackedHint: 'Setiap diskon dipotong dari harga sisa setelah diskon sebelumnya.',
    fixed: 'Voucher / potongan harga (opsional)', bxgy: 'Beli X gratis Y', buy: 'Beli', get: 'Gratis',
    ppn: 'PPN', noPpn: 'Tanpa PPN', addPpn: (r: number) => `Tambah PPN ${r}%`,
    final: 'Harga yang dibayar', save: 'Anda hemat', effective: 'Diskon efektif', original: 'Harga awal',
    freeRow: (n: number) => `${n} barang gratis`, stepRow: (p: string) => `Diskon ${p}`, fixedRow: 'Voucher',
    net: 'Harga setelah diskon', ppnRow: (r: number) => `PPN ${r}%`, total: 'Total dibayar', perItem: 'Per barang',
    note: 'Diskon bertingkat dikalikan: 50% + 20% menyisakan 50% × 80% = 40% dari harga, jadi diskon efektifnya 60%, bukan 70%.',
  },
};

export default function DiscountCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [price, setPrice] = useState('100.000');
  const [qty, setQty] = useState('1');
  const [discounts, setDiscounts] = useState<string[]>(['50']);
  const [fixed, setFixed] = useState('');
  const [bxgy, setBxgy] = useState(false);
  const [buy, setBuy] = useState('2');
  const [get, setGet] = useState('1');
  const [ppnRate, setPpnRate] = useState(0);

  const r = useMemo(() => calcDiscount({
    price: parseRupiah(price), quantity: Number(qty) || 1, discounts: discounts.map(parsePercent), fixed: parseRupiah(fixed),
    buy: bxgy ? Number(buy) || 0 : 0, get: bxgy ? Number(get) || 0 : 0, ppnRate,
  }), [price, qty, discounts, fixed, bxgy, buy, get, ppnRate]);

  const nf = (v: number, d = 2) => v.toLocaleString(lang === 'id' ? 'id-ID' : 'en', { maximumFractionDigits: d });
  const input = 'w-full border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const setAt = (i: number, v: string) => setDiscounts(ds => ds.map((d, k) => (k === i ? v : d)));

  const rows: { label: string; value: string; strong?: boolean }[] = [
    { label: t.original, value: rupiah(r.original) },
    ...(r.free > 0 ? [{ label: t.freeRow(r.free), value: '− ' + rupiah(r.freeValue) }] : []),
    ...r.steps.map(s => ({ label: t.stepRow(nf(s.pct) + '%'), value: '− ' + rupiah(s.amount) })),
    ...(r.fixed > 0 ? [{ label: t.fixedRow, value: '− ' + rupiah(r.fixed) }] : []),
    { label: t.net, value: rupiah(r.net), strong: ppnRate === 0 },
    ...(ppnRate > 0 ? [{ label: t.ppnRow(ppnRate), value: '+ ' + rupiah(r.ppn) }, { label: t.total, value: rupiah(r.total), strong: true }] : []),
    ...(Number(qty) > 1 ? [{ label: t.perItem, value: rupiah(r.total / (Number(qty) || 1)) }] : []),
  ];

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahInput label={t.price} value={price} onChange={setPrice} testId="price" />
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-qty`} className="block font-semibold">{t.qty}</label>
          <input id={`${uid}-qty`} value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} />
        </div>
      </div>

      <div className="space-y-2">
        {discounts.map((d, i) => (
          <div key={i} className="flex items-end gap-2">
            <div className="flex-1 space-y-1 text-sm">
              <label htmlFor={`${uid}-d${i}`} className="block font-semibold">{t.discount(i + 1)}</label>
              <input id={`${uid}-d${i}`} value={d} onChange={e => setAt(i, e.target.value)} inputMode="decimal" className={input} />
            </div>
            {discounts.length > 1 && (
              <Button variant="ghost" aria-label={t.removeDiscount(i + 1)} onClick={() => setDiscounts(ds => ds.filter((_, k) => k !== i))}>
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          {discounts.length < 5 && (
            <Button variant="secondary" onClick={() => setDiscounts(ds => [...ds, ''])}><Plus className="h-4 w-4" />{t.addDiscount}</Button>
          )}
          {discounts.length > 1 && <span className="text-xs text-muted-foreground">{t.stackedHint}</span>}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <RupiahInput label={t.fixed} value={fixed} onChange={setFixed} testId="fixed" />
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-ppn`} className="block font-semibold">{t.ppn}</label>
          <select id={`${uid}-ppn`} value={ppnRate} onChange={e => setPpnRate(Number(e.target.value))} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
            <option value={0}>{t.noPpn}</option>
            {PPN_RATES.map(rt => <option key={rt} value={rt}>{t.addPpn(rt)}</option>)}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={bxgy} onChange={e => setBxgy(e.target.checked)} className="h-4 w-4 accent-accent" />{t.bxgy}</label>
        {bxgy && (
          <div className="grid grid-cols-2 gap-3 border-2 border-border p-3">
            <div className="space-y-1 text-sm"><label htmlFor={`${uid}-buy`} className="block font-semibold">{t.buy}</label>
              <input id={`${uid}-buy`} value={buy} onChange={e => setBuy(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} /></div>
            <div className="space-y-1 text-sm"><label htmlFor={`${uid}-get`} className="block font-semibold">{t.get}</label>
              <input id={`${uid}-get`} value={get} onChange={e => setGet(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} /></div>
          </div>
        )}
      </div>

      <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
        <div className="text-xs font-bold uppercase tracking-wide">{t.final}</div>
        <div data-testid="final" className="text-3xl font-black tabular-nums sm:text-4xl">{rupiah(r.total)}</div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="border-2 border-border p-3 text-center">
          <div data-testid="savings" className="text-lg font-black tabular-nums">{rupiah(r.savings)}</div>
          <div className="text-xs text-muted-foreground">{t.save}</div>
        </div>
        <div className="border-2 border-border p-3 text-center">
          <div data-testid="effective" className="text-lg font-black tabular-nums">{nf(r.effectivePct)}%</div>
          <div className="text-xs text-muted-foreground">{t.effective}</div>
        </div>
      </div>

      <div className="divide-y divide-border border-2 border-border">
        {rows.map(row => (
          <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-2 text-sm">
            <span className="text-muted-foreground">{row.label}</span>
            <span className={`tabular-nums ${row.strong ? 'font-bold' : ''}`}>{row.value}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
