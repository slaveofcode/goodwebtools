import { useCallback, useEffect, useRef, useState } from 'react';
import { Anchor, Apple, Banana, Bell, Bike, Bird, Car, Cat, Cherry, CloudRain, Dog, Fish, Flower2, Gift, Heart, Key, Moon, Music, Plane, RotateCcw, Rocket, Star, Sun, TreePine, Umbrella, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Choice } from '@/islands/documents/DocFields';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { SIZES, done, flip, settle, setup, stars, type Memory, type Size } from '@/tools/games/memory.lib';
import { GAME_LABELS, Stage, Stat, clock, gameButton, useSeconds } from './ui';
import type { Lang } from '@/i18n/config';

/** Each picture has its own colour as well as shape. */
const PICTURES: [LucideIcon, string, string, string][] = [
  [Apple, '#dc2626', 'apple', 'apel'], [Banana, '#ca8a04', 'banana', 'pisang'], [Cherry, '#be123c', 'cherries', 'ceri'], [Fish, '#0284c7', 'fish', 'ikan'], [Cat, '#ea580c', 'cat', 'kucing'], [Dog, '#92400e', 'dog', 'anjing'],
  [Bird, '#0d9488', 'bird', 'burung'], [Car, '#2563eb', 'car', 'mobil'], [Bike, '#16a34a', 'bicycle', 'sepeda'], [Plane, '#475569', 'plane', 'pesawat'], [Rocket, '#9333ea', 'rocket', 'roket'], [Anchor, '#1e3a8a', 'anchor', 'jangkar'],
  [Sun, '#f59e0b', 'sun', 'matahari'], [Moon, '#4338ca', 'moon', 'bulan'], [Star, '#eab308', 'star', 'bintang'], [CloudRain, '#0ea5e9', 'rain', 'hujan'], [Umbrella, '#c026d3', 'umbrella', 'payung'], [TreePine, '#15803d', 'tree', 'pohon'],
  [Flower2, '#db2777', 'flower', 'bunga'], [Heart, '#e11d48', 'heart', 'hati'], [Music, '#7c3aed', 'music', 'musik'], [Gift, '#b91c1c', 'gift', 'kado'], [Key, '#a16207', 'key', 'kunci'], [Bell, '#c2410c', 'bell', 'lonceng'],
];
const en = {
  intro: 'Turn over two cards at a time and find the pairs. Remember where you saw each picture. Alone against the clock, or two players in turn.',
  size: 'Cards', players: 'Players', p1: '1 player', p2: '2 players', time: 'Time', tries: 'Tries', best: 'Fewest tries', newGame: 'New game', player: 'Player {n}', turn: 'Player {n} to play', board: 'Cards', card: 'Card {n}: {v}', closed: 'closed', found: 'found',
  won: 'All pairs found!', wonText: '{n} tries in {t}.', wins: 'Player {n} wins!', draw: 'A draw!', rating: '{n} of 3 stars', keys: 'Keyboard: arrows to move, Enter to turn a card.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buka dua kartu sekaligus dan temukan pasangannya. Ingat di mana Anda melihat tiap gambar. Main sendiri melawan waktu, atau berdua bergantian.',
    size: 'Kartu', players: 'Pemain', p1: '1 pemain', p2: '2 pemain', time: 'Waktu', tries: 'Percobaan', best: 'Paling sedikit', newGame: 'Main baru', player: 'Pemain {n}', turn: 'Giliran pemain {n}', board: 'Kartu', card: 'Kartu {n}: {v}', closed: 'tertutup', found: 'sudah ditemukan',
    won: 'Semua pasangan ketemu!', wonText: '{n} percobaan dalam {t}.', wins: 'Pemain {n} menang!', draw: 'Seri!', rating: '{n} dari 3 bintang', keys: 'Keyboard: panah untuk berpindah, Enter untuk membuka kartu.',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const STORE = 'gwt:memory-game:v1';
const COLS: Record<Size, number> = { 12: 4, 16: 4, 20: 5, 24: 6, 36: 6 };
/** Columns on a narrow screen, so that cards stay large enough to tap. */
const NARROW: Record<Size, number> = { 12: 3, 16: 4, 20: 4, 24: 4, 36: 6 };

export default function MemoryGame({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [size, setSize] = useState<Size>(16);
  const [players, setPlayers] = useState<1 | 2>(1);
  const [g, setG] = useState<Memory | null>(null);
  const [best, setBest] = useState<Record<string, number>>({});
  const [narrow, setNarrow] = useState(false);
  const [cur, setCur] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const over = !!g && done(g);
  const [seconds, setSeconds] = useSeconds(!!g && !over && (g.tries > 0 || g.open.length > 0));

  const fresh = useCallback((n: Size, p: 1 | 2) => { setG(setup(n, p, PICTURES.length)); setSeconds(0); setCur(0); }, [setSeconds]);
  useEffect(() => {
    const s = loadJson<{ size: Size; players: 1 | 2; best: Record<string, unknown> }>(STORE), n = SIZES.includes(s?.size as Size) ? s!.size : 16, p = s?.players === 2 ? 2 : 1;
    setSize(n); setPlayers(p); fresh(n, p);
    if (s?.best && typeof s.best === 'object') setBest(Object.fromEntries(Object.entries(s.best).filter((e): e is [string, number] => typeof e[1] === 'number')));
    const q = window.matchMedia('(max-width: 639px)'), on = () => setNarrow(q.matches);
    on(); q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, [fresh]);
  const choose = (n: Size, p: 1 | 2) => { setSize(n); setPlayers(p); fresh(n, p); saveJson(STORE, { size: n, players: p, best }); };
  useEffect(() => {
    if (!over || !g || players === 2) return;
    setBest(b => { if (b[size] !== undefined && b[size] <= g.tries) return b; const n = { ...b, [size]: g.tries }; saveJson(STORE, { size, players, best: n }); return n; });
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  // Two different cards stay open long enough to remember them.
  useEffect(() => { if (g?.open.length !== 2) return; const id = setTimeout(() => setG(x => x && settle(x)), 1200); return () => clearTimeout(id); }, [g]);

  const cols = (narrow ? NARROW : COLS)[size];
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols } as Record<string, number>)[e.key];
    if (!d) return;
    e.preventDefault();
    const n = cur + d;
    if (n >= 0 && n < size) { setCur(n); boardRef.current?.querySelectorAll<HTMLElement>('button')[n]?.focus(); }
  };
  const earned = g ? stars(g.tries, size / 2) : 0;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap gap-4">
        <Choice label={t.size} value={String(size)} onChange={v => choose(Number(v) as Size, players)} options={SIZES.map(n => [String(n), n] as const)} />
        <Choice label={t.players} value={String(players)} onChange={v => choose(size, v === '2' ? 2 : 1)} options={[['1', t.p1], ['2', t.p2]]} />
      </div>
      <Stage labels={GAME_LABELS[lang]} stats={players === 2 ? <>
        <Stat label={fmt(t.player, { n: 1 })} value={g?.score[0] ?? 0} testId="score-1" /><Stat label={fmt(t.player, { n: 2 })} value={g?.score[1] ?? 0} testId="score-2" />
      </> : <><Stat label={t.time} value={clock(seconds)} testId="time" /><Stat label={t.tries} value={g?.tries ?? 0} testId="tries" /><Stat label={t.best} value={best[size] ?? '–'} testId="best" /></>}>
        {expanded => <>
          {players === 2 && !over && <p className="text-lg font-black" role="status" data-testid="turn">{fmt(t.turn, { n: (g?.turn ?? 0) + 1 })}</p>}
          <div className="relative w-full" style={{ maxWidth: expanded ? `min(100%, calc(78dvh * ${cols / Math.ceil(size / cols)}))` : `${cols * 6.5}rem` }}>
            <div ref={boardRef} role="group" aria-label={t.board} onKeyDown={onKey} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} data-testid="board">
              {Array.from({ length: size }, (_, i) => {
                const p = g ? PICTURES[g.cards[i]] : null, got = !!g?.found.includes(i), up = got || !!g?.open.includes(i), Icon = p?.[0];
                const label = !up || !p ? t.closed : `${p[lang === 'id' ? 3 : 2]}${got ? `, ${t.found}` : ''}`;
                return (
                  <button key={i} type="button" tabIndex={i === cur ? 0 : -1} aria-label={fmt(t.card, { n: i + 1, v: label })} aria-disabled={got} data-pair={g?.cards[i]} onClick={() => { setCur(i); setG(x => x && flip(x, i)); }}
                    className={`flex aspect-square items-center justify-center border-2 border-black outline-none focus-visible:ring-4 focus-visible:ring-accent ${up ? (got ? 'bg-yellow-200' : 'bg-white') : 'shadow-brutal-sm press-brutal'}`}
                    style={up ? undefined : { backgroundColor: '#0f766e', backgroundImage: 'radial-gradient(#ffffff55 18%, transparent 20%)', backgroundSize: '1.1rem 1.1rem' }}>
                    {up && Icon && <Icon className="h-3/5 w-3/5" style={{ color: p[1] }} strokeWidth={2.25} />}
                  </button>
                );
              })}
            </div>
            {over && g && (
              <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-4 text-center text-white" data-testid="result">
                <span className="text-2xl font-black">{players === 2 ? (g.score[0] === g.score[1] ? t.draw : fmt(t.wins, { n: g.score[0] > g.score[1] ? 1 : 2 })) : t.won}</span>
                {players === 1 && <>
                  <span role="img" aria-label={fmt(t.rating, { n: earned })} className="flex gap-1">{[1, 2, 3].map(n => <Star key={n} className={`h-8 w-8 ${n <= earned ? 'fill-yellow-300 text-yellow-300' : 'text-white/50'}`} />)}</span>
                  <span>{fmt(t.wonText, { n: g.tries, t: clock(seconds) })}</span>
                </>}
                <Button onClick={() => fresh(size, players)}>{t.newGame}</Button>
              </div>
            )}
          </div>
          <button type="button" className={gameButton} onClick={() => fresh(size, players)}><RotateCcw className="h-4 w-4" />{t.newGame}</button>
        </>}
      </Stage>
      <p className="text-xs text-muted-foreground">{t.keys}</p>
    </div>
  );
}
