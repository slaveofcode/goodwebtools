import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Choice } from '@/islands/documents/DocFields';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { LEVELS, chooseMove, empty, play, result, type Cells, type Level, type Mark } from '@/tools/games/tictactoe.lib';
import { GAME_LABELS, Stage, Stat, gameButton } from './ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Get three in a row before the other side does. Play against the computer or with someone beside you on the same screen.',
  opponent: 'Opponent', two: 'Two players', easy: 'Computer: easy', medium: 'Computer: medium', hard: 'Computer: hard', you: 'You play', draws: 'Draws', again: 'New round', reset: 'Reset score',
  turn: '{m} to move', yours: 'Your turn', thinking: 'The computer is thinking', win: '{m} wins!', youWin: 'You win!', youLose: 'The computer wins.', draw: 'A draw.', board: 'Board', cell: 'Row {r}, column {c}: {v}', none: 'empty',
  hardNote: 'On hard the computer never makes a mistake, so a draw is the best you can get.', starts: 'X always starts.', keys: 'Keyboard: arrows and Enter, or 1–9 as on a number pad.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Buat tiga tanda berjajar lebih dulu. Main melawan komputer atau berdua di layar yang sama.',
    opponent: 'Lawan', two: 'Dua pemain', easy: 'Komputer: mudah', medium: 'Komputer: sedang', hard: 'Komputer: sulit', you: 'Anda main', draws: 'Seri', again: 'Ronde baru', reset: 'Hapus skor',
    turn: 'Giliran {m}', yours: 'Giliran Anda', thinking: 'Komputer sedang berpikir', win: '{m} menang!', youWin: 'Anda menang!', youLose: 'Komputer menang.', draw: 'Seri.', board: 'Papan', cell: 'Baris {r}, kolom {c}: {v}', none: 'kosong',
    hardNote: 'Di tingkat sulit komputer tidak pernah salah, jadi hasil terbaik Anda adalah seri.', starts: 'X selalu mulai lebih dulu.', keys: 'Keyboard: panah dan Enter, atau 1–9 seperti di papan angka.',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
type Mode = Level | 'two';
interface Score { X: number; O: number; draw: number }
const ZERO: Score = { X: 0, O: 0, draw: 0 }, STORE = 'gwt:tic-tac-toe:v1', MODES: Mode[] = [...LEVELS, 'two'];

const Sign = ({ m, faint }: { m: Mark; faint?: boolean }) => (
  <svg viewBox="0 0 100 100" className={`h-3/5 w-3/5 ${faint ? 'opacity-25' : ''}`} fill="none" strokeWidth={14} strokeLinecap="square" aria-hidden="true">
    {m === 'X' ? <path d="M18 18 82 82M82 18 18 82" stroke="#dc2626" /> : <circle cx={50} cy={50} r={35} stroke="#2563eb" />}
  </svg>
);

