import { useEffect, useRef, useState } from 'react';
import { Bomb, Flag, RotateCcw, Shovel } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { LEVELS, chord, create, fromSaved, open, sizeFor, toggleFlag, type Field, type Level } from '@/tools/games/mines.lib';
import { GAME_LABELS, Stage, Stat, clock, gameButton, useSeconds } from './ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Open every cell that has no mine. A number tells you how many mines touch that cell. The first cell you open is always safe.',
  level: 'New game', levels: { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as Record<Level, string>, mines: 'Mines left', time: 'Time', best: 'Best', dig: 'Open', flag: 'Flag', again: 'New game',
  board: 'Mine field', cell: 'Row {r}, column {c}: {v}', closed: 'closed', flagged: 'flag', empty: 'empty', mine: 'mine', wrong: 'wrong flag', won: 'All clear!', wonText: '{l} in {t}.', lost: 'That was a mine.', confirm: 'Start a new game? This one will be lost.',
  help: 'Tap to open. To place a flag, hold a cell, right-click it, or choose “Flag” first. Tap an open number that has all its flags to open the cells around it. Keyboard: arrows, Enter to open, F to flag.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buka semua kotak yang tidak berisi ranjau. Angka menunjukkan berapa ranjau yang menempel pada kotak itu. Kotak pertama yang Anda buka selalu aman.',
    level: 'Main baru', levels: { easy: 'Mudah', medium: 'Sedang', hard: 'Sulit' }, mines: 'Sisa ranjau', time: 'Waktu', best: 'Terbaik', dig: 'Buka', flag: 'Bendera', again: 'Main baru',
    board: 'Ladang ranjau', cell: 'Baris {r}, kolom {c}: {v}', closed: 'tertutup', flagged: 'bendera', empty: 'kosong', mine: 'ranjau', wrong: 'bendera salah', won: 'Semua aman!', wonText: '{l} dalam {t}.', lost: 'Itu ranjau.', confirm: 'Mulai permainan baru? Permainan ini akan hilang.',
    help: 'Ketuk untuk membuka. Untuk memasang bendera, tahan sebuah kotak, klik kanan, atau pilih “Bendera” dulu. Ketuk angka yang benderanya sudah lengkap untuk membuka kotak di sekitarnya. Keyboard: panah, Enter untuk membuka, F untuk bendera.',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const STORE = 'gwt:mine-finder:v1', BEST = 'gwt:mine-finder:best';
const INK = ['', 'text-blue-700', 'text-green-800', 'text-red-700', 'text-purple-800', 'text-amber-900', 'text-teal-800', 'text-black', 'text-neutral-600'];

export default function MineFinder({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [level, setLevel] = useState<Level>('easy');
  const [f, setF] = useState<Field>(() => create(9, 9, 10));
  const [flagging, setFlagging] = useState(false);
  const [at, setAt] = useState(0);
  const [best, setBest] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [seconds, setSeconds] = useSeconds(f.placed && f.state === 'playing');
  const boardRef = useRef<HTMLDivElement>(null), hold = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null), held = useRef(0);
  const sizeKey = `${f.w}x${f.h}`, over = f.state !== 'playing';

  const fresh = (l: Level) => { const s = sizeFor(l, window.innerWidth < 700); setLevel(l); setF(create(s.w, s.h, s.mines)); setSeconds(0); setAt(0); };
  useEffect(() => {
    const b = loadJson<Record<string, unknown>>(BEST);
    if (b && typeof b === 'object') setBest(Object.fromEntries(Object.entries(b).filter((e): e is [string, number] => typeof e[1] === 'number')));
    const s = loadJson<{ level: Level; field: unknown; seconds: number }>(STORE), old = fromSaved(s?.field);
    if (s && old && LEVELS.includes(s.level) && old.state === 'playing') { setLevel(s.level); setF(old); setSeconds(Math.max(0, Math.floor(Number(s.seconds) || 0))); }
    else fresh('easy');
    setLoaded(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (loaded) saveJson(STORE, { level, field: f, seconds }); }, [f, level, seconds, loaded]);
  useEffect(() => {
    if (f.state !== 'won' || !loaded) return;
    setBest(b => { if (b[sizeKey] !== undefined && b[sizeKey] <= seconds) return b; const n = { ...b, [sizeKey]: seconds }; saveJson(BEST, n); return n; });
  }, [f.state]); // eslint-disable-line react-hooks/exhaustive-deps

  const dig = (i: number) => setF(x => (x.open[i] ? chord(x, i) : open(x, i)));
  const mark = (i: number) => setF(x => toggleFlag(x, i));
  const tap = (i: number) => { setAt(i); if (Date.now() - held.current < 300) return; if (flagging && !f.open[i]) mark(i); else dig(i); };
  const cellOf = (e: React.SyntheticEvent) => { const c = (e.target as Element).closest<HTMLElement>('[data-i]'); return c ? Number(c.dataset.i) : -1; };
  const letGo = () => { if (hold.current) window.clearTimeout(hold.current.timer); hold.current = null; };
  const onDown = (e: React.PointerEvent) => {
    letGo();
    const i = cellOf(e);
    if (i < 0 || e.button !== 0 || e.pointerType === 'mouse') return;
    hold.current = { x: e.clientX, y: e.clientY, fired: false, timer: window.setTimeout(() => { held.current = Date.now(); hold.current!.fired = true; setAt(i); mark(i); navigator.vibrate?.(20); }, 350) };
  };
  const onMove = (e: React.PointerEvent) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) letGo(); };
  const onUp = () => { if (hold.current?.fired) held.current = Date.now(); letGo(); }; // the click after a long press does nothing
  const onMenu = (e: React.MouseEvent) => {
    const i = cellOf(e);
    if (i < 0) return;
    e.preventDefault();
    // Touch browsers send this too after a long press that already set the flag.
    if (hold.current || Date.now() - held.current < 1500) return;
    setAt(i); mark(i);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = Math.floor(at / f.w), c = at % f.w;
    const to = ({ ArrowUp: r > 0 ? at - f.w : at, ArrowDown: r < f.h - 1 ? at + f.w : at, ArrowLeft: c > 0 ? at - 1 : at, ArrowRight: c < f.w - 1 ? at + 1 : at } as Record<string, number>)[e.key];
    if (to !== undefined) { setAt(to); boardRef.current?.querySelector<HTMLElement>(`[data-i="${to}"]`)?.focus(); }
    else if (e.key.toLowerCase() === 'f') mark(at);
    else if (e.key === 'Enter' || e.key === ' ') dig(at);
    else return;
    e.preventDefault();
  };
  const restart = (l: Level) => { if (!f.placed || over || window.confirm(t.confirm)) fresh(l); };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div role="group" aria-label={t.level} className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{t.level}:</span>
        {LEVELS.map(l => <button key={l} type="button" className={gameButton} aria-pressed={level === l} onClick={() => restart(l)}>{t.levels[l]}</button>)}
      </div>
      <Stage labels={GAME_LABELS[lang]} stats={<><Stat label={t.mines} value={f.left} testId="left" /><Stat label={t.time} value={clock(seconds)} testId="time" /><Stat label={t.best} value={best[sizeKey] === undefined ? '–' : clock(best[sizeKey])} testId="best" /></>}>
        {expanded => <>
          <div className="w-full overflow-x-auto pb-1">
            <div ref={boardRef} role="grid" aria-label={t.board} onKeyDown={onKey} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={letGo} onContextMenu={onMenu} data-testid="board"
              className="mx-auto select-none border-2 border-black bg-black [-webkit-touch-callout:none]" style={{ maxWidth: expanded ? `min(100%, calc(74dvh * ${f.w / f.h}))` : `${f.w * 2.4}rem`, minWidth: f.w > 16 ? `${f.w * 1.5}rem` : undefined }}>
              {Array.from({ length: f.h }, (_, r) => (
                <div key={r} role="row" className="grid" style={{ gridTemplateColumns: `repeat(${f.w}, minmax(0, 1fr))` }}>
                  {Array.from({ length: f.w }, (_, c) => {
                    const i = r * f.w + c, o = f.open[i], n = o && !f.mine[i] ? f.count(i) : 0, showMine = f.mine[i] && (o || (f.state === 'lost' && !f.flag[i])), wrong = f.state === 'lost' && f.flag[i] && !f.mine[i];
                    const label = showMine ? t.mine : wrong ? t.wrong : f.flag[i] ? t.flagged : !o ? t.closed : n || t.empty;
                    return (
                      <button key={c} type="button" role="gridcell" data-i={i} tabIndex={i === at ? 0 : -1} aria-label={fmt(t.cell, { r: r + 1, c: c + 1, v: label })} onClick={() => tap(i)}
                        className={`flex aspect-square min-w-0 items-center justify-center border border-black/30 text-[clamp(0.8rem,3.6vw,1.15rem)] font-black leading-none outline-none focus-visible:z-10 focus-visible:ring-[3px] focus-visible:ring-black ${f.hit.includes(i) ? 'bg-red-500' : o ? 'bg-[#f7f3e3]' : wrong ? 'bg-red-200' : (r + c) % 2 ? 'bg-teal-500 hover:bg-teal-300' : 'bg-teal-400 hover:bg-teal-300'} ${INK[n]}`}>
                        {showMine ? <Bomb className="h-3/5 w-3/5 text-black" /> : f.flag[i] ? <Flag className={`h-3/5 w-3/5 text-black ${wrong ? 'opacity-40' : 'fill-yellow-300'}`} /> : n || ''}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div role="group" aria-label={`${t.dig} / ${t.flag}`} className="flex">
              <button type="button" className={gameButton} aria-pressed={!flagging} onClick={() => setFlagging(false)}><Shovel className="h-4 w-4" />{t.dig}</button>
              <button type="button" className={`${gameButton} border-l-0`} aria-pressed={flagging} onClick={() => setFlagging(true)}><Flag className="h-4 w-4" />{t.flag}</button>
            </div>
            <button type="button" className={gameButton} onClick={() => restart(level)}><RotateCcw className="h-4 w-4" />{t.again}</button>
          </div>
          <div role="status" data-testid="status" className="min-h-[2.75rem] text-center">
            {over && <div className="flex flex-wrap items-center justify-center gap-3"><span className="text-xl font-black">{f.state === 'won' ? `${t.won} ${fmt(t.wonText, { l: t.levels[level], t: clock(seconds) })}` : t.lost}</span><Button onClick={() => fresh(level)}>{t.again}</Button></div>}
          </div>
        </>}
      </Stage>
      <p className="text-xs text-muted-foreground">{t.help}</p>
    </div>
  );
}
