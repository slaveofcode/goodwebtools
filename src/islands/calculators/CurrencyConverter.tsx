import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import {
  convert, crossRate, formatAmount, parseAmount, parseRates, withPegs, QUICK_CURRENCIES, SAR_PER_USD, type FxRates,
} from '@/tools/calculators/currency.lib';
import type { Lang } from '@/i18n/config';

const STORE_KEY = 'gwt.fx.rates.v1';

const TR = {
  en: {
    intro: 'Convert between the rupiah and other currencies with the daily reference rates of the European Central Bank. Only the rates are downloaded; the amounts you type stay in your browser.',
    amount: 'Amount', from: 'From', to: 'To', swap: 'Swap currencies',
    loading: 'Loading today’s rates…',
    live: (d: string) => `Reference rates from the European Central Bank (ECB), ${d}.`,
    stale: (d: string) => `The rate service could not be reached, so these are the last rates from the server (ECB, ${d}).`,
    offline: (d: string) => `You are offline or the rate service is down. Showing the last rates saved on this device (ECB, ${d}).`,
    error: 'Rates could not be loaded. Check your connection and try again.',
    retry: 'Try again',
    sarNote: `SAR is not published by the ECB; it is worked out from the official peg of ${SAR_PER_USD} riyal per US dollar.`,
    disclaimer: 'Reference rates are mid-market rates, updated on ECB working days around 16:00 CET. Banks and money changers add their own margin, so their buy and sell rates differ.',
    quick: 'Common currencies in rupiah', currency: 'Currency', inIdr: 'In rupiah', perRp: 'Rp1,000,000 buys',
  },
  id: {
    intro: 'Konversi rupiah ke mata uang lain dan sebaliknya dengan kurs referensi harian Bank Sentral Eropa (ECB). Hanya kurs yang diunduh; nominal yang Anda ketik tetap di browser Anda.',
    amount: 'Jumlah', from: 'Dari', to: 'Ke', swap: 'Tukar mata uang',
    loading: 'Memuat kurs hari ini…',
    live: (d: string) => `Kurs referensi dari Bank Sentral Eropa (ECB), ${d}.`,
    stale: (d: string) => `Layanan kurs tidak bisa dihubungi, jadi ini kurs terakhir dari server (ECB, ${d}).`,
    offline: (d: string) => `Anda sedang offline atau layanan kurs sedang gangguan. Menampilkan kurs terakhir yang tersimpan di perangkat ini (ECB, ${d}).`,
    error: 'Kurs tidak bisa dimuat. Periksa koneksi Anda lalu coba lagi.',
    retry: 'Coba lagi',
    sarNote: `Kurs SAR tidak diterbitkan ECB; dihitung dari patokan resmi ${SAR_PER_USD.toLocaleString('id-ID')} riyal per dolar AS.`,
    disclaimer: 'Kurs referensi adalah kurs tengah, diperbarui setiap hari kerja ECB sekitar pukul 16.00 CET. Bank dan money changer menambahkan selisih sendiri, jadi kurs jual dan beli mereka berbeda.',
    quick: 'Kurs mata uang populer dalam rupiah', currency: 'Mata uang', inIdr: 'Dalam rupiah', perRp: 'Rp1.000.000 dapat',
  },
};

type Status = 'loading' | 'live' | 'stale' | 'offline' | 'error';

function loadStored(): FxRates | null {
  try { return parseRates(JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')); } catch { return null; }
}
function store(r: FxRates) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(r)); } catch { /* storage full or blocked */ }
}

