import { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { rupiah } from '@/tools/calculators/money.lib';
import { pos } from '@/tools/calculators/calc-num';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { billText, calcBill, type Bill, type Item } from '@/tools/calculators/splitbill.lib';
import { RupiahNumber } from './RupiahNumber';
import { DecimalInput } from './DecimalInput';
import { CheckInput, Notice, Result, Row, Section, SelectInput, TextField } from './calc-ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Split a restaurant bill fairly. Add who was there and what was ordered, tick who shared each dish, and add the discount, service charge and tax. You see what everyone pays, exact to the last rupiah, and can copy it as a chat message. Kept only on your device.',
  title: 'Name of the meal (optional)', titleHint: 'Friday lunch', people: 'People', person: 'Person {n}', addPerson: 'Add a person', removePerson: 'Remove {x}',
  items: 'What was ordered', item: 'Item', price: 'Price each', qty: 'Qty', addItem: 'Add an item', removeItem: 'Remove item {n}', shared: 'Shared by', all: 'Everyone', extra: 'Discount, service and tax',
  discount: 'Discount', discountType: 'Discount type', service: 'Service charge', tax: 'Restaurant tax (PB1)', taxOnService: 'The tax is also charged on the service charge (usual)', other: 'Delivery, parking or tip (split equally)',
  receipt: 'Total on the receipt (optional)', receiptHint: 'Fill this in if the cashier rounded: the shares then add up to this amount.', paidBy: 'Who paid?', several: 'Several people paid', paid: 'Paid by {x}',
  total: 'Total bill', sum: 'All shares together: {x}', subtotal: 'Items', rounding: 'Rounding / difference from the receipt', shares: 'Everyone’s share', orders: 'ordered {x}', transfers: 'Who pays whom', even: 'Nobody owes anything.',
  missing: 'Still {x} not paid. Fill in who paid the rest.', tooMuch: '{x} too much was paid. Check the amounts.', copy: 'Copy for WhatsApp', preview: 'Message', reset: 'Start again', empty: 'Add an item with a price to see the shares.', confirm: 'Clear this bill?',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Bagi tagihan makan dengan adil. Tambahkan siapa saja yang ikut dan apa yang dipesan, centang siapa yang berbagi tiap menu, lalu isi diskon, service, dan pajak. Terlihat bagian tiap orang, pas sampai rupiah terakhir, dan bisa disalin sebagai pesan. Hanya tersimpan di perangkat Anda.',
    title: 'Nama acara (opsional)', titleHint: 'Makan siang Jumat', people: 'Orang', person: 'Orang {n}', addPerson: 'Tambah orang', removePerson: 'Hapus {x}',
    items: 'Pesanan', item: 'Menu', price: 'Harga satuan', qty: 'Jml', addItem: 'Tambah pesanan', removeItem: 'Hapus pesanan {n}', shared: 'Dibagi oleh', all: 'Semua', extra: 'Diskon, service, dan pajak',
    discount: 'Diskon', discountType: 'Jenis diskon', service: 'Biaya service', tax: 'Pajak restoran (PB1)', taxOnService: 'Pajak juga dihitung dari biaya service (umumnya begitu)', other: 'Ongkir, parkir, atau tip (dibagi rata)',
    receipt: 'Total di struk (opsional)', receiptHint: 'Isi jika kasir membulatkan: jumlah semua bagian akan sama dengan angka ini.', paidBy: 'Siapa yang membayar?', several: 'Beberapa orang membayar', paid: 'Dibayar {x}',
    total: 'Total tagihan', sum: 'Jumlah semua bagian: {x}', subtotal: 'Pesanan', rounding: 'Pembulatan / selisih dengan struk', shares: 'Bagian tiap orang', orders: 'pesan {x}', transfers: 'Siapa bayar ke siapa', even: 'Tidak ada yang berutang.',
    missing: 'Masih kurang {x}. Isi siapa yang membayar sisanya.', tooMuch: 'Kelebihan bayar {x}. Periksa angkanya.', copy: 'Salin untuk WhatsApp', preview: 'Pesan', reset: 'Mulai lagi', empty: 'Tambahkan pesanan dengan harga untuk melihat bagiannya.', confirm: 'Hapus tagihan ini?',
  },
};

interface State extends Bill { title: string }
const STORE = 'gwt:split-bill:v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const item = (): Item => ({ id: uid(), name: '', price: 0, qty: 1, by: [] });
const blank = (): State => ({
  title: '', people: [{ id: 'p1', name: '' }, { id: 'p2', name: '' }], items: [{ ...item(), id: 'i1' }],
  discountType: 'rp', discount: 0, service: 0, tax: 10, taxOnService: true, other: 0, receipt: 0, payer: 'p1', paid: {},
});

