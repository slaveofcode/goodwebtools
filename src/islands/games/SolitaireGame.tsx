import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { FastForward, Lightbulb, RotateCcw, RotateCw, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { autoStep, bestMove, canComplete, deal, draw, fromSaved, hintMove, isRed, isWon, lifted, move, rank, suit, type Card, type From, type Game, type To } from '@/tools/games/solitaire.lib';
import { GAME_LABELS, Stage, Stat, clock, gameButton, useSeconds } from './ui';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Klondike solitaire: bring all cards to the four piles at the top, each suit from ace to king. Tap a card to send it where it fits, or drag it.',
  one: 'Draw 1', three: 'Draw 3', newGame: 'New game', undo: 'Undo', hint: 'Hint', finish: 'Finish', time: 'Time', moves: 'Moves', wins: 'Won', board: 'Solitaire table', confirm: 'Deal a new game? This one will be lost.',
  suits: ['spades', 'hearts', 'clubs', 'diamonds'], ranks: ['', 'ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'], card: '{r} of {s}', hidden: '{n} closed cards', stock: 'Stock, {n} cards', turn: 'Turn the stock over', waste: 'Open pile', emptyWaste: 'Open pile, empty', found: 'Pile for {s}, {n} of 13', column: 'Column {n}', emptyColumn: 'Column {n}, empty',
  won: 'You won!', wonText: '{t}, {m} moves.', noHint: 'No useful move left on the table. Draw a card, or undo.', drawHint: 'Draw a card from the stock.', moveHint: 'Move the marked card.', held: 'Choose where to put it: left and right, then Enter. Esc puts it back.',
  help: 'Columns go down from king to ace in alternating colours, and only a king may start an empty column. Keyboard: arrows to move around, Enter to send a card where it fits, M to pick it up and choose the place yourself, D to draw, Ctrl+Z to undo.',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Solitaire Klondike: kumpulkan semua kartu ke empat tumpukan di atas, tiap lambang dari as sampai king. Ketuk kartu untuk mengirimnya ke tempat yang cocok, atau seret.',
    one: 'Ambil 1', three: 'Ambil 3', newGame: 'Main baru', undo: 'Urungkan', hint: 'Petunjuk', finish: 'Selesaikan', time: 'Waktu', moves: 'Langkah', wins: 'Menang', board: 'Meja solitaire', confirm: 'Bagikan kartu baru? Permainan ini akan hilang.',
    suits: ['sekop', 'hati', 'keriting', 'wajik'], ranks: ['', 'as', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'], card: '{r} {s}', hidden: '{n} kartu tertutup', stock: 'Tumpukan ambil, {n} kartu', turn: 'Balik tumpukan ambil', waste: 'Tumpukan terbuka', emptyWaste: 'Tumpukan terbuka, kosong', found: 'Tumpukan {s}, {n} dari 13', column: 'Kolom {n}', emptyColumn: 'Kolom {n}, kosong',
    won: 'Anda menang!', wonText: '{t}, {m} langkah.', noHint: 'Tidak ada langkah berguna di meja. Ambil kartu atau urungkan.', drawHint: 'Ambil kartu dari tumpukan.', moveHint: 'Pindahkan kartu yang ditandai.', held: 'Pilih tempatnya: kiri dan kanan, lalu Enter. Esc untuk mengembalikan.',
    help: 'Kolom disusun turun dari king ke as dengan warna bergantian, dan hanya king yang boleh mengisi kolom kosong. Keyboard: panah untuk berpindah, Enter untuk mengirim kartu ke tempat yang cocok, M untuk mengangkat dan memilih tempatnya sendiri, D untuk mengambil kartu, Ctrl+Z untuk mengurungkan.',
  },
};
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k]));
const STORE = 'gwt:solitaire:v1', WINS = 'gwt:solitaire:wins';
/** Our own suit signs, so no system font or emoji is involved. */
const SIGN = ['M50 6C62 28 90 40 90 62c0 22-26 28-36 12 1 9 4 15 10 20H36c6-5 9-11 10-20-10 16-36 10-36-12C10 40 38 28 50 6z', 'M50 92C20 66 8 50 8 32 8 6 40 2 50 26 60 2 92 6 92 32c0 18-12 34-42 60z', 'M50 6a21 21 0 0 1 17 33 21 21 0 1 1-13 34c1 9 4 15 10 21H36c6-6 9-12 10-21a21 21 0 1 1-13-34A21 21 0 0 1 50 6z', 'M50 4l34 46-34 46-34-46z'];
const Sign = ({ s, className }: { s: number; className?: string }) => <svg viewBox="0 0 100 100" className={className} fill="currentColor" aria-hidden="true"><path d={SIGN[s]} /></svg>;
const FACE = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const box = 'absolute left-0 w-[var(--w)] h-[var(--h)] rounded-[calc(var(--w)*0.1)] border-2 border-black';
function CardFace({ c }: { c: Card }) {
  return (
    <span className={`relative block h-full w-full overflow-hidden rounded-[inherit] bg-white ${isRed(c) ? 'text-red-600' : 'text-black'}`} aria-hidden="true">
      <span className="absolute left-[6%] top-[3%] flex items-center gap-[6%] text-[calc(var(--w)*0.34)] font-black leading-none tracking-tighter">{FACE[rank(c)]}<Sign s={suit(c)} className="h-[calc(var(--w)*0.26)] w-[calc(var(--w)*0.26)]" /></span>
      <Sign s={suit(c)} className="absolute bottom-[7%] right-[8%] h-[calc(var(--w)*0.56)] w-[calc(var(--w)*0.56)]" />
    </span>
  );
}
const BACK: CSSProperties = { backgroundColor: '#7c3aed', backgroundImage: 'repeating-linear-gradient(45deg, #ffffff40 0 3px, transparent 3px 9px)' };
interface Held { from: From; index: number }
const PLACES = ['stock', 'waste', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];

