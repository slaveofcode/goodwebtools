import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Copy, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { rupiah } from '@/tools/calculators/money.lib';
import { formatDecimal } from '@/tools/calculators/decimal.lib';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import {
  UNITS, ROUNDINGS, calcHpp, chosenPrice, materialCost, priceFromMargin, priceFromMarkup, roundUp, breakEvenUnits, tierPrice,
  newMaterial, newRecipe, sampleRecipe, sanitizeRecipe, parseRecipes, exportRecipes, recipeCsv, type Material, type Recipe, type Unit,
} from '@/tools/calculators/hpp.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';

const en = {
  intro: 'Work out what one product really costs you to make (HPP) and what to charge for it. Add the materials you used, labour, overhead and how many you got; your recipes are saved on this device only.',
  recipe: 'Recipe', name: 'Recipe name', unnamed: 'Untitled recipe', add: 'New recipe', copy: 'Duplicate', copyOf: 'copy', del: 'Delete recipe', confirmDel: 'Delete this recipe?',
  materials: 'Materials for one batch', material: 'Material', price: 'Pack price', packSize: 'Pack size', packUnit: 'Pack unit', amount: 'Amount used', unit: 'Unit used', cost: 'Cost',
  addMaterial: 'Add material', removeMaterial: 'Remove material', cantCost: 'Can’t work this out: use units of the same kind and a pack size above 0.',
  batch: 'Labour, overhead & output', labour: 'Labour per batch', overhead: 'Overhead per batch (gas, power, rent share)', yieldQty: 'Units made per batch', waste: 'Waste or unsold',
  hpp: 'HPP per unit', matTotal: 'Materials', batchTotal: 'Batch cost', sellable: 'Units you can sell', needYield: 'Fix the materials marked above and enter how many units one batch makes.',
  priceTitle: 'Selling price', markup: 'Markup', margin: 'Margin', own: 'My own price', rounding: 'Round up to', noRounding: 'Whole rupiah', fromMarkup: 'Price from markup', fromMargin: 'Price from margin',
  markupNote: 'Cost × (1 + markup). Markup is a percentage of your cost.', marginNote: 'Cost ÷ (1 − margin). Margin is a percentage of the selling price.',
  explain: 'They are not the same: on a Rp10.000 cost, a 50% markup sells for Rp15.000 (a 33% margin), while a 50% margin sells for Rp20.000.',
  use: 'Use this price', noMargin: 'A margin of 100% or more is not possible.', profit: 'Profit per unit', realMargin: 'Margin after rounding',
  wholesale: 'Wholesale prices', minQty: 'From (units)', discount: 'Discount', wholesalePrice: 'Price per unit', addTier: 'Add a price level', removeTier: 'Remove price level', below: 'Below cost',
  breakEven: 'Break-even', fixed: 'Fixed cost per month (rent, salaries)', breakEvenText: 'Sell {n} units a month at {p} to cover it.', breakEvenNone: 'The price does not cover the cost, so you can’t break even.', fixedNote: 'Leave out costs you already counted per batch.',
  send: 'Use this HPP in the marketplace calculator', files: 'Save & share', export: 'Export all recipes (JSON)', import: 'Import recipes (JSON)', csv: 'Download this recipe (CSV)',
  badFile: 'This file is not an HPP recipe export.', imported: 'Recipes added: {n}',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Hitung modal sebenarnya untuk membuat satu produk (HPP) dan berapa harga jualnya. Isi bahan yang dipakai, tenaga kerja, overhead, dan jumlah hasilnya; resep Anda hanya disimpan di perangkat ini.',
    recipe: 'Resep', name: 'Nama resep', unnamed: 'Resep tanpa nama', add: 'Resep baru', copy: 'Gandakan', copyOf: 'salinan', del: 'Hapus resep', confirmDel: 'Hapus resep ini?',
    materials: 'Bahan untuk satu batch', material: 'Bahan', price: 'Harga beli', packSize: 'Isi kemasan', packUnit: 'Satuan kemasan', amount: 'Jumlah dipakai', unit: 'Satuan dipakai', cost: 'Biaya',
    addMaterial: 'Tambah bahan', removeMaterial: 'Hapus bahan', cantCost: 'Tidak bisa dihitung: pakai satuan yang sejenis dan isi kemasan di atas 0.',
    batch: 'Tenaga kerja, overhead & hasil', labour: 'Tenaga kerja per batch', overhead: 'Overhead per batch (gas, listrik, porsi sewa)', yieldQty: 'Jumlah hasil per batch', waste: 'Susut atau tidak terjual',
    hpp: 'HPP per unit', matTotal: 'Bahan', batchTotal: 'Biaya per batch', sellable: 'Jumlah yang bisa dijual', needYield: 'Perbaiki bahan yang ditandai di atas dan isi jumlah hasil satu batch.',
    priceTitle: 'Harga jual', markup: 'Markup', margin: 'Margin', own: 'Harga saya sendiri', rounding: 'Bulatkan ke atas', noRounding: 'Rupiah utuh', fromMarkup: 'Harga dari markup', fromMargin: 'Harga dari margin',
    markupNote: 'Modal × (1 + markup). Markup adalah persentase dari modal.', marginNote: 'Modal ÷ (1 − margin). Margin adalah persentase dari harga jual.',
    explain: 'Keduanya berbeda: dengan modal Rp10.000, markup 50% dijual Rp15.000 (margin 33%), sedangkan margin 50% dijual Rp20.000.',
    use: 'Pakai harga ini', noMargin: 'Margin 100% atau lebih tidak mungkin.', profit: 'Laba per unit', realMargin: 'Margin setelah pembulatan',
    wholesale: 'Harga grosir', minQty: 'Mulai (unit)', discount: 'Diskon', wholesalePrice: 'Harga per unit', addTier: 'Tambah tingkat harga', removeTier: 'Hapus tingkat harga', below: 'Di bawah modal',
    breakEven: 'Titik impas', fixed: 'Biaya tetap per bulan (sewa, gaji)', breakEvenText: 'Jual {n} unit sebulan dengan harga {p} untuk menutupnya.', breakEvenNone: 'Harga belum menutup modal, jadi tidak bisa impas.', fixedNote: 'Jangan masukkan biaya yang sudah dihitung per batch.',
    send: 'Pakai HPP ini di kalkulator marketplace', files: 'Simpan & bagikan', export: 'Ekspor semua resep (JSON)', import: 'Impor resep (JSON)', csv: 'Unduh resep ini (CSV)',
    badFile: 'File ini bukan ekspor resep HPP.', imported: 'Resep ditambahkan: {n}',
  },
};
const UNIT_NAMES: Record<Lang, Partial<Record<Unit, string>>> = { en: { ons: 'ons (100 g)', dozen: 'dozen' }, id: { dozen: 'lusin' } };

