import { useEffect, useId, useState } from 'react';
import { Dices, Coins, Hash, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { CopyButton } from '@/components/ui/CopyButton';
import { DICE_SIDES, flipCoins, randomNumbers, rollDice, type Coin, type RandomError } from '@/tools/calculators/random.lib';
import type { Lang } from '@/i18n/config';

type Tab = 'numbers' | 'dice' | 'coins';

const TR = {
  en: {
    intro: 'Pick random numbers, roll dice or flip coins. Uses your browser’s cryptographic random source, so every result is fair. Nothing is sent anywhere.',
    tabs: { numbers: 'Numbers', dice: 'Dice', coins: 'Coin flip' } as Record<Tab, string>,
    min: 'From', max: 'To', count: 'How many', unique: 'No repeats', sort: 'Sort from low to high',
    generate: 'Generate', roll: 'Roll', flip: 'Flip',
    dice: 'Number of dice', sides: 'Kind of die', total: 'Total', coins: 'Number of coins',
    heads: 'Heads', tails: 'Tails', H: 'Heads', T: 'Tails',
    history: 'Last results', clear: 'Clear', empty: 'Nothing yet.', copy: 'Copy numbers',
    errors: {
      notWhole: 'Use whole numbers only (no decimals).',
      count: 'Pick between 1 and 10,000 numbers.',
      notEnough: 'There are not enough different numbers in this range for “no repeats”. Widen the range or ask for fewer.',
      range: 'This range is too large. Keep it within about 4 billion numbers.',
    } as Record<RandomError, string>,
  },
  id: {
    intro: 'Pilih angka acak, lempar dadu, atau lempar koin. Memakai sumber acak kriptografis di browser Anda, jadi setiap hasilnya adil. Tidak ada yang dikirim ke mana pun.',
    tabs: { numbers: 'Angka', dice: 'Dadu', coins: 'Lempar koin' } as Record<Tab, string>,
    min: 'Dari', max: 'Sampai', count: 'Berapa angka', unique: 'Tanpa angka kembar', sort: 'Urutkan dari kecil ke besar',
    generate: 'Acak', roll: 'Lempar', flip: 'Lempar',
    dice: 'Jumlah dadu', sides: 'Jenis dadu', total: 'Total', coins: 'Jumlah koin',
    heads: 'Gambar', tails: 'Angka', H: 'Gambar', T: 'Angka',
    history: 'Hasil terakhir', clear: 'Hapus', empty: 'Belum ada.', copy: 'Salin angka',
    errors: {
      notWhole: 'Gunakan bilangan bulat saja (tanpa desimal).',
      count: 'Pilih antara 1 sampai 10.000 angka.',
      notEnough: 'Rentang ini tidak punya cukup angka berbeda untuk “tanpa angka kembar”. Perlebar rentangnya atau minta lebih sedikit.',
      range: 'Rentang ini terlalu besar. Batasi sekitar 4 miliar angka.',
    } as Record<RandomError, string>,
  },
};

interface Entry { id: number; tab: Tab; text: string }
const HISTORY_KEY = 'gwt:random-generator:history';

export default function RandomGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const uid = useId();
  const [tab, setTab] = useState<Tab>('numbers');
  const [min, setMin] = useState('1');
  const [max, setMax] = useState('100');
  const [count, setCount] = useState('1');
  const [unique, setUnique] = useState(true);
  const [sort, setSort] = useState(false);
  const [numbers, setNumbers] = useState<number[]>([]);
  const [error, setError] = useState<RandomError | ''>('');
  const [diceN, setDiceN] = useState(2);
  const [sides, setSides] = useState(6);
  const [dice, setDice] = useState<{ rolls: number[]; total: number } | null>(null);
  const [coinN, setCoinN] = useState('1');
  const [coins, setCoins] = useState<{ flips: Coin[]; heads: number; tails: number } | null>(null);
  const [spin, setSpin] = useState(0); // bumps on each result to replay the animation
  const [history, setHistory] = useState<Entry[]>([]);

  useEffect(() => {
    try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); if (Array.isArray(h)) setHistory(h.slice(0, 10)); } catch { /* ignore */ }
  }, []);
  const remember = (e: Omit<Entry, 'id'>) => {
    setSpin(s => s + 1);
    setHistory(h => {
      const next = [{ ...e, id: Date.now() + Math.random() }, ...h].slice(0, 10);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const nf = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en');

  const genNumbers = () => {
    const r = randomNumbers({ min: Number(min), max: Number(max), count: Number(count), unique, sort });
    if (!r.ok) { setError(r.error); return; }
    setError('');
    setNumbers(r.numbers);
    remember({ tab: 'numbers', text: r.numbers.length > 20 ? `${r.numbers.slice(0, 20).join(', ')}, … (${r.numbers.length})` : r.numbers.join(', ') });
  };
  const doRoll = () => {
    const r = rollDice(diceN, sides);
    setDice(r);
    remember({ tab: 'dice', text: `${diceN}d${sides}: ${r.rolls.join(' + ')} = ${r.total}` });
  };
  const doFlip = () => {
    const r = flipCoins(Number(coinN) || 1);
    setCoins(r);
    remember({ tab: 'coins', text: `${t.heads} ${r.heads} · ${t.tails} ${r.tails}` });
  };

  const input = 'w-full border-2 border-border bg-muted p-2 text-sm tabular-nums';
  const anim = 'motion-safe:animate-[gwt-pop_0.45s_ease-out]';
  const tile = 'flex h-14 w-14 items-center justify-center border-2 border-border bg-background text-2xl font-black tabular-nums shadow-brutal-sm';

  return (
    <div className="space-y-5">
      <style>{'@keyframes gwt-pop{0%{transform:rotate(-25deg) scale(.6);opacity:.3}70%{transform:rotate(8deg) scale(1.08)}100%{transform:none;opacity:1}}'}</style>
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div role="tablist" className="flex flex-wrap gap-1">
        {(['numbers', 'dice', 'coins'] as const).map(k => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 border-2 px-3 py-1 text-sm font-medium transition-all ${tab === k ? 'border-border bg-accent text-accent-foreground shadow-brutal' : 'border-border hover:shadow-brutal'}`}>
            {k === 'numbers' ? <Hash className="h-4 w-4" /> : k === 'dice' ? <Dices className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
            {t.tabs[k]}
          </button>
        ))}
      </div>

      {tab === 'numbers' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {([[t.min, min, setMin, 'min'], [t.max, max, setMax, 'max'], [t.count, count, setCount, 'count']] as const).map(([label, v, set, k]) => (
              <div key={k} className="space-y-1 text-sm">
                <label htmlFor={`${uid}-${k}`} className="block font-semibold">{label}</label>
                <input id={`${uid}-${k}`} value={v} onChange={e => set(e.target.value.replace(/[^\d-]/g, ''))} inputMode="numeric" className={input} />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={unique} onChange={e => setUnique(e.target.checked)} className="h-4 w-4 accent-accent" />{t.unique}</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={sort} onChange={e => setSort(e.target.checked)} className="h-4 w-4 accent-accent" />{t.sort}</label>
          </div>
          <Button onClick={genNumbers}><Hash className="h-4 w-4" />{t.generate}</Button>
          {error && <Alert variant="error">{t.errors[error]}</Alert>}
          {numbers.length > 0 && !error && (
            <div className="space-y-2">
              <div key={spin} data-testid="numbers" className={`flex flex-wrap gap-2 ${numbers.length <= 12 ? anim : ''}`}>
                {numbers.map((n, i) => (
                  <span key={i} className={`${numbers.length === 1 ? 'px-6 py-3 text-5xl' : 'px-3 py-1 text-lg'} border-2 border-border bg-lime-100 font-black tabular-nums text-black dark:bg-lime-900/40 dark:text-white`}>{nf(n)}</span>
                ))}
              </div>
              {numbers.length > 1 && <CopyButton value={numbers.join(', ')} label={t.copy} />}
            </div>
          )}
        </div>
      )}

      {tab === 'dice' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 text-sm">
              <label htmlFor={`${uid}-dn`} className="block font-semibold">{t.dice}</label>
              <select id={`${uid}-dn`} value={diceN} onChange={e => setDiceN(Number(e.target.value))} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div className="space-y-1 text-sm">
              <label htmlFor={`${uid}-ds`} className="block font-semibold">{t.sides}</label>
              <select id={`${uid}-ds`} value={sides} onChange={e => setSides(Number(e.target.value))} className="w-full border-2 border-border bg-background px-2 py-2 text-sm">
                {DICE_SIDES.map(s => <option key={s} value={s}>d{s}</option>)}
              </select>
            </div>
          </div>
          <Button onClick={doRoll}><Dices className="h-4 w-4" />{t.roll}</Button>
          {dice && (
            <div className="space-y-2">
              <div key={spin} data-testid="dice" className={`flex flex-wrap gap-2 ${anim}`}>
                {dice.rolls.map((n, i) => <span key={i} className={tile}>{n}</span>)}
              </div>
              <div className="text-sm">{t.total}: <span data-testid="dice-total" className="text-2xl font-black tabular-nums">{dice.total}</span></div>
            </div>
          )}
        </div>
      )}

      {tab === 'coins' && (
        <div className="space-y-4">
          <div className="max-w-[12rem] space-y-1 text-sm">
            <label htmlFor={`${uid}-cn`} className="block font-semibold">{t.coins}</label>
            <input id={`${uid}-cn`} value={coinN} onChange={e => setCoinN(e.target.value.replace(/\D/g, '').slice(0, 3))} inputMode="numeric" className={input} />
          </div>
          <Button onClick={doFlip}><Coins className="h-4 w-4" />{t.flip}</Button>
          {coins && (
            <div className="space-y-3">
              <div key={spin} data-testid="coins" className={`flex flex-wrap gap-1.5 ${anim}`}>
                {coins.flips.map((f, i) => (
                  <span key={i} title={t[f]} className={`flex items-center justify-center rounded-full border-2 border-border font-black ${coins.flips.length === 1 ? 'h-24 w-24 text-base' : 'h-10 w-10 text-[10px]'} ${f === 'H' ? 'bg-yellow-300 text-black' : 'bg-slate-300 text-black'}`}>
                    {coins.flips.length === 1 ? t[f] : t[f].slice(0, 1)}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="border-2 border-border p-3 text-center"><div data-testid="heads" className="text-2xl font-black tabular-nums">{coins.heads}</div><div className="text-xs text-muted-foreground">{t.heads}</div></div>
                <div className="border-2 border-border p-3 text-center"><div data-testid="tails" className="text-2xl font-black tabular-nums">{coins.tails}</div><div className="text-xs text-muted-foreground">{t.tails}</div></div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2 border-t-2 border-border pt-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">{t.history}</h3>
          {history.length > 0 && (
            <Button variant="ghost" onClick={() => { setHistory([]); try { localStorage.removeItem(HISTORY_KEY); } catch { /* ignore */ } }}>
              <Trash2 className="h-4 w-4" />{t.clear}
            </Button>
          )}
        </div>
        {history.length === 0 ? <p className="text-xs text-muted-foreground">{t.empty}</p> : (
          <ol data-testid="history" className="space-y-1 text-sm">
            {history.map(h => (
              <li key={h.id} className="flex gap-2 break-all"><span className="shrink-0 text-xs font-bold uppercase text-muted-foreground">{t.tabs[h.tab]}</span><span className="tabular-nums">{h.text}</span></li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
