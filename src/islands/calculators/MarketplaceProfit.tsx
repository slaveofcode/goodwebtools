import { useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { rupiah } from '@/tools/calculators/money.lib';
import { formatDecimal } from '@/tools/calculators/decimal.lib';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import {
  PLATFORMS, PLATFORM_NAMES, CATEGORIES, SOURCES, OVERVIEW, applyCategory, calcPlatform, priceForMargin,
  defaultFees, defaultState, sanitizeState, type FeeLine, type OrderInput, type Platform, type SavedState,
} from '@/tools/calculators/marketplace.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'See what you really keep when you sell on Shopee, Tokopedia and TikTok Shop. Enter your price and costs to compare every fee, the payout, your profit, the break-even price and the price you need for the margin you want. Runs in your browser.',
  warn: 'The fees below are examples for ordinary (non-Mall) shops, checked on 25 December 2026 on the official seller pages. Marketplaces change them often and your shop may differ, so copy the real rates from your seller centre. This page is an estimate and is not affiliated with any marketplace.',
  order: 'Your product', category: 'Example rates for', price: 'Selling price per item', cost: 'Cost per item (HPP)', packaging: 'Packaging per order',
  qty: 'Items per order', voucher: 'Your discount or voucher per item', voucherType: 'Voucher type', ads: 'Ad spend per item sold',
  affiliate: 'Affiliate commission', target: 'Profit margin you want',
  results: 'Side by side', platform: 'Marketplace', payout: 'Payout', profit: 'Profit', margin: 'Margin',
  sales: 'Sales after your voucher', goods: 'Cost of goods, packaging & ads', breakEven: 'Break-even price', needed: 'Price for a {m}% margin', impossible: 'Not possible',
  impossibleHint: 'Not possible means the fees, voucher and margin together take 100% or more of the price.',
  marginHint: 'Margin is profit divided by sales after your voucher. Prices are the list price per item, before your voucher.',
  fees: 'Fees you can edit', feesHint: 'Percentage fees are charged on the price after your own discount, and a cap limits the fee per item. Tick the programmes you have joined. Your changes are saved on this device.',
  reset: 'Reset fees to the examples', use: 'Charge this fee', rate: 'Rate', cap: 'Cap per item', noCap: '0 or empty = no cap', amount: 'Per order',
  source: 'Official page', overview: 'All fees (official page)', loss: 'Loss', fromHpp: 'The cost per item came from the HPP calculator.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Lihat berapa yang benar-benar Anda terima saat berjualan di Shopee, Tokopedia, dan TikTok Shop. Isi harga dan modal untuk membandingkan setiap biaya, dana yang cair, laba, harga impas, dan harga yang dibutuhkan untuk margin yang Anda mau. Berjalan di browser Anda.',
    warn: 'Biaya di bawah adalah contoh untuk toko biasa (bukan Mall), dicek pada 25 Desember 2026 di halaman resmi penjual. Marketplace sering mengubahnya dan toko Anda bisa berbeda, jadi salin tarif yang sebenarnya dari seller centre Anda. Halaman ini hanya perkiraan dan tidak berafiliasi dengan marketplace mana pun.',
    order: 'Produk Anda', category: 'Contoh tarif untuk', price: 'Harga jual per barang', cost: 'Modal per barang (HPP)', packaging: 'Kemasan per pesanan',
    qty: 'Jumlah barang per pesanan', voucher: 'Diskon atau voucher Anda per barang', voucherType: 'Jenis voucher', ads: 'Biaya iklan per barang terjual',
    affiliate: 'Komisi afiliasi', target: 'Margin laba yang diinginkan',
    results: 'Perbandingan', platform: 'Marketplace', payout: 'Dana cair', profit: 'Laba', margin: 'Margin',
    sales: 'Penjualan setelah voucher Anda', goods: 'Modal barang, kemasan & iklan', breakEven: 'Harga impas', needed: 'Harga untuk margin {m}%', impossible: 'Tidak mungkin',
    impossibleHint: 'Tidak mungkin berarti gabungan biaya, voucher, dan margin mencapai 100% harga atau lebih.',
    marginHint: 'Margin adalah laba dibagi penjualan setelah voucher Anda. Harga yang tampil adalah harga pajang per barang, sebelum voucher.',
    fees: 'Biaya yang bisa Anda ubah', feesHint: 'Biaya persen dihitung dari harga setelah diskon Anda sendiri, dan batas maksimal membatasi biaya per barang. Centang program yang Anda ikuti. Perubahan disimpan di perangkat ini.',
    reset: 'Kembalikan biaya ke contoh', use: 'Kenakan biaya ini', rate: 'Tarif', cap: 'Maksimal per barang', noCap: '0 atau kosong = tanpa batas', amount: 'Per pesanan',
    source: 'Halaman resmi', overview: 'Semua biaya (halaman resmi)', loss: 'Rugi', fromHpp: 'Modal per barang diambil dari kalkulator HPP.',
  },
};

