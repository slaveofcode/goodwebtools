import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Lightbulb, Pause, Pencil, Play, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { LEVELS, PEERS, conflicts, generate, isSolved, nextStep, type Grid, type Level, type Reason } from '@/tools/games/sudoku.lib';
import { GAME_LABELS, Stage, Stat, clock, gameButton, useSeconds } from './ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Fill every row, column and 3×3 box with the numbers 1 to 9. Every puzzle has exactly one solution and can be solved by logic, without guessing.',
  levels: { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' } as Record<Level, string>, level: 'New puzzle', time: 'Time', best: 'Best', left: 'Left', pause: 'Pause', resume: 'Continue', paused: 'Paused',
  notes: 'Notes', erase: 'Erase', undo: 'Undo', hint: 'Hint', check: 'Show mistakes', grid: 'Sudoku grid', cell: 'Row {r}, column {c}', empty: 'empty', given: 'given', won: 'Solved!', wonText: '{l} in {t}, {h} hints.', again: 'Next puzzle', mistake: 'There is a mistake on the board. It is marked in red.',
  why: { naked: 'Only {v} fits in this cell.', row: '{v} has only one place left in this row.', col: '{v} has only one place left in this column.', box: '{v} has only one place left in this 3×3 box.', deep: 'After ruling out pairs or lines, {v} goes here.' } as Record<Reason, string>,
  confirm: 'Start a new puzzle? This one will be lost.', keys: 'Keyboard: arrows to move, 1–9 to fill in, N for notes, Backspace to erase, H for a hint, Ctrl+Z to undo.', digit: 'Enter {v}',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Isi setiap baris, kolom, dan kotak 3×3 dengan angka 1 sampai 9. Setiap soal hanya punya satu jawaban dan bisa diselesaikan dengan logika, tanpa menebak.',
    levels: { easy: 'Mudah', medium: 'Sedang', hard: 'Sulit', expert: 'Ahli' }, level: 'Soal baru', time: 'Waktu', best: 'Terbaik', left: 'Sisa', pause: 'Jeda', resume: 'Lanjutkan', paused: 'Dijeda',
    notes: 'Catatan', erase: 'Hapus', undo: 'Urungkan', hint: 'Petunjuk', check: 'Tandai salah', grid: 'Papan sudoku', cell: 'Baris {r}, kolom {c}', empty: 'kosong', given: 'soal', won: 'Selesai!', wonText: '{l} dalam {t}, {h} petunjuk.', again: 'Soal berikutnya', mistake: 'Ada angka yang salah di papan. Angkanya ditandai merah.',
    why: { naked: 'Hanya {v} yang cocok di sel ini.', row: '{v} hanya punya satu tempat di baris ini.', col: '{v} hanya punya satu tempat di kolom ini.', box: '{v} hanya punya satu tempat di kotak 3×3 ini.', deep: 'Setelah pasangan atau garis dicoret, {v} masuk di sini.' },
    confirm: 'Mulai soal baru? Soal ini akan hilang.', keys: 'Keyboard: panah untuk berpindah, 1–9 untuk mengisi, N untuk catatan, Backspace untuk menghapus, H untuk petunjuk, Ctrl+Z untuk mengurungkan.', digit: 'Isi {v}',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const toolButton = `${gameButton} flex-col gap-0.5 px-1 py-1 text-xs md:flex-row md:gap-1.5 md:text-sm`;
const STORE = 'gwt:sudoku:v1', BEST = 'gwt:sudoku:best';
interface Play { level: Level; puzzle: Grid; solution: Grid; grid: Grid; notes: number[]; hints: number }
type Snap = Pick<Play, 'grid' | 'notes'>;
const isGrid = (g: unknown, max: number): g is Grid => Array.isArray(g) && g.length === 81 && g.every(v => Number.isInteger(v) && v >= 0 && v <= max);

export default function SudokuGame({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [game, setGame] = useState<Play | null>(null);
  const [past, setPast] = useState<Snap[]>([]);
  const [sel, setSel] = useState(40);
  const [pencil, setPencil] = useState(false);
  const [check, setCheck] = useState(false);
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState('');
  const [best, setBest] = useState<Partial<Record<Level, number>>>({});
  const gridRef = useRef<HTMLDivElement>(null);
  const won = !!game && isSolved(game.grid);
  const [seconds, setSeconds] = useSeconds(!!game && !won && !paused);

  const fresh = useCallback((level: Level) => {
    const g = generate(level);
    setGame({ level, puzzle: g.puzzle, solution: g.solution, grid: g.puzzle, notes: Array(81).fill(0), hints: 0 });
    setPast([]); setMessage(''); setPaused(false); setSeconds(0); setSel(Math.max(0, g.puzzle.indexOf(0)));
  }, [setSeconds]);

  useEffect(() => {
    const b = loadJson<Record<string, unknown>>(BEST);
    if (b && typeof b === 'object') setBest(Object.fromEntries(LEVELS.filter(l => typeof b[l] === 'number').map(l => [l, b[l]])));
    const s = loadJson<Play & { seconds: number }>(STORE);
    if (s && LEVELS.includes(s.level) && isGrid(s.puzzle, 9) && isGrid(s.grid, 9) && isGrid(s.notes, 511) && isGrid(s.solution, 9) && isSolved(s.solution) && s.puzzle.every((v, i) => !v || (v === s.grid[i] && v === s.solution[i]))) {
      setGame({ level: s.level, puzzle: s.puzzle, solution: s.solution, grid: s.grid, notes: s.notes, hints: Number(s.hints) || 0 });
      setSeconds(Math.max(0, Math.floor(Number(s.seconds) || 0)));
    } else fresh('easy');
  }, [fresh, setSeconds]);
  useEffect(() => { if (game) saveJson(STORE, { ...game, seconds }); }, [game, seconds]);
  useEffect(() => {
    if (!won || !game || game.hints) return; // times with hints don't count as a record
    setBest(b => { if (b[game.level] !== undefined && b[game.level]! <= seconds) return b; const n = { ...b, [game.level]: seconds }; saveJson(BEST, n); return n; });
  }, [won]); // eslint-disable-line react-hooks/exhaustive-deps

  const clash = useMemo(() => (game ? conflicts(game.grid) : new Set<number>()), [game]);
  const wrong = (i: number) => !!game && game.grid[i] > 0 && !game.puzzle[i] && (clash.has(i) || (check && game.grid[i] !== game.solution[i]));
  const count = useMemo(() => { const c = Array(10).fill(0) as number[]; game?.grid.forEach(v => c[v]++); return c; }, [game]);

  const commit = (next: Snap, extra: Partial<Play> = {}) => { if (!game) return; setPast(p => [...p.slice(-299), { grid: game.grid, notes: game.notes }]); setGame({ ...game, ...next, ...extra }); };
  const put = (cell: number, v: number, extra?: Partial<Play>) => {
    const grid = [...game!.grid], notes = [...game!.notes];
    grid[cell] = v; notes[cell] = 0;
    if (v) for (const p of PEERS[cell]) notes[p] &= ~(1 << (v - 1));
    commit({ grid, notes }, extra);
  };
  const enter = (v: number) => {
    if (!game || won || paused || game.puzzle[sel]) return;
    setMessage('');
    if (pencil && v) {
      if (game.grid[sel]) return;
      const notes = [...game.notes]; notes[sel] ^= 1 << (v - 1);
      commit({ grid: game.grid, notes });
    } else if (v ? game.grid[sel] !== v : game.grid[sel] || game.notes[sel]) put(sel, v);
    else if (v) put(sel, 0); // the same number again takes it away
  };
  const undo = () => { const p = past[past.length - 1]; if (!p || !game || won) return; setPast(past.slice(0, -1)); setGame({ ...game, ...p }); setMessage(''); };
  const hint = () => {
    if (!game || won || paused) return;
    if (game.grid.some((v, i) => v && v !== game.solution[i])) { setCheck(true); setMessage(t.mistake); return; }
    const s = nextStep(game.grid);
    if (!s) return;
    setSel(s.cell); put(s.cell, s.value, { hints: game.hints + 1 }); setMessage(fmt(t.why[s.reason], { v: s.value }));
  };
  const change = (level: Level) => { if (!game || won || !past.length || window.confirm(t.confirm)) fresh(level); };

  const onKey = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = Math.floor(sel / 9), c = sel % 9, to = ({ ArrowUp: ((r + 8) % 9) * 9 + c, ArrowDown: ((r + 1) % 9) * 9 + c, ArrowLeft: r * 9 + ((c + 8) % 9), ArrowRight: r * 9 + ((c + 1) % 9) } as Record<string, number>)[e.key];
    if (to !== undefined) { setSel(to); gridRef.current?.querySelector<HTMLElement>(`[data-cell="${to}"]`)?.focus(); }
    else if (/^[1-9]$/.test(e.key)) enter(Number(e.key));
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') enter(0);
    else if (e.key.toLowerCase() === 'n') setPencil(p => !p);
    else if (e.key.toLowerCase() === 'h') hint();
    else return;
    e.preventDefault();
  };

  const value = game?.grid[sel] ?? 0;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div role="group" aria-label={t.level} className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{t.level}:</span>
        {LEVELS.map(l => <button key={l} type="button" className={gameButton} aria-pressed={game?.level === l} onClick={() => change(l)}>{t.levels[l]}</button>)}
      </div>
      <Stage labels={GAME_LABELS[lang]} stats={<>
        <Stat label={t.time} value={clock(seconds)} testId="time" />
        <Stat label={t.best} value={game && best[game.level] !== undefined ? clock(best[game.level]!) : '–'} testId="best" />
        <Stat label={t.left} value={count[0]} testId="left" />
        <button type="button" disabled={!game || won} aria-label={paused ? t.resume : t.pause} onClick={() => setPaused(!paused)} className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-border disabled:opacity-40">{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>
      </>}>
        {expanded => (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? 'landscape:flex-row landscape:justify-center' : 'md:flex-row md:items-start md:justify-center'}`} onKeyDown={onKey}>
            <div className="relative aspect-square w-full" style={{ maxWidth: expanded ? 'min(96vw, 70dvh)' : 'min(100%, 32rem)' }}>
              <div ref={gridRef} role="grid" aria-label={t.grid} className="grid h-full w-full select-none border-[3px] border-black bg-white text-black" style={{ gridTemplateRows: 'repeat(9, minmax(0, 1fr))' }}>
                {Array.from({ length: 9 }, (_, r) => (
                  <div key={r} role="row" className="grid min-h-0" style={{ gridTemplateColumns: 'repeat(9, minmax(0, 1fr))' }}>
                    {Array.from({ length: 9 }, (_, c) => {
                      const i = r * 9 + c, v = paused ? 0 : game?.grid[i] ?? 0, given = !!game?.puzzle[i], notes = paused ? 0 : game?.notes[i] ?? 0;
                      const near = PEERS[sel].includes(i), same = v > 0 && v === value;
                      const bg = i === sel ? 'bg-yellow-300' : wrong(i) && !paused ? 'bg-red-200' : same ? 'bg-yellow-200' : near ? 'bg-yellow-50' : 'bg-white';
                      return (
                        <button key={c} type="button" role="gridcell" data-cell={i} tabIndex={i === sel ? 0 : -1} aria-selected={i === sel} aria-label={`${fmt(t.cell, { r: r + 1, c: c + 1 })}: ${v || t.empty}${given ? `, ${t.given}` : ''}`} onClick={() => setSel(i)}
                          className={`relative flex min-h-0 min-w-0 items-center justify-center outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-black ${bg} ${c < 8 ? (c % 3 === 2 ? 'border-r-[3px] border-r-black' : 'border-r border-r-neutral-400') : ''} ${r < 8 ? (r % 3 === 2 ? 'border-b-[3px] border-b-black' : 'border-b border-b-neutral-400') : ''}`}>
                          {v ? <span className={`text-[clamp(1.1rem,5.5vw,1.75rem)] leading-none ${given ? 'font-black' : wrong(i) ? 'font-semibold text-red-700' : 'font-semibold text-blue-700'}`}>{v}</span>
                            : notes ? <span className="grid h-full w-full grid-cols-3 grid-rows-3 p-0.5 text-[clamp(0.5rem,2vw,0.7rem)] leading-none text-neutral-700" aria-hidden="true">{Array.from({ length: 9 }, (_, d) => <span key={d} className="flex items-center justify-center">{notes & (1 << d) ? d + 1 : ''}</span>)}</span> : null}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              {(paused || won) && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 p-4 text-center text-white" role="status">
                  <span className="text-3xl font-black">{won ? t.won : t.paused}</span>
                  {won && game && <span>{fmt(t.wonText, { l: t.levels[game.level], t: clock(seconds), h: game.hints })}</span>}
                  <Button onClick={() => (won ? fresh(game!.level) : setPaused(false))}>{won ? t.again : t.resume}</Button>
                </div>
              )}
            </div>
            <div className="w-full max-w-lg space-y-3 md:w-64">
              <div className="grid grid-cols-9 gap-1 md:grid-cols-3 md:gap-2">
                {Array.from({ length: 9 }, (_, d) => d + 1).map(v => (
                  <button key={v} type="button" aria-label={fmt(t.digit, { v })} disabled={!game || won || paused || (count[v] >= 9 && value !== v)} onClick={() => enter(v)} className={`${gameButton} h-12 flex-col gap-0 px-0 text-xl leading-none md:h-14`}>{v}<span className="text-[0.6rem] font-normal opacity-70" aria-hidden="true">{Math.max(0, 9 - count[v])}</span></button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1 md:grid-cols-2 md:gap-2">
                <button type="button" className={toolButton} aria-pressed={pencil} onClick={() => setPencil(!pencil)}><Pencil className="h-4 w-4 shrink-0" />{t.notes}</button>
                <button type="button" className={toolButton} onClick={() => enter(0)}><Eraser className="h-4 w-4 shrink-0" />{t.erase}</button>
                <button type="button" className={toolButton} disabled={!past.length || won} onClick={undo}><Undo2 className="h-4 w-4 shrink-0" />{t.undo}</button>
                <button type="button" className={toolButton} disabled={!game || won || paused} onClick={hint}><Lightbulb className="h-4 w-4 shrink-0" />{t.hint}</button>
              </div>
              <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-accent" checked={check} onChange={e => setCheck(e.target.checked)} />{t.check}</label>
              <p className="min-h-[2.5rem] text-sm font-semibold" role="status" data-testid="message">{message}</p>
            </div>
          </div>
        )}
      </Stage>
      <p className="text-xs text-muted-foreground">{t.keys}</p>
    </div>
  );
}