export default function TicTacToe({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [cells, setCells] = useState<Cells>(empty);
  const [mode, setMode] = useState<Mode>('medium');
  const [me, setMe] = useState<Mark>('X');
  const [score, setScore] = useState<Score>(ZERO);
  const [at, setAt] = useState(4);
  const boardRef = useRef<HTMLDivElement>(null);
  const turn: Mark = cells.filter(Boolean).length % 2 ? 'O' : 'X', over = result(cells), computer = mode !== 'two' && turn !== me && !over;

  useEffect(() => {
    const s = loadJson<{ mode: Mode; me: Mark; score: Score }>(STORE);
    if (!s || typeof s !== 'object') return;
    if (MODES.includes(s.mode)) setMode(s.mode);
    if (s.me === 'O') setMe('O');
    if (s.score && (['X', 'O', 'draw'] as const).every(k => Number.isInteger(s.score[k]))) setScore({ X: s.score.X, O: s.score.O, draw: s.score.draw });
  }, []);
  const keep = (p: Partial<{ mode: Mode; me: Mark; score: Score }>) => saveJson(STORE, { mode, me, score, ...p });

  const put = useCallback((i: number, who: Mark) => {
    if (cells[i] || result(cells)) return;
    const next = play(cells, i, who), r = result(next);
    setCells(next);
    if (r) { const s = { ...score, [r.winner]: score[r.winner] + 1 }; setScore(s); saveJson(STORE, { mode, me, score: s }); }
  }, [cells, score, mode, me]);
  useEffect(() => {
    if (!computer) return;
    const id = setTimeout(() => put(chooseMove(cells, turn, mode as Level), turn), 450);
    return () => clearTimeout(id);
  }, [computer, cells, turn, mode, put]);

  const tap = (i: number) => { setAt(i); if (!computer) put(i, turn); };
  const reset = (p: { mode?: Mode; me?: Mark } = {}) => { setCells(empty()); if (p.mode) setMode(p.mode); if (p.me) setMe(p.me); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = Math.floor(at / 3), c = at % 3, to = ({ ArrowUp: ((r + 2) % 3) * 3 + c, ArrowDown: ((r + 1) % 3) * 3 + c, ArrowLeft: r * 3 + ((c + 2) % 3), ArrowRight: r * 3 + ((c + 1) % 3) } as Record<string, number>)[e.key];
    // A number pad has 7 8 9 on top.
    const n = /^[1-9]$/.test(e.key) ? (2 - Math.floor((Number(e.key) - 1) / 3)) * 3 + ((Number(e.key) - 1) % 3) : undefined;
    if (to === undefined && n === undefined) return;
    e.preventDefault();
    const go = to ?? n!;
    setAt(go); boardRef.current?.querySelectorAll<HTMLElement>('button')[go]?.focus();
    if (n !== undefined) tap(n);
  };
  const status = over ? (over.winner === 'draw' ? t.draw : mode === 'two' ? fmt(t.win, { m: over.winner }) : over.winner === me ? t.youWin : t.youLose) : computer ? t.thinking : mode === 'two' ? fmt(t.turn, { m: turn }) : `${t.yours} (${turn})`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap gap-4">
        <Choice label={t.opponent} value={mode} onChange={m => { reset({ mode: m }); setScore(ZERO); keep({ mode: m, score: ZERO }); }} options={MODES.map(m => [m, t[m]] as const)} />
        {mode !== 'two' && <Choice label={t.you} value={me} onChange={m => { reset({ me: m }); setScore(ZERO); keep({ me: m, score: ZERO }); }} options={[['X', 'X'], ['O', 'O']]} />}
      </div>
      <Stage labels={GAME_LABELS[lang]} stats={<><Stat label="X" value={score.X} testId="score-x" /><Stat label={t.draws} value={score.draw} testId="score-draw" /><Stat label="O" value={score.O} testId="score-o" /></>}>
        {expanded => <>
          <p className="text-lg font-black" role="status" data-testid="status">{status}</p>
          <div ref={boardRef} role="group" aria-label={t.board} onKeyDown={onKey} className="grid w-full grid-cols-3 gap-2 border-2 border-border bg-black p-2" style={{ maxWidth: expanded ? 'min(92vw, 70dvh)' : 'min(100%, 24rem)' }}>
            {cells.map((m, i) => (
              <button key={i} type="button" tabIndex={i === at ? 0 : -1} aria-disabled={!!m || !!over || computer} aria-label={fmt(t.cell, { r: Math.floor(i / 3) + 1, c: (i % 3) + 1, v: m ?? t.none })} onClick={() => tap(i)}
                className={`flex aspect-square items-center justify-center outline-none focus-visible:ring-4 focus-visible:ring-accent ${over?.line.includes(i) ? 'bg-yellow-300' : 'bg-white'} ${!m && !over && !computer ? 'hover:bg-yellow-50' : ''}`}>
                {m && <Sign m={m} faint={!!over && over.winner !== 'draw' && !over.line.includes(i)} />}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className={gameButton} onClick={() => reset()}><RotateCcw className="h-4 w-4" />{t.again}</button>
            <button type="button" className={gameButton} onClick={() => { setScore(ZERO); keep({ score: ZERO }); }}>{t.reset}</button>
          </div>
        </>}
      </Stage>
      <p className="text-xs text-muted-foreground">{t.starts} {mode === 'hard' ? `${t.hardNote} ` : ''}{t.keys}</p>
    </div>
  );
}