const FEE_NAMES: Record<Lang, Record<string, string>> = {
  en: {
    admin: 'Admin fee', processing: 'Order processing fee', xtra: 'Gratis Ongkir XTRA (optional)', promo: 'Promo XTRA (optional)', mall: 'Mall payment/service fee (Mall shops only)',
    preorder: 'Pre-order fee', other: 'Other percentage fee', commission: 'Platform commission', dynamic: 'Dynamic commission', logistics: 'Logistics service fee', growth: 'Growth Xtra (optional)', affiliate: 'Affiliate commission',
  },
  id: {
    admin: 'Biaya administrasi', processing: 'Biaya proses pesanan', xtra: 'Gratis Ongkir XTRA (opsional)', promo: 'Promo XTRA (opsional)', mall: 'Biaya pembayaran/layanan Mall (khusus Mall)',
    preorder: 'Biaya pre-order', other: 'Biaya persen lainnya', commission: 'Komisi platform', dynamic: 'Komisi dinamis', logistics: 'Biaya layanan logistik', growth: 'Growth Xtra (opsional)', affiliate: 'Komisi afiliasi',
  },
};

const NOTES: Record<Lang, Record<string, string>> = {
  en: {
    logistics: 'Rp540–5.060 by weight and route. The example is Java outside Jakarta, up to 1 kg.',
    growth: 'Officially 2–4%, depending on the category.',
    xtra: 'Normal-size products, from 1 December 2026. The official rate table says max Rp60.000 per item, while the official summary page still says Rp40.000 — check your seller centre.',
  },
  id: {
    logistics: 'Rp540–5.060 menurut berat dan rute. Contohnya Jawa di luar Jakarta, sampai 1 kg.',
    growth: 'Resminya 2–4%, tergantung kategori.',
    xtra: 'Produk ukuran biasa, mulai 1 Desember 2026. Tabel tarif resmi menulis maks. Rp60.000 per barang, tetapi halaman ringkasan resmi masih menulis Rp40.000 — cek seller centre Anda.',
  },
};

const CATEGORY_NAMES: Record<Lang, Record<string, string>> = {
  en: { 'womens-clothing': 'Women’s clothing (tops, dresses)', shoes: 'Shoes', bags: 'Bags', skincare: 'Skincare & make-up', snacks: 'Snacks (chips, biscuits)', phones: 'Phones & tablets' },
  id: { 'womens-clothing': 'Pakaian wanita (atasan, dress)', shoes: 'Sepatu', bags: 'Tas', skincare: 'Skincare & kosmetik', snacks: 'Makanan ringan (keripik, biskuit)', phones: 'HP & tablet' },
};

const STORE = 'gwt:marketplace-profit:v1';
const box = 'w-full border-2 border-border bg-muted p-2 text-sm';