export default function SolitaireGame({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [g, setG] = useState<Game | null>(null);
  const [past, setPast] = useState<Game[]>([]);
  const [three, setThree] = useState(false);
  const [wins, setWins] = useState(0);
  const [note, setNote] = useState('');
  const [mark, setMark] = useState<string[]>([]);
  const [held, setHeld] = useState<Held | null>(null);
  const [cur, setCur] = useState<{ p: string; i: number }>({ p: 'stock', i: 0 });
  const [drag, setDrag] = useState<(Held & { x: number; y: number; dx: number; dy: number; w: number }) | null>(null);
  const [auto, setAuto] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null), dragged = useRef(false);
  const won = !!g && isWon(g);
  const [seconds, setSeconds] = useSeconds(!!g && g.moves > 0 && !won);

  const clear = () => { setNote(''); setMark([]); setHeld(null); };
  const fresh = useCallback((three3: boolean) => { setG(deal(three3)); setPast([]); setSeconds(0); setAuto(false); setNote(''); setMark([]); setHeld(null); }, [setSeconds]);
  useEffect(() => {
    const w = loadJson<number>(WINS); if (typeof w === 'number' && w > 0) setWins(Math.floor(w));
    const s = loadJson<{ game: unknown; seconds: number }>(STORE), old = fromSaved(s?.game);
    if (old && !isWon(old)) { setG(old); setThree(old.three); setSeconds(Math.max(0, Math.floor(Number(s!.seconds) || 0))); } else { const d = (s?.game as Game | undefined)?.three === true; setThree(d); fresh(d); }
  }, [fresh, setSeconds]);
  useEffect(() => { if (g) saveJson(STORE, { game: g, seconds }); }, [g, seconds]);
  useEffect(() => { if (won) setWins(w => { saveJson(WINS, w + 1); return w + 1; }); }, [won]);

  const commit = (n: Game | null): boolean => { clear(); if (!n || n === g || !g) return false; setPast(p => [...p.slice(-499), g]); setG(n); return true; };
  const tapDraw = () => { if (g && !won) commit(draw(g)); };
  const tapCard = (from: From, index: number) => {
    if (!g || won || dragged.current) return;
    if (held) { drop(from[0] === 'f' ? 'found' : (from as To)); return; }
    const m = bestMove(g, from, index);
    commit(m && move(g, m));
  };
  const drop = (to: To) => { if (g && held) commit(move(g, { ...held, to })); };
  const undo = () => { const p = past[past.length - 1]; if (!p || won) return; setPast(past.slice(0, -1)); setG(p); setAuto(false); clear(); };
  const hint = () => {
    if (!g) return;
    const m = hintMove(g);
    setHeld(null);
    if (m) { const from = m.from === 'waste' ? 'waste' : `${m.from}:${m.index ?? 0}`; setMark([from, m.to === 'found' ? `f${suit(lifted(g, m.from, m.index)[0])}` : m.to]); setNote(t.moveHint); }
    else if (g.stock.length || g.waste.length > 1) { setMark(['stock']); setNote(t.drawHint); } else setNote(t.noHint);
  };
  useEffect(() => {
    if (!auto || !g) return;
    const n = autoStep(g);
    if (!n) { setAuto(false); return; }
    const id = setTimeout(() => setG(n), 90);
    return () => clearTimeout(id);
  }, [auto, g]);
  const restart = (d: boolean) => { if (g && !won && g.moves > 0 && !window.confirm(t.confirm)) return; setThree(d); fresh(d); };

  // ---- keyboard: one focusable spot at a time
  const openCount = (p: string) => (p[0] === 't' ? Math.max(1, g?.tab[Number(p[1])].up.length ?? 1) : 1);
  const focus = (p: string, i: number) => { setCur({ p, i }); requestAnimationFrame(() => tableRef.current?.querySelector<HTMLElement>('[data-cur="1"]')?.focus()); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!g) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = PLACES.indexOf(cur.p), top = n < 6;
    const run = (f: () => void) => { e.preventDefault(); f(); };
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') run(() => { const to = PLACES[n + (e.key === 'ArrowLeft' ? -1 : 1)]; if (to) focus(to, openCount(to) - 1); });
    else if (e.key === 'ArrowUp') run(() => { if (top) return; if (cur.i > 0 && !held) focus(cur.p, cur.i - 1); else { const to = ['stock', 'waste', 'waste', 'f0', 'f1', 'f2', 'f3'][Number(cur.p[1])]; focus(to, 0); } });
    else if (e.key === 'ArrowDown') run(() => { if (!top) { if (cur.i < openCount(cur.p) - 1) focus(cur.p, cur.i + 1); } else { const to = `t${{ stock: 0, waste: 1, f0: 3, f1: 4, f2: 5, f3: 6 }[cur.p]}`; focus(to, held ? openCount(to) - 1 : 0); } });
    else if (e.key.toLowerCase() === 'd') run(tapDraw);
    else if (e.key.toLowerCase() === 'm') run(() => { if (cur.p !== 'stock' && lifted(g, cur.p as From, cur.i).length) { setHeld({ from: cur.p as From, index: cur.i }); setMark([]); setNote(t.held); } });
    else if (e.key === 'Escape' && held) { e.stopPropagation(); run(clear); }
    else if ((e.key === 'Enter' || e.key === ' ') && held) run(() => { if (cur.p[0] === 'f') drop('found'); else if (cur.p[0] === 't') drop(cur.p as To); else clear(); });
  };

  // ---- dragging
  const grab = (e: React.PointerEvent, from: From, index: number) => {
    dragged.current = false;
    if (e.button !== 0 || !g || won || held) return;
    const r = e.currentTarget.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, id = e.pointerId;
    let on = false;
    const mv = (ev: PointerEvent) => {
      if (ev.pointerId !== id || (!on && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6)) return;
      if (!on) { on = true; clear(); }
      setDrag({ from, index, x: ev.clientX, y: ev.clientY, dx: sx - r.left, dy: sy - r.top, w: r.width });
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      setDrag(null);
      if (!on) return;
      dragged.current = true; setTimeout(() => { dragged.current = false; }, 0);
      if (ev.type !== 'pointerup') return;
      // Look under the pointer first, then under the middle of the card's top edge.
      const cx = ev.clientX - (sx - r.left) + r.width / 2, cy = ev.clientY - (sy - r.top) + r.height / 4;
      for (const [x, y] of [[ev.clientX, ev.clientY], [cx, cy]]) {
        const to = document.elementsFromPoint(x, y).map(el => (el as HTMLElement).dataset?.drop).find(Boolean) as To | undefined, n = to && move(g, { from, index, to });
        if (n) { commit(n); return; }
      }
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };

  const name = (c: Card) => fmt(t.card, { r: t.ranks[rank(c)], s: t.suits[suit(c)] });
  const isMoving = (from: string, i: number) => !!drag && drag.from === from && i >= drag.index;
  const isHeld = (from: string, i: number) => !!held && held.from === from && i >= held.index;
  const ring = (on: boolean) => (on ? 'outline outline-[3px] outline-offset-0 outline-yellow-400 z-10' : '');
  const at = (p: string, i = 0) => ({ tabIndex: cur.p === p && cur.i === i ? 0 : -1, 'data-cur': cur.p === p && cur.i === i ? '1' : undefined, onFocus: () => { if (cur.p !== p || cur.i !== i) setCur({ p, i }); } });
  // The focused card may have moved away; keep one spot reachable by Tab.
  const curGone = !!g && cur.p[0] === 't' && cur.i >= openCount(cur.p);
  useEffect(() => { if (curGone) setCur(c => ({ p: c.p, i: openCount(c.p) - 1 })); }, [curGone]); // eslint-disable-line react-hooks/exhaustive-deps
  const waste = g?.waste.slice(g.three ? -3 : -1) ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <Stage labels={GAME_LABELS[lang]} stats={<><Stat label={t.time} value={clock(seconds)} testId="time" /><Stat label={t.moves} value={g?.moves ?? 0} testId="moves" /><Stat label={t.wins} value={wins} testId="wins" /></>}>
        {expanded => (
          <div className="w-full" style={{ maxWidth: expanded ? 'min(100%, 95dvh)' : '46rem' }}>
            <div className="flex flex-wrap items-center justify-center gap-2 pb-3">
              {([[false, t.one], [true, t.three]] as const).map(([v, l]) => <button key={l} type="button" className={gameButton} aria-pressed={three === v} onClick={() => { if (three !== v) restart(v); }}>{l}</button>)}
              <button type="button" className={gameButton} onClick={() => restart(three)}><RotateCcw className="h-4 w-4" />{t.newGame}</button>
              <button type="button" className={gameButton} disabled={!past.length || won} onClick={undo}><Undo2 className="h-4 w-4" />{t.undo}</button>
              <button type="button" className={gameButton} disabled={!g || won} onClick={hint}><Lightbulb className="h-4 w-4" />{t.hint}</button>
              {g && canComplete(g) && !auto && <button type="button" className={`${gameButton} bg-yellow-300 text-black`} onClick={() => { clear(); setPast(p => [...p, g]); setAuto(true); }}><FastForward className="h-4 w-4" />{t.finish}</button>}
            </div>
            <div className="border-2 border-black bg-[#2f6f63] p-1.5 sm:p-4">
              <div className="[container-type:inline-size]">
                <div ref={tableRef} role="group" aria-label={t.board} onKeyDown={onKey} data-testid="table" className="relative select-none [--g:1.2cqw] [--h:calc(var(--w)*1.4)] [--w:calc((100cqw-6*var(--g))/7)]" style={{ minHeight: 'calc(var(--h) * 4.6)' }}>
                  {/* Stock, open pile and the four suits */}
                  <div className="grid h-[var(--h)] grid-cols-7 gap-[var(--g)]">
                    <div className="relative">
                      <button type="button" {...at('stock')} onClick={tapDraw} data-testid="stock" aria-label={g?.stock.length ? fmt(t.stock, { n: g.stock.length }) : t.turn} className={`${box} flex items-center justify-center text-white/70 outline-none focus-visible:ring-4 focus-visible:ring-yellow-300 ${ring(mark.includes('stock'))} ${g?.stock.length ? '' : 'border-dashed border-white/60'}`} style={g?.stock.length ? BACK : undefined}>{g && !g.stock.length && <RotateCw className="h-1/3 w-1/3" />}</button>
                    </div>
                    <div className="relative col-span-2">
                      {!waste.length && <button type="button" {...at('waste')} aria-label={t.emptyWaste} className={`${box} border-dashed border-white/60 outline-none focus-visible:ring-4 focus-visible:ring-yellow-300`} />}
                      {waste.map((c, i) => {
                        const lastOne = i === waste.length - 1;
                        return <button key={c} type="button" {...(lastOne ? at('waste') : { tabIndex: -1 })} disabled={!lastOne} aria-hidden={!lastOne} data-testid={lastOne ? 'waste' : undefined} data-card={c} aria-label={name(c)} onClick={() => tapCard('waste', 0)} onPointerDown={e => grab(e, 'waste', 0)}
                          className={`${box} touch-none outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-yellow-300 ${lastOne ? ring(mark.includes('waste') || isHeld('waste', 0)) : ''} ${lastOne && isMoving('waste', 0) ? 'opacity-30' : ''}`} style={{ left: `calc(var(--w) * ${i * 0.42})` }}><CardFace c={c} /></button>;
                      })}
                    </div>
                    {[0, 1, 2, 3].map(s => {
                      const n = g?.found[s] ?? 0, from = `f${s}` as From;
                      return (
                        <div key={s} className="relative">
                          <button type="button" {...at(from)} data-drop="found" data-testid={from} aria-label={fmt(t.found, { s: t.suits[s], n })} onClick={() => tapCard(from, 0)} onPointerDown={e => { if (n) grab(e, from, 0); }}
                            className={`${box} touch-none text-white/50 outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-yellow-300 ${n ? '' : 'flex items-center justify-center border-dashed border-white/60'} ${ring(mark.includes(from) || isHeld(from, 0))}`}>
                            {n > 0 ? <CardFace c={s * 13 + n - 1 - (isMoving(from, 0) && n > 1 ? 1 : 0)} /> : <Sign s={s} className="h-1/2 w-1/2" />}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {/* The seven columns */}
                  <div className="mt-[calc(var(--h)*0.2)] grid grid-cols-7 gap-[var(--g)]">
                    {(g?.tab ?? Array.from({ length: 7 }, () => ({ down: [], up: [] }))).map((p, i) => {
                      const from = `t${i}` as From, d = p.down.length, step = Math.min(0.3, 3 / Math.max(1, p.up.length + d * 0.4)), top = (k: number) => d * Math.min(0.13, step) + k * step;
                      return (
                        <div key={i} role="group" aria-label={fmt(t.column, { n: i + 1 }) + (d ? `, ${fmt(t.hidden, { n: d })}` : '')} data-drop={from} data-testid={from} className={`relative rounded-[calc(var(--w)*0.1)] ${mark.includes(from) && !p.up.length ? ring(true) : ''}`} style={{ height: `calc(var(--h) * ${1 + top(Math.max(0, p.up.length - 1))})`, minHeight: 'var(--h)' }}>
                          {!p.up.length && <button type="button" {...at(from)} data-drop={from} aria-label={fmt(t.emptyColumn, { n: i + 1 })} onClick={() => { if (held) drop(from as To); }} className={`${box} border-dashed border-white/40 outline-none focus-visible:ring-4 focus-visible:ring-yellow-300`} />}
                          {p.down.map((c, k) => <span key={c} aria-hidden="true" className={box} style={{ ...BACK, top: `calc(var(--h) * ${k * Math.min(0.13, step)})` }} />)}
                          {p.up.map((c, k) => (
                            <button key={c} type="button" {...at(from, k)} data-drop={from} data-card={c} aria-label={name(c)} onClick={() => tapCard(from, k)} onPointerDown={e => grab(e, from, k)}
                              className={`${box} touch-none outline-none focus-visible:z-10 focus-visible:ring-4 focus-visible:ring-yellow-300 ${ring(mark.includes(`${from}:${k}`) || (mark.includes(from) && k === p.up.length - 1) || isHeld(from, k))} ${isMoving(from, k) ? 'opacity-30' : ''}`} style={{ top: `calc(var(--h) * ${top(k)})` }}><CardFace c={c} /></button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                  {won && g && (
                    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/70 text-center text-white" role="status">
                      <span className="text-3xl font-black">{t.won}</span><span>{fmt(t.wonText, { t: clock(seconds), m: g.moves })}</span><Button onClick={() => fresh(three)}>{t.newGame}</Button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            {/* Inside the stage, or full screen would hide it. */}
            {drag && g && (
              <div className="pointer-events-none fixed z-[70]" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, '--w': `${drag.w}px`, '--h': `${drag.w * 1.4}px` } as CSSProperties}>
                {lifted(g, drag.from, drag.index).map((c, k) => <span key={c} className={`${box} shadow-brutal-sm`} style={{ top: `calc(var(--h) * ${k * 0.3})` }}><CardFace c={c} /></span>)}
              </div>
            )}
            <p className="mt-2 min-h-[1.5rem] text-center text-sm font-semibold" role="status" data-testid="note">{note}</p>
          </div>
        )}
      </Stage>
      <p className="text-xs text-muted-foreground">{t.help}</p>
    </div>
  );
}