const STORE = 'gwt:hpp-calculator:v1';
const box = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';

export default function HppCalculator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [recipes, setRecipes] = useState<Recipe[]>(() => [{ ...sampleRecipe(lang), id: 'example' }]);
  const [currentId, setCurrentId] = useState('example');
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const saved = loadJson<{ recipes?: unknown[]; currentId?: string }>(STORE);
    if (Array.isArray(saved?.recipes) && saved.recipes.length) {
      const list = saved.recipes.map(sanitizeRecipe);
      setRecipes(list);
      setCurrentId(list.some(r => r.id === saved.currentId) ? saved.currentId! : list[0].id);
    }
    setLoaded(true);
  }, []);
  useEffect(() => { if (loaded) saveJson(STORE, { recipes, currentId }); }, [recipes, currentId, loaded]);

  const r = recipes.find(x => x.id === currentId) ?? recipes[0];
  const set = (patch: Partial<Recipe>) => setRecipes(list => list.map(x => (x.id === r.id ? { ...x, ...patch } : x)));
  const setMaterial = (i: number, patch: Partial<Material>) => set({ materials: r.materials.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const addRecipe = (x: Recipe) => { setRecipes(list => [...list, x]); setCurrentId(x.id); };
  const remove = () => {
    if (!window.confirm(t.confirmDel)) return;
    const rest = recipes.filter(x => x.id !== r.id);
    const next = rest.length ? rest : [newRecipe()];
    setRecipes(next);
    setCurrentId(next[0].id);
  };
  const load = (text: string) => {
    const list = parseRecipes(text);
    if (!list) { setMessage({ ok: false, text: t.badFile }); return; }
    setRecipes(old => [...old, ...list]);
    setCurrentId(list[0].id);
    setMessage({ ok: true, text: t.imported.replace('{n}', String(list.length)) });
  };

  const h = useMemo(() => calcHpp(r), [r]);
  const cost = h.unit;
  const fromMarkup = cost === null ? null : roundUp(priceFromMarkup(cost, r.markup), r.rounding);
  const rawMargin = cost === null ? null : priceFromMargin(cost, r.margin);
  const fromMargin = rawMargin === null ? null : roundUp(rawMargin, r.rounding);
  const price = cost === null ? null : chosenPrice(r, cost);
  const pct = (m: number | null) => (m === null ? '–' : `${formatDecimal(Math.round(m * 1000) / 10, lang)}%`);
  const units = cost !== null && price !== null ? breakEvenUnits(r.monthlyFixed, price, cost) : null;
  const unitName = (u: Unit) => UNIT_NAMES[lang]?.[u] ?? u;
  const unitOptions = UNITS.map(u => <option key={u} value={u}>{unitName(u)}</option>);
  const slug = (r.name || 'hpp').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'hpp';

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <section className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.recipe}</span>
            <select value={r.id} onChange={e => setCurrentId(e.target.value)} className={box} data-testid="recipe-select">
              {recipes.map(x => <option key={x.id} value={x.id}>{x.name || t.unnamed}</option>)}
            </select></label>
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.name}</span>
            <input value={r.name} maxLength={200} onChange={e => set({ name: e.target.value })} className={box} /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => addRecipe(newRecipe())}><Plus className="h-4 w-4" />{t.add}</Button>
          <Button variant="secondary" onClick={() => addRecipe({ ...structuredClone(r), id: newRecipe().id, name: `${r.name || t.unnamed} (${t.copyOf})` })}><Copy className="h-4 w-4" />{t.copy}</Button>
          <Button variant="secondary" onClick={remove}><Trash2 className="h-4 w-4" />{t.del}</Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.materials}</h2>
        {r.materials.map((m, i) => {
          const c = materialCost(m);
          return (
            <div key={`${r.id}-${i}`} role="group" aria-label={`${t.material} ${i + 1}`} className="space-y-2 border-2 border-border p-3">
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-[1.6fr_1.2fr_.8fr_.8fr_.8fr_.8fr]">
                <label className="col-span-2 block min-w-0 space-y-1 text-sm lg:col-span-1"><span className="block font-semibold">{t.material}</span>
                  <input value={m.name} maxLength={200} onChange={e => setMaterial(i, { name: e.target.value })} className={box} /></label>
                <div className="col-span-2 lg:col-span-1"><RupiahNumber label={t.price} value={m.price} onChange={v => setMaterial(i, { price: v })} /></div>
                <DecimalInput label={t.packSize} value={m.packSize} onChange={v => setMaterial(i, { packSize: v })} lang={lang} />
                <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.packUnit}</span>
                  <select value={m.packUnit} onChange={e => setMaterial(i, { packUnit: e.target.value as Unit })} className={box}>{unitOptions}</select></label>
                <DecimalInput label={t.amount} value={m.amount} onChange={v => setMaterial(i, { amount: v })} lang={lang} />
                <label className="block min-w-0 space-y-1 text-sm"><span className="block font-semibold">{t.unit}</span>
                  <select value={m.unit} onChange={e => setMaterial(i, { unit: e.target.value as Unit })} className={box}>{unitOptions}</select></label>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                {c === null
                  ? <span role="alert" className="font-semibold text-red-700 dark:text-red-400">{t.cantCost}</span>
                  : <span>{t.cost}: <b className="tabular-nums">{rupiah(c)}</b></span>}
                <button type="button" aria-label={`${t.removeMaterial} ${i + 1}`} onClick={() => set({ materials: r.materials.filter((_, j) => j !== i) })} className="border-2 border-border p-2 hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          );
        })}
        <Button variant="secondary" onClick={() => set({ materials: [...r.materials, newMaterial()] })}><Plus className="h-4 w-4" />{t.addMaterial}</Button>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.batch}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <RupiahNumber label={t.labour} value={r.labour} onChange={v => set({ labour: v })} />
          <RupiahNumber label={t.overhead} value={r.overhead} onChange={v => set({ overhead: v })} />
          <DecimalInput label={t.yieldQty} value={r.yieldQty} onChange={v => set({ yieldQty: v })} lang={lang} />
          <DecimalInput label={t.waste} value={r.wastePct} onChange={v => set({ wastePct: Math.min(100, v) })} lang={lang} suffix="%" />
        </div>
        <div data-testid="hpp-result" className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
          <div className="text-xs font-bold uppercase tracking-wide">{t.hpp}</div>
          <div className="text-3xl font-black tabular-nums sm:text-4xl">{cost === null ? '–' : rupiah(cost)}</div>
          <div className="mt-1 text-xs">{t.matTotal} {rupiah(h.materials)} · {t.batchTotal} {rupiah(h.batch)} · {t.sellable} {formatDecimal(Math.round(h.sellable * 100) / 100, lang)}</div>
          {cost === null && <p className="mt-1 text-sm font-semibold">{t.needYield}</p>}
        </div>
        {cost !== null && cost > 0 && (
          <a data-testid="send-hpp" href={`${localizePath('/tools/marketplace-profit', lang)}#hpp=${Math.ceil(cost - 1e-9)}`} className="inline-flex items-center gap-2 text-sm font-bold underline">
            {t.send}<ArrowRight className="h-4 w-4" />
          </a>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.priceTitle}</h2>
        <p className="text-sm text-muted-foreground">{t.explain}</p>
        <label className="block max-w-xs space-y-1 text-sm"><span className="block font-semibold">{t.rounding}</span>
          <select value={r.rounding} onChange={e => set({ rounding: Number(e.target.value) })} className={box}>
            {ROUNDINGS.map(n => <option key={n} value={n}>{n ? rupiah(n) : t.noRounding}</option>)}
          </select></label>
        <div className="grid gap-3 md:grid-cols-3">
          <PriceCard id="markup" title={t.fromMarkup} note={t.markupNote} price={fromMarkup} picked={r.basis === 'markup'} onPick={() => set({ basis: 'markup' })} use={t.use}>
            <DecimalInput label={t.markup} value={r.markup} onChange={v => set({ markup: v })} lang={lang} suffix="%" />
          </PriceCard>
          <PriceCard id="margin" title={t.fromMargin} note={r.margin >= 100 ? t.noMargin : t.marginNote} price={fromMargin} picked={r.basis === 'margin'} onPick={() => set({ basis: 'margin' })} use={t.use}>
            <DecimalInput label={t.margin} value={r.margin} onChange={v => set({ margin: v })} lang={lang} suffix="%" />
          </PriceCard>
          <PriceCard id="own" title={t.own} price={r.ownPrice || null} picked={r.basis === 'own'} onPick={() => set({ basis: 'own' })} use={t.use}>
            <RupiahNumber label={t.own} value={r.ownPrice} onChange={v => set({ ownPrice: v, basis: 'own' })} />
          </PriceCard>
        </div>
        {cost !== null && price !== null && price > 0 && (
          <p data-testid="price-summary" className="text-sm">
            {t.priceTitle}: <b>{rupiah(price)}</b> · {t.profit}: <b className={price < cost ? 'text-red-700 dark:text-red-400' : ''}>{rupiah(price - cost)}</b> · {t.realMargin}: <b>{pct((price - cost) / price)}</b>
          </p>
        )}
      </section>

      {cost !== null && price !== null && price > 0 && (
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-3">
            <h2 className="text-lg font-bold">{t.wholesale}</h2>
            {r.tiers.map((x, i) => {
              const p = tierPrice(price, cost, x.discount);
              const setTier = (patch: Partial<typeof x>) => set({ tiers: r.tiers.map((y, j) => (j === i ? { ...y, ...patch } : y)) });
              return (
                <div key={`${r.id}-${i}`} role="group" aria-label={`${t.wholesale} ${i + 1}`} className="space-y-2 border-2 border-border p-3">
                  <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                    <DecimalInput label={t.minQty} value={x.minQty} onChange={v => setTier({ minQty: v })} lang={lang} />
                    <DecimalInput label={t.discount} value={x.discount} onChange={v => setTier({ discount: Math.min(100, v) })} lang={lang} suffix="%" />
                    <button type="button" aria-label={`${t.removeTier} ${i + 1}`} onClick={() => set({ tiers: r.tiers.filter((_, j) => j !== i) })} className="border-2 border-border p-2.5 hover:bg-muted"><Trash2 className="h-4 w-4" /></button>
                  </div>
                  <p className="text-sm">{t.wholesalePrice}: <b>{rupiah(p.price)}</b> · {t.profit}: <b>{rupiah(p.profit)}</b> · {t.margin}: <b>{pct(p.margin)}</b>
                    {p.profit < 0 && <span className="font-bold text-red-700 dark:text-red-400"> — {t.below}</span>}</p>
                </div>
              );
            })}
            <Button variant="secondary" onClick={() => set({ tiers: [...r.tiers, { minQty: (r.tiers.at(-1)?.minQty ?? 6) * 2, discount: Math.min(100, (r.tiers.at(-1)?.discount ?? 5) + 5) }] })}><Plus className="h-4 w-4" />{t.addTier}</Button>
          </div>
          <div className="min-w-0 space-y-3">
            <h2 className="text-lg font-bold">{t.breakEven}</h2>
            <RupiahNumber label={t.fixed} value={r.monthlyFixed} onChange={v => set({ monthlyFixed: v })} hint={t.fixedNote} />
            {r.monthlyFixed > 0 && <p data-testid="break-even" className="border-2 border-border p-3 text-sm font-semibold">
              {units === null ? t.breakEvenNone : t.breakEvenText.replace('{n}', units.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US')).replace('{p}', rupiah(price))}</p>}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{t.files}</h2>
        <div className="flex flex-wrap gap-2">
          <DownloadTextButton text={exportRecipes(recipes)} filename="hpp-recipes.json" mime="application/json" label={t.export} />
          <LoadFileButton onLoad={load} accept=".json,application/json" label={t.import} />
          <DownloadTextButton text={'\uFEFF' + recipeCsv(r, lang)} filename={`${slug}.csv`} mime="text/csv;charset=utf-8" label={t.csv} />
        </div>
        {message && <Alert variant={message.ok ? 'success' : 'error'}>{message.text}</Alert>}
      </section>
    </div>
  );
}

function PriceCard({ id, title, note, price, picked, onPick, use, children }: {
  id: string; title: string; note?: string; price: number | null; picked: boolean; onPick: () => void; use: string; children: React.ReactNode;
}) {
  return (
    <div data-testid={`price-${id}`} className={`min-w-0 space-y-2 border-2 border-border p-3 ${picked ? 'shadow-brutal' : ''}`}>
      {children}
      <div className="text-xs font-bold uppercase">{title}</div>
      <div className="text-2xl font-black tabular-nums">{price === null ? '–' : rupiah(price)}</div>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name="hpp-basis" checked={picked} onChange={onPick} className="accent-accent" />{use}</label>
    </div>
  );
}