export default function MarketplaceProfit({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en, names = FEE_NAMES[lang] ?? FEE_NAMES.en, notes = NOTES[lang] ?? NOTES.en, cats = CATEGORY_NAMES[lang] ?? CATEGORY_NAMES.en;
  const [s, setS] = useState<SavedState>(defaultState);
  const [loaded, setLoaded] = useState(false);
  const [fromHpp, setFromHpp] = useState(false);

  useEffect(() => {
    const saved = sanitizeState(loadJson(STORE));
    // The HPP calculator hands its result over in the #hash, which never leaves the browser.
    const hpp = Number(/^#hpp=(\d{1,12})$/.exec(window.location.hash)?.[1]);
    if (hpp > 0) {
      saved.input.cost = hpp;
      setFromHpp(true);
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    }
    setS(saved);
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) saveJson(STORE, s); }, [s, loaded]);

  const set = <K extends keyof OrderInput>(k: K, v: OrderInput[K]) => setS(p => ({ ...p, input: { ...p.input, [k]: v } }));
  const setFee = (p: Platform, id: string, patch: Partial<FeeLine>) =>
    setS(prev => ({ ...prev, fees: { ...prev.fees, [p]: prev.fees[p].map(l => (l.id === id ? { ...l, ...patch } : l)) } }));

  const rows = useMemo(() => PLATFORMS.map(p => ({
    p, r: calcPlatform(s.input, s.fees[p]), even: priceForMargin(s.input, s.fees[p], 0), need: priceForMargin(s.input, s.fees[p], s.targetMargin),
  })), [s]);
  const anyImpossible = rows.some(x => x.even === null || x.need === null);
  const pct = (m: number | null) => (m === null ? '–' : `${formatDecimal(Math.round(m * 1000) / 10, lang)}%`);
  const o = s.input;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <p data-testid="fee-warning" className="border-2 border-border bg-yellow-300 p-3 text-sm font-medium text-black">{t.warn}</p>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.order}</h2>
        {fromHpp && <p className="text-sm font-semibold" data-testid="from-hpp">{t.fromHpp}</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <RupiahNumber label={t.price} value={o.price} onChange={v => set('price', v)} />
          <RupiahNumber label={t.cost} value={o.cost} onChange={v => set('cost', v)} />
          <RupiahNumber label={t.packaging} value={o.packaging} onChange={v => set('packaging', v)} />
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.qty}</span>
            <input type="number" min={1} step={1} value={o.qty || ''} onChange={e => set('qty', Math.min(9999, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
              onBlur={() => { if (!o.qty) set('qty', 1); }} className={`${box} tabular-nums`} /></label>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            {o.voucherType === 'rp'
              ? <RupiahNumber label={t.voucher} value={o.voucher} onChange={v => set('voucher', v)} />
              : <DecimalInput label={t.voucher} value={o.voucher} onChange={v => set('voucher', Math.min(100, v))} lang={lang} />}
            <select aria-label={t.voucherType} value={o.voucherType} className="border-2 border-border bg-muted p-2 text-sm"
              onChange={e => setS(p => ({ ...p, input: { ...p.input, voucherType: e.target.value === 'percent' ? 'percent' : 'rp', voucher: 0 } }))}>
              <option value="rp">Rp</option><option value="percent">%</option>
            </select>
          </div>
          <RupiahNumber label={t.ads} value={o.ads} onChange={v => set('ads', v)} />
          <DecimalInput label={t.affiliate} value={o.affiliatePct} onChange={v => set('affiliatePct', Math.min(100, v))} lang={lang} suffix="%" />
          <DecimalInput label={t.target} value={s.targetMargin} onChange={v => setS(p => ({ ...p, targetMargin: Math.min(99, v) }))} lang={lang} suffix="%" />
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.category}</span>
            <select value={s.category} className={box} onChange={e => setS(p => ({ ...p, category: e.target.value, fees: applyCategory(p.fees, e.target.value) }))}>
              {CATEGORIES.map(c => <option key={c.id} value={c.id}>{cats[c.id]}</option>)}
            </select></label>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.results}</h2>
        <table className="w-full border-2 border-border text-right text-xs tabular-nums sm:text-sm" data-testid="compare">
          <thead className="bg-muted"><tr>
            <th className="p-2 text-left">{t.platform}</th><th className="p-2">{t.payout}</th><th className="p-2">{t.profit}</th><th className="p-2">{t.margin}</th>
          </tr></thead>
          <tbody>
            {rows.map(({ p, r }) => (
              <tr key={p} className="border-t-2 border-border">
                <th scope="row" className="p-2 text-left font-bold">{PLATFORM_NAMES[p]}</th>
                <td className="p-2">{rupiah(r.payout)}</td>
                <td className={`p-2 font-bold ${r.profit < 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{rupiah(r.profit)}</td>
                <td className="p-2">{pct(r.margin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-3 md:grid-cols-3">
          {rows.map(({ p, r, even, need }) => (
            <article key={p} data-testid={`result-${p}`} className="min-w-0 border-2 border-border p-3 text-sm shadow-brutal-sm">
              <h3 className="mb-2 font-bold">{PLATFORM_NAMES[p]}</h3>
              <dl className="space-y-1 tabular-nums">
                <Row k={t.sales} v={rupiah(r.sales)} />
                {r.lines.map(l => <Row key={l.id} k={names[l.id]} v={rupiah(-l.amount)} muted />)}
                {r.affiliate > 0 && <Row k={names.affiliate} v={rupiah(-r.affiliate)} muted />}
                <Row k={t.payout} v={rupiah(r.payout)} strong />
                <Row k={t.goods} v={rupiah(-r.costs)} muted />
                <Row k={r.profit < 0 ? t.loss : t.profit} v={rupiah(r.profit)} strong bad={r.profit < 0} />
              </dl>
              <dl className="mt-3 space-y-1 border-t-2 border-border pt-2 tabular-nums">
                <Row k={t.breakEven} v={even === null ? t.impossible : rupiah(even)} strong />
                <Row k={t.needed.replace('{m}', formatDecimal(s.targetMargin, lang) || '0')} v={need === null ? t.impossible : rupiah(need)} strong />
              </dl>
            </article>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t.marginHint}</p>
        {anyImpossible && <p className="text-xs font-semibold">{t.impossibleHint}</p>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{t.fees}</h2>
          <Button variant="secondary" onClick={() => setS(p => ({ ...p, fees: defaultFees(p.category) }))}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
        </div>
        <p className="text-sm text-muted-foreground">{t.feesHint}</p>
        <div className="grid gap-3 md:grid-cols-3">
          {PLATFORMS.map(p => (
            <fieldset key={p} data-testid={`fees-${p}`} className="min-w-0 space-y-3 border-2 border-border p-3">
              <legend className="px-1 font-bold">{PLATFORM_NAMES[p]}</legend>
              {s.fees[p].map(l => (
                <div key={l.id} role="group" aria-label={names[l.id]} className="space-y-1 border-b border-border pb-3 last:border-0">
                  <label className="flex items-start gap-2 text-sm font-semibold">
                    <input type="checkbox" checked={l.enabled} onChange={e => setFee(p, l.id, { enabled: e.target.checked })} className="mt-1 accent-accent" aria-label={`${t.use}: ${names[l.id]}`} />
                    <span>{names[l.id]}</span>
                  </label>
                  {l.enabled && (l.kind === 'fixed'
                    ? <RupiahNumber label={t.amount} value={l.amount} onChange={v => setFee(p, l.id, { amount: v })} />
                    : <div className="grid grid-cols-2 gap-2">
                        <DecimalInput label={t.rate} value={l.rate} onChange={v => setFee(p, l.id, { rate: Math.min(100, v) })} lang={lang} suffix="%" />
                        <RupiahNumber label={t.cap} value={l.cap} onChange={v => setFee(p, l.id, { cap: v })} hint={l.cap ? undefined : t.noCap} />
                      </div>)}
                  {l.enabled && notes[l.id] && <p className="text-xs text-muted-foreground">{notes[l.id]}</p>}
                  {l.enabled && SOURCES[p][l.id] && <a href={SOURCES[p][l.id]} target="_blank" rel="noopener noreferrer" className="text-xs underline">{t.source}</a>}
                </div>
              ))}
              <a href={OVERVIEW[p]} target="_blank" rel="noopener noreferrer" className="block text-xs font-semibold underline">{t.overview}</a>
            </fieldset>
          ))}
        </div>
      </section>
    </div>
  );
}

function Row({ k, v, strong, muted, bad }: { k: string; v: string; strong?: boolean; muted?: boolean; bad?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-bold' : ''} ${muted ? 'text-muted-foreground' : ''} ${bad ? 'text-red-700 dark:text-red-400' : ''}`}>
      <dt>{k}</dt><dd className="whitespace-nowrap">{v}</dd>
    </div>
  );
}
