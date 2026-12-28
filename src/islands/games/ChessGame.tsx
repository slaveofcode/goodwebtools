import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlipVertical2, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { Choice, SelectField } from '@/islands/documents/DocFields';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { START, from, inCheck, legalMoves, moveToUci, outcome, parseSquare, pgn, promo, replay, squareName, to, toFen, type End } from '@/tools/games/chess.lib';
import { LEVELS, type Level } from '@/tools/games/chess-engine.lib';
import type { ChessAnswer, ChessAsk } from '@/tools/games/chess.worker';
import { Piece } from './chess-pieces';
import { GAME_LABELS, Stage, Stat, gameButton } from './ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Play chess against the computer or with someone on the same screen. Tap a piece to see where it can go. Your game is kept in this browser.',
  opponent: 'Opponent', two: 'Two players', levels: { beginner: 'Computer: beginner', easy: 'Computer: easy', medium: 'Computer: medium', hard: 'Computer: hard', expert: 'Computer: expert' } as Record<Level, string>, you: 'You play', white: 'White', black: 'Black',
  yours: 'Your move', turn: '{s} to move', thinking: 'The computer is thinking…', check: 'Check!', newGame: 'New game', undo: 'Take back', hint: 'Hint', flip: 'Turn board', hintText: 'Try {m}.', confirm: 'Start a new game? This one will be lost.', failed: 'The computer opponent could not start in this browser. You can still play with two players.',
  win: '{s} wins by checkmate', youWin: 'Checkmate. You win!', youLose: 'Checkmate. The computer wins.', draws: { stalemate: 'Draw: stalemate', material: 'Draw: nobody can still give mate', repetition: 'Draw: the same position came up three times', fifty: 'Draw: fifty moves without a capture or pawn move' } as Record<Exclude<End, 'mate'>, string>,
  board: 'Chess board', moves: 'Moves', none: 'No moves yet.', promote: 'Turn the pawn into', cancel: 'Cancel', pieces: ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], empty: 'empty', can: 'can move here', pgn: 'PGN', copyFen: 'Copy position (FEN)', copyPgn: 'Copy game (PGN)',
  keys: 'Keyboard: arrows to move over the board, Enter to pick up and put down, Esc to let go.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Main catur melawan komputer atau berdua di layar yang sama. Ketuk bidak untuk melihat langkahnya. Permainan Anda tersimpan di browser ini.',
    opponent: 'Lawan', two: 'Dua pemain', levels: { beginner: 'Komputer: pemula', easy: 'Komputer: mudah', medium: 'Komputer: sedang', hard: 'Komputer: sulit', expert: 'Komputer: ahli' }, you: 'Anda main', white: 'Putih', black: 'Hitam',
    yours: 'Giliran Anda', turn: 'Giliran {s}', thinking: 'Komputer sedang berpikir…', check: 'Skak!', newGame: 'Main baru', undo: 'Tarik langkah', hint: 'Petunjuk', flip: 'Balik papan', hintText: 'Coba {m}.', confirm: 'Mulai permainan baru? Permainan ini akan hilang.', failed: 'Lawan komputer tidak bisa berjalan di browser ini. Anda tetap bisa main berdua.',
    win: '{s} menang skakmat', youWin: 'Skakmat. Anda menang!', youLose: 'Skakmat. Komputer menang.', draws: { stalemate: 'Remis: raja tidak skak tetapi tidak ada langkah', material: 'Remis: tidak ada yang bisa membuat skakmat', repetition: 'Remis: posisi yang sama muncul tiga kali', fifty: 'Remis: lima puluh langkah tanpa makan atau langkah pion' },
    board: 'Papan catur', moves: 'Langkah', none: 'Belum ada langkah.', promote: 'Ubah pion menjadi', cancel: 'Batal', pieces: ['', 'pion', 'kuda', 'gajah', 'benteng', 'menteri', 'raja'], empty: 'kosong', can: 'bisa ke sini', pgn: 'PGN', copyFen: 'Salin posisi (FEN)', copyPgn: 'Salin permainan (PGN)',
    keys: 'Keyboard: panah untuk bergerak di papan, Enter untuk mengambil dan menaruh bidak, Esc untuk batal.',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const STORE = 'gwt:chess:v1', MODES = [...LEVELS, 'two'] as const, VALUE = [0, 1, 3, 3, 5, 9, 0];