export default function CurrencyConverter({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [amount, setAmount] = useState('1');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('IDR');
  const [raw, setRaw] = useState<FxRates | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    const saved = loadStored();
    if (saved) setRaw(saved);
    fetch('/api/fx', { headers: { accept: 'application/json' } })
      .then(async res => {
        const body = parseRates(res.ok ? await res.json() : null);
        if (!body) throw new Error('bad rates');
        if (!alive) return;
        setRaw(body);
        store(body);
        setStatus(res.headers.get('x-fx-stale') ? 'stale' : 'live');
      })
      .catch(() => { if (alive) setStatus(saved ? 'offline' : 'error'); });
    return () => { alive = false; };
  }, [attempt]);

  const table = useMemo(() => (raw ? withPegs(raw) : null), [raw]);
  const locale = lang === 'id' ? 'id-ID' : 'en-GB';
  const names = useMemo(() => {
    try { return new Intl.DisplayNames([locale], { type: 'currency' }); } catch { return null; }
  }, [locale]);
  const nameOf = (c: string) => names?.of(c) ?? c;
  const codes = useMemo(() => (table ? Object.keys(table.rates).sort() : ['IDR', 'USD']), [table]);
  const dateText = table ? new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(table.date + 'T00:00:00Z')) : '';

  const value = parseAmount(amount, lang);
  const result = table ? convert(value, from, to, table) : null;
  const unit = table ? crossRate(from, to, table) : null;
  const usesSar = !!table?.derived.includes('SAR');

  const select = 'w-full border-2 border-border bg-background px-2 py-2 text-sm';
  const option = (c: string) => <option key={c} value={c}>{c} — {nameOf(c)}</option>;

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div className="space-y-1 text-sm sm:col-span-3">
          <label htmlFor={`${uid}-amount`} className="block font-semibold">{t.amount}</label>
          <input id={`${uid}-amount`} value={amount} onChange={e => setAmount(e.target.value)} inputMode="decimal" spellCheck={false} autoComplete="off"
            className="w-full border-2 border-border bg-muted p-3 text-lg tabular-nums" />
        </div>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-from`} className="block font-semibold">{t.from}</label>
          <select id={`${uid}-from`} value={from} onChange={e => setFrom(e.target.value)} className={select}>{codes.map(option)}</select>
        </div>
        <Button variant="secondary" aria-label={t.swap} title={t.swap} onClick={() => { setFrom(to); setTo(from); }} className="justify-self-center">
          <ArrowUpDown className="h-4 w-4 sm:rotate-90" />
        </Button>
        <div className="space-y-1 text-sm">
          <label htmlFor={`${uid}-to`} className="block font-semibold">{t.to}</label>
          <select id={`${uid}-to`} value={to} onChange={e => setTo(e.target.value)} className={select}>{codes.map(option)}</select>
        </div>
      </div>

      {status === 'error' && !table && (
        <div className="space-y-2">
          <Alert variant="error">{t.error}</Alert>
          <Button variant="secondary" onClick={() => { setStatus('loading'); setAttempt(a => a + 1); }}>{t.retry}</Button>
        </div>
      )}
      {status === 'loading' && !table && <p className="text-sm text-muted-foreground">{t.loading}</p>}

      {table && result != null && unit != null && (
        <div className="border-2 border-border bg-lime-100 p-4 text-black shadow-brutal dark:bg-lime-900/40 dark:text-white">
          <div className="text-xs font-bold uppercase tracking-wide">{formatAmount(value, from, lang)} =</div>
          <div data-testid="fx-result" className="break-words text-3xl font-black tabular-nums sm:text-4xl">{formatAmount(result, to, lang)}</div>
          <div data-testid="fx-unit" className="mt-1 text-xs opacity-80">1 {from} = {formatAmount(unit, to, lang)} · 1 {to} = {formatAmount(1 / unit, from, lang)}</div>
        </div>
      )}

      {table && (
        <p data-testid="fx-status" className={`text-xs ${status === 'offline' || status === 'stale' ? 'border-2 border-border bg-yellow-300 p-2 font-medium text-black' : 'text-muted-foreground'}`}>
          {status === 'offline' ? t.offline(dateText) : status === 'stale' ? t.stale(dateText) : t.live(dateText)}
        </p>
      )}

      {table && (
        <section className="space-y-2">
          <h3 className="text-sm font-bold">{t.quick}</h3>
          <div className="overflow-x-auto border-2 border-border">
            <table className="w-full text-right text-sm tabular-nums" data-testid="fx-quick">
              <thead className="bg-muted text-xs">
                <tr><th className="p-2 text-left">{t.currency}</th><th className="p-2">{t.inIdr}</th><th className="p-2">{t.perRp}</th></tr>
              </thead>
              <tbody>
                {QUICK_CURRENCIES.filter(c => table.rates[c]).map(c => {
                  const idr = crossRate(c, 'IDR', table) ?? 0;
                  return (
                    <tr key={c} className="border-t border-border">
                      <td className="p-2 text-left">
                        <button type="button" className="font-bold underline-offset-2 hover:underline" onClick={() => { setFrom(c); setTo('IDR'); }}>1 {c}</button>
                        <span className="block text-xs text-muted-foreground">{nameOf(c)}</span>
                      </td>
                      <td className="p-2">{formatAmount(idr, 'IDR', lang)}</td>
                      <td className="p-2">{formatAmount(1_000_000 / idr, c, lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {usesSar && <p className="text-xs text-muted-foreground">{t.sarNote}</p>}
      <p className="text-xs text-muted-foreground">{t.disclaimer}</p>
    </div>
  );
}