function clean(v: State | null): State {
  if (!v || typeof v !== 'object' || !Array.isArray(v.people) || !Array.isArray(v.items)) return blank();
  const people = v.people.slice(0, 50).map((p, i) => ({ id: String(p?.id ?? `p${i}`), name: String(p?.name ?? '').slice(0, 60) }));
  const ids = people.map(p => p.id);
  return {
    title: String(v.title ?? '').slice(0, 60), people,
    items: v.items.slice(0, 200).map((x, i) => ({ id: String(x?.id ?? `i${i}`), name: String(x?.name ?? '').slice(0, 60), price: pos(x?.price), qty: pos(x?.qty), by: Array.isArray(x?.by) ? x.by.filter(b => ids.includes(b)) : [] })),
    discountType: v.discountType === 'pct' ? 'pct' : 'rp', discount: pos(v.discount), service: pos(v.service), tax: pos(v.tax), taxOnService: v.taxOnService !== false, other: pos(v.other), receipt: pos(v.receipt),
    payer: v.payer === '' || ids.includes(v.payer) ? v.payer : ids[0] ?? '',
    paid: Object.fromEntries(ids.map(id => [id, pos(v.paid?.[id])])),
  };
}

export default function SplitBill({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [s, setS] = useState<State>(blank);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { setS(clean(loadJson<State>(STORE))); setLoaded(true); }, []);
  useEffect(() => { if (loaded) saveJson(STORE, s); }, [s, loaded]);

  const set = (p: Partial<State>) => setS(v => ({ ...v, ...p }));
  const setItem = (id: string, p: Partial<Item>) => setS(v => ({ ...v, items: v.items.map(x => (x.id === id ? { ...x, ...p } : x)) }));
  const named: State = useMemo(() => ({ ...s, people: s.people.map((p, i) => ({ ...p, name: p.name.trim() || t.person.replace('{n}', String(i + 1)) })) }), [s, t]);
  const name = (id: string) => named.people.find(p => p.id === id)?.name ?? '';
  const r = useMemo(() => calcBill(named), [named]);
  const text = billText(named, r, lang, s.title);

  const removePerson = (id: string) => setS(v => {
    const people = v.people.filter(p => p.id !== id);
    return { ...v, people, items: v.items.map(x => ({ ...x, by: x.by.filter(b => b !== id) })), payer: v.payer === id ? people[0]?.id ?? '' : v.payer };
  });
  // No ticks means everyone; ticking every name is stored the same way, so a person added later joins in.
  const toggle = (x: Item, id: string) => {
    const now = x.by.length ? x.by : s.people.map(p => p.id);
    const next = now.includes(id) ? now.filter(b => b !== id) : [...now, id];
    if (next.length) setItem(x.id, { by: next.length === s.people.length ? [] : next });
  };

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <TextField label={t.title} value={s.title} placeholder={t.titleHint} onChange={title => set({ title })} />

      <Section title={t.people}>
        <ul className="grid gap-2 sm:grid-cols-2">
          {s.people.map((p, i) => (
            <li key={p.id} className="flex items-stretch gap-2">
              <div className="min-w-0 flex-1"><TextField hideLabel label={t.person.replace('{n}', String(i + 1))} placeholder={t.person.replace('{n}', String(i + 1))} value={p.name} onChange={v => set({ people: s.people.map(q => (q.id === p.id ? { ...q, name: v } : q)) })} /></div>
              {s.people.length > 1 && <button type="button" aria-label={t.removePerson.replace('{x}', name(p.id))} onClick={() => removePerson(p.id)} className="border-2 border-border bg-muted px-2"><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        <Button variant="secondary" disabled={s.people.length >= 50} onClick={() => set({ people: [...s.people, { id: uid(), name: '' }] })}><Plus className="h-4 w-4" />{t.addPerson}</Button>
      </Section>

      <Section title={t.items}>
        <ul className="space-y-3">
          {s.items.map((x, i) => (
            <li key={x.id} data-testid="item" className="space-y-2 border-2 border-border p-3">
              <div className="grid grid-cols-[1fr_4rem_auto] items-end gap-2 sm:grid-cols-[2fr_1fr_4rem_auto]">
                <div className="col-span-3 sm:col-span-1"><TextField label={t.item} value={x.name} onChange={v => setItem(x.id, { name: v })} /></div>
                <RupiahNumber label={t.price} value={x.price} onChange={price => setItem(x.id, { price })} />
                <DecimalInput label={t.qty} value={x.qty} onChange={v => setItem(x.id, { qty: Math.min(999, Math.floor(v)) })} lang={lang} />
                <button type="button" aria-label={t.removeItem.replace('{n}', String(i + 1))} onClick={() => set({ items: s.items.filter(q => q.id !== x.id) })} className="border-2 border-border bg-muted p-2.5"><Trash2 className="h-4 w-4" /></button>
              </div>
              <div role="group" aria-label={t.shared} className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold">{t.shared}:</span>
                {named.people.map(p => {
                  const on = !x.by.length || x.by.includes(p.id);
                  return <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(x, p.id)} className={`max-w-full truncate border-2 border-border px-2 py-1 font-semibold ${on ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground line-through'}`}>{p.name}</button>;
                })}
                {x.by.length > 0 && <button type="button" onClick={() => setItem(x.id, { by: [] })} className="px-2 py-1 font-semibold underline">{t.all}</button>}
              </div>
            </li>
          ))}
        </ul>
        <Button variant="secondary" disabled={s.items.length >= 200} onClick={() => set({ items: [...s.items, item()] })}><Plus className="h-4 w-4" />{t.addItem}</Button>
      </Section>

      <Section title={t.extra}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            {s.discountType === 'rp' ? <RupiahNumber label={t.discount} value={s.discount} onChange={discount => set({ discount })} /> : <DecimalInput label={t.discount} value={s.discount} onChange={v => set({ discount: Math.min(100, v) })} lang={lang} />}
            <select aria-label={t.discountType} value={s.discountType} onChange={e => set({ discountType: e.target.value === 'pct' ? 'pct' : 'rp', discount: 0 })} className="border-2 border-border bg-muted p-2 text-sm"><option value="rp">Rp</option><option value="pct">%</option></select>
          </div>
          <DecimalInput label={t.service} value={s.service} onChange={v => set({ service: Math.min(100, v) })} lang={lang} suffix="%" />
          <DecimalInput label={t.tax} value={s.tax} onChange={v => set({ tax: Math.min(100, v) })} lang={lang} suffix="%" />
          <RupiahNumber label={t.other} value={s.other} onChange={other => set({ other })} />
          <RupiahNumber label={t.receipt} value={s.receipt} onChange={receipt => set({ receipt })} hint={t.receiptHint} />
          <SelectInput label={t.paidBy} value={s.payer} onChange={payer => set({ payer })} options={[...named.people.map(p => ({ value: p.id, label: p.name })), { value: '', label: t.several }]} />
        </div>
        <CheckInput label={t.taxOnService} checked={s.taxOnService} onChange={taxOnService => set({ taxOnService })} />
        {s.payer === '' && <div className="grid gap-3 sm:grid-cols-2">{named.people.map(p => <RupiahNumber key={p.id} label={t.paid.replace('{x}', p.name)} value={s.paid[p.id] ?? 0} onChange={v => set({ paid: { ...s.paid, [p.id]: v } })} />)}</div>}
      </Section>

      {r.total === 0 ? <p className="text-sm font-semibold" data-testid="empty">{t.empty}</p> : <>
        <Result testId="total" label={t.total} value={rupiah(r.total)} sub={t.sum.replace('{x}', rupiah(r.shares.reduce((a, x) => a + x.total, 0)))} />
        <dl className="space-y-1 border-2 border-border p-3">
          <Row k={t.subtotal} v={rupiah(r.subtotal)} />
          {r.discount > 0 && <Row k={t.discount} v={rupiah(-r.discount)} />}
          {r.service > 0 && <Row k={t.service} v={rupiah(r.service)} />}
          {r.tax > 0 && <Row k={t.tax} v={rupiah(r.tax)} />}
          {r.other > 0 && <Row k={t.other} v={rupiah(r.other)} />}
          {r.difference !== 0 && <Row k={t.rounding} v={rupiah(r.difference)} />}
        </dl>
        <Section title={t.shares}>
          <dl className="space-y-2 border-2 border-border p-3" data-testid="shares">{r.shares.map(x => <Row key={x.id} strong k={<span className="break-words">{name(x.id)}</span>} v={rupiah(x.total)} sub={t.orders.replace('{x}', rupiah(x.items))} />)}</dl>
        </Section>
        <Section title={t.transfers}>
          {r.unpaid !== 0 ? <Notice testId="unpaid">{(r.unpaid > 0 ? t.missing : t.tooMuch).replace('{x}', rupiah(Math.abs(r.unpaid)))}</Notice>
            : r.transfers.length === 0 ? <p className="text-sm">{t.even}</p>
              : <dl className="space-y-2 border-2 border-border p-3" data-testid="transfers">{r.transfers.map(x => <Row key={`${x.from}-${x.to}`} k={<span className="break-words">{name(x.from)} → {name(x.to)}</span>} v={rupiah(x.amount)} strong />)}</dl>}
        </Section>
        <details className="border-2 border-border p-3 text-sm"><summary className="cursor-pointer font-semibold">{t.preview}</summary><pre data-testid="message" className="mt-2 whitespace-pre-wrap break-words font-sans">{text}</pre></details>
      </>}
      <div className="flex flex-wrap gap-2">
        <CopyButton value={r.total ? text : ''} label={t.copy} />
        <Button variant="ghost" onClick={() => { if (window.confirm(t.confirm)) setS(blank()); }}><RotateCcw className="h-4 w-4" />{t.reset}</Button>
      </div>
    </div>
  );
}