type Mode = (typeof MODES)[number];
/** Move letters as chess figures, readable in any language. */
const figures = (s: string) => s.replace(/[KQRBN]/g, c => ({ K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' })[c]!);

export default function ChessGame({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [moves, setMoves] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>('easy');
  const [me, setMe] = useState<'w' | 'b'>('w');
  const [flipped, setFlipped] = useState(false);
  const [sel, setSel] = useState(-1);
  const [cursor, setCursor] = useState(parseSquare('e2'));
  const [asking, setAsking] = useState<{ from: number; to: number } | null>(null);
  const [hint, setHint] = useState('');
  const [drag, setDrag] = useState<{ sq: number; x: number; y: number; size: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const worker = useRef<Worker | null>(null), askId = useRef(0), onAnswer = useRef<(m: string) => void>(() => {});
  const boardRef = useRef<HTMLDivElement>(null), listRef = useRef<HTMLOListElement>(null);

  const g = useMemo(() => replay(START, moves)!, [moves]);
  const { pos } = g, side = pos.turn ? 'b' : 'w';
  const end = useMemo(() => outcome(pos, g.keys), [pos, g.keys]), legal = useMemo(() => (end ? [] : legalMoves(pos)), [pos, end]);
  const computer = mode !== 'two' && side !== me && !end, targets = sel < 0 ? [] : legal.filter(m => from(m) === sel);
  const last = moves[moves.length - 1], checked = inCheck(pos) ? pos.kings[pos.turn >> 3] : -1;

  useEffect(() => {
    const s = loadJson<{ moves: string[]; mode: Mode; me: 'w' | 'b' }>(STORE);
    if (s && typeof s === 'object') {
      if (Array.isArray(s.moves) && s.moves.length < 2000 && s.moves.every(m => typeof m === 'string') && replay(START, s.moves)) setMoves(s.moves);
      if (MODES.includes(s.mode)) setMode(s.mode);
      if (s.me === 'b') { setMe('b'); setFlipped(true); }
    }
    setLoaded(true);
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => { if (loaded) saveJson(STORE, { moves, mode, me }); }, [moves, mode, me, loaded]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [moves]);

  /** Ask the engine; a newer question cancels an older one. */
  const ask = useCallback((level: Level, list: string[], done: (m: string) => void) => {
    try {
      if (!worker.current) {
        const w = new Worker(new URL('../../tools/games/chess.worker.ts', import.meta.url), { type: 'module' });
        w.onmessage = (e: MessageEvent<ChessAnswer>) => { if (e.data.id !== askId.current) return; setBusy(false); if (e.data.thought) onAnswer.current(e.data.thought.move); };
        w.onerror = () => { setFailed(true); setBusy(false); w.terminate(); worker.current = null; };
        worker.current = w;
      }
      onAnswer.current = done; setBusy(true);
      worker.current.postMessage({ id: ++askId.current, fen: START, moves: list, level } satisfies ChessAsk);
    } catch { setFailed(true); setBusy(false); }
  }, []);
  const stopThinking = () => { askId.current++; setBusy(false); };

  const commit = useCallback((uci: string) => { setMoves(m => [...m, uci]); setSel(-1); setAsking(null); setHint(''); }, []);
  useEffect(() => {
    if (!loaded || !computer || failed) return;
    const started = Date.now();
    let timer = 0;
    // A move at once is hard to follow, so wait at least half a second.
    ask(mode as Level, moves, m => { timer = window.setTimeout(() => commit(m), Math.max(0, 500 - (Date.now() - started))); });
    const asked = askId;
    return () => { window.clearTimeout(timer); asked.current++; };
  }, [computer, moves, mode, loaded, failed, ask, commit]);

  const mine = (sq: number) => { const x = pos.board[sq]; return !!x && (x & 8) === pos.turn; };
  const tryMove = (a: number, b: number): boolean => {
    const m = legal.filter(x => from(x) === a && to(x) === b);
    if (!m.length || computer) return false;
    if (m.length > 1) { setAsking({ from: a, to: b }); return true; }
    commit(moveToUci(m[0]));
    return true;
  };
  const tap = (sq: number) => { setCursor(sq); if (computer || end) return; if (sel >= 0 && tryMove(sel, sq)) return; setSel(mine(sq) && sq !== sel ? sq : -1); };
  const restart = (p: { mode?: Mode; me?: 'w' | 'b' } = {}): boolean => {
    if (moves.length > 1 && !end && !window.confirm(t.confirm)) return false;
    stopThinking(); setMoves([]); setSel(-1); setAsking(null); setHint('');
    if (p.mode) setMode(p.mode);
    if (p.me) { setMe(p.me); setFlipped(p.me === 'b'); }
    return true;
  };
  const undo = () => { stopThinking(); setSel(-1); setAsking(null); setHint(''); setMoves(m => { let n = m.length - 1; if (mode !== 'two' && (n % 2 ? 'b' : 'w') !== me) n--; return n < 0 ? m : m.slice(0, n); }); };
  const canUndo = moves.length > (mode !== 'two' && me === 'b' ? 1 : 0);
  const squareOf = (r: number, f: number) => (flipped ? r * 16 + 7 - f : (7 - r) * 16 + f);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = ({ ArrowUp: 16, ArrowDown: -16, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>)[e.key];
    if (d) { e.preventDefault(); const n = cursor + (flipped ? -d : d); if (!(n & 0x88)) { setCursor(n); boardRef.current?.querySelector<HTMLElement>(`[data-sq="${squareName(n)}"]`)?.focus(); } }
    else if (e.key === 'Escape' && sel >= 0) { e.stopPropagation(); setSel(-1); }
  };

  // Dragging works beside tapping: a press that hardly moves stays a tap.
  const press = useRef<{ sq: number; x: number; y: number; id: number; moved: boolean } | null>(null), dragged = useRef(false);
  const onDown = (e: React.PointerEvent) => {
    dragged.current = false;
    const el = (e.target as Element).closest<HTMLElement>('[data-sq]');
    if (!el || e.button !== 0) return;
    const sq = parseSquare(el.dataset.sq!);
    if (mine(sq) && !computer && !end) press.current = { sq, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  };
  const onMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p || e.pointerId !== p.id || (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6)) return;
    if (!p.moved) { p.moved = true; boardRef.current!.setPointerCapture(e.pointerId); setSel(p.sq); }
    setDrag({ sq: p.sq, x: e.clientX, y: e.clientY, size: boardRef.current!.clientWidth / 8 });
  };
  const onUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null; setDrag(null);
    if (!p?.moved) return;
    dragged.current = true;
    setTimeout(() => { dragged.current = false; }, 0); // only the click of this very drag
    const r = boardRef.current!.getBoundingClientRect(), f = Math.floor(((e.clientX - r.left) / r.width) * 8), k = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (e.type !== 'pointerup' || f < 0 || f > 7 || k < 0 || k > 7 || !tryMove(p.sq, squareOf(k, f))) setSel(-1);
  };

  const status = end ? (end.reason === 'mate' ? (mode === 'two' ? fmt(t.win, { s: end.winner === 'w' ? t.white : t.black }) : end.winner === me ? t.youWin : t.youLose) : t.draws[end.reason])
    : `${checked >= 0 ? `${t.check} ` : ''}${computer ? (failed ? '' : t.thinking) : mode === 'two' ? fmt(t.turn, { s: side === 'w' ? t.white : t.black }) : t.yours}`;
  const taken = useMemo(() => {
    const left = Array(16).fill(0) as number[];
    for (const x of pos.board) left[x]++;
    const gone = (o: number) => [5, 4, 3, 2, 1].flatMap(k => Array(Math.max(0, [0, 8, 2, 2, 2, 1][k] - left[k + o])).fill(k + o) as number[]);
    return { w: gone(8), b: gone(0), diff: [1, 2, 3, 4, 5].reduce((a, k) => a + (left[k] - left[k + 8]) * VALUE[k], 0) };
  }, [pos]);
  const result = end ? (end.winner === 'w' ? '1-0' : end.winner === 'b' ? '0-1' : '1/2-1/2') : '*';
  const text = pgn(g.sans, result, { date: '????.??.??' });
  const hintSquares = hint ? [parseSquare(hint.slice(0, 2)), parseSquare(hint.slice(2, 4))] : [], lastSquares = last ? [parseSquare(last.slice(0, 2)), parseSquare(last.slice(2, 4))] : [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-60"><SelectField label={t.opponent} value={mode} onChange={m => { restart({ mode: m }); }} options={MODES.map(m => [m, m === 'two' ? t.two : t.levels[m]] as const)} /></div>
        {mode !== 'two' && <Choice label={t.you} value={me} onChange={m => { restart({ me: m }); }} options={[['w', t.white], ['b', t.black]]} />}
      </div>
      {failed && <p role="alert" className="border-2 border-border bg-red-200 p-2 text-sm text-black">{t.failed}</p>}
      <Stage labels={GAME_LABELS[lang]} stats={<>
        {(['w', 'b'] as const).map(c => <Stat key={c} label={c === 'w' ? t.white : t.black} testId={`taken-${c}`} value={<span className="inline-flex flex-wrap items-center align-middle">{taken[c].map((p, i) => <Piece key={i} piece={p} className="-mx-0.5 h-4 w-4" />)}{(c === 'w' ? taken.diff : -taken.diff) > 0 && <span className="ml-1">+{Math.abs(taken.diff)}</span>}</span>} />)}
      </>}>
        {expanded => (
          <div className={`flex w-full flex-col items-center gap-3 ${expanded ? 'landscape:flex-row landscape:items-start landscape:justify-center' : 'md:flex-row md:items-start md:justify-center'}`}>
            <div className="w-full space-y-2" style={{ maxWidth: expanded ? 'min(96vw, 82dvh)' : 'min(100%, 34rem)' }}>
              <div className="relative">
                <div ref={boardRef} role="grid" aria-label={t.board} onKeyDown={onKey} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-testid="board"
                  className="aspect-square w-full touch-none select-none border-2 border-black">
                  {Array.from({ length: 8 }, (_, r) => (
                    <div key={r} role="row" className="grid h-[12.5%] grid-cols-8">
                      {Array.from({ length: 8 }, (_, f) => {
                        const sq = squareOf(r, f), x = pos.board[sq], dark = ((sq >> 4) + sq) % 2 === 0, can = targets.some(m => to(m) === sq), name = squareName(sq);
                        const mark = sq === sel ? 'bg-yellow-300' : hintSquares.includes(sq) ? 'bg-sky-300' : sq === checked ? 'bg-red-400' : lastSquares.includes(sq) ? (dark ? 'bg-[#b9b04e]' : 'bg-[#f2e58b]') : dark ? 'bg-[#7c9a6d]' : 'bg-[#f0e6c8]';
                        return (
                          <button key={f} type="button" role="gridcell" data-sq={name} tabIndex={sq === cursor ? 0 : -1} aria-selected={sq === sel} onClick={() => { if (!dragged.current) tap(sq); }}
                            aria-label={`${name}: ${x ? `${x > 8 ? t.black : t.white} ${t.pieces[x & 7]}` : t.empty}${can ? `, ${t.can}` : ''}`}
                            className={`relative flex min-h-0 min-w-0 items-center justify-center outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-blue-600 ${mark}`}>
                            {f === 0 && <span className="absolute left-0.5 top-0 text-[0.6rem] font-bold text-black/70" aria-hidden="true">{name[1]}</span>}
                            {r === 7 && <span className="absolute bottom-0 right-0.5 text-[0.6rem] font-bold text-black/70" aria-hidden="true">{name[0]}</span>}
                            {x > 0 && <Piece piece={x} className={`h-[92%] w-[92%] ${drag?.sq === sq ? 'opacity-25' : ''}`} />}
                            {can && <span aria-hidden="true" className={`absolute rounded-full ${x ? 'inset-[4%] border-[5px] border-black/40' : 'h-[28%] w-[28%] bg-black/40'}`} />}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
                {asking && (
                  <div role="dialog" aria-label={t.promote} className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setAsking(null); } }}>
                    <p className="font-bold text-white">{t.promote}</p>
                    <div className="flex gap-2">{legal.filter(m => from(m) === asking.from && to(m) === asking.to).map((m, i) => <button key={m} type="button" autoFocus={i === 0} aria-label={t.pieces[promo(m)]} onClick={() => commit(moveToUci(m))} className="h-16 w-16 border-2 border-black bg-[#f0e6c8] p-1 hover:bg-yellow-300 focus-visible:bg-yellow-300"><Piece piece={promo(m) + pos.turn} /></button>)}</div>
                    <button type="button" className="border-2 border-white px-3 py-1 text-sm font-bold text-white" onClick={() => { setAsking(null); setSel(-1); }}>{t.cancel}</button>
                  </div>
                )}
              </div>
              {/* Inside the stage, or full screen would hide it. */}
              {drag && <div className="pointer-events-none fixed z-[70]" style={{ width: drag.size, height: drag.size, left: drag.x - drag.size / 2, top: drag.y - drag.size / 2 }}><Piece piece={pos.board[drag.sq]} className="h-full w-full" /></div>}
              <p className="min-h-[1.75rem] text-center text-lg font-black" role="status" data-testid="status">{status}{hint && ` ${fmt(t.hintText, { m: `${hint.slice(0, 2)} → ${hint.slice(2, 4)}` })}`}</p>
            </div>
            <div className="w-full max-w-[34rem] space-y-3 md:w-72 md:shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={gameButton} onClick={() => restart()}><RotateCcw className="h-4 w-4" />{t.newGame}</button>
                <button type="button" className={gameButton} disabled={!canUndo} onClick={undo}><Undo2 className="h-4 w-4" />{t.undo}</button>
                <button type="button" className={gameButton} disabled={!!end || computer || busy || failed} onClick={() => { setSel(-1); ask('hard', moves, setHint); }}><Lightbulb className="h-4 w-4" />{t.hint}</button>
                <button type="button" className={gameButton} aria-pressed={flipped} onClick={() => setFlipped(!flipped)}><FlipVertical2 className="h-4 w-4" />{t.flip}</button>
              </div>
              <section aria-label={t.moves} className="border-2 border-border">
                <h2 className="border-b-2 border-border px-2 py-1 text-sm font-bold">{t.moves}</h2>
                {!g.sans.length && <p className="p-2 text-sm text-muted-foreground">{t.none}</p>}
                <ol ref={listRef} className="max-h-40 overflow-y-auto text-sm md:max-h-72" data-testid="moves">
                  {Array.from({ length: Math.ceil(g.sans.length / 2) }, (_, i) => <li key={i} className="grid grid-cols-[2.5rem_1fr_1fr] px-2 py-0.5 odd:bg-muted"><span className="text-muted-foreground">{i + 1}.</span><span>{figures(g.sans[i * 2])}</span><span>{g.sans[i * 2 + 1] ? figures(g.sans[i * 2 + 1]) : ''}</span></li>)}
                </ol>
              </section>
              {end && <Button className="w-full" onClick={() => restart()}>{t.newGame}</Button>}
            </div>
          </div>
        )}
      </Stage>
      <div className="flex flex-wrap gap-3">
        <CopyButton value={g.sans.length ? text : ''} label={t.copyPgn} />
        {g.sans.length > 0 && <DownloadTextButton text={text} filename="chess-game.pgn" mime="application/x-chess-pgn" label={t.pgn} />}
        <CopyButton value={toFen(pos)} label={t.copyFen} />
      </div>
      <p className="text-xs text-muted-foreground">{t.keys}</p>
    </div>
  );
}
