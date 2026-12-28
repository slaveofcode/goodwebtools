import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Download, GripVertical, Plus, StickyNote, Trash2, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton } from '@/components/ui/LoadFileButton';
import { Modal } from '@/components/ui/Modal';
import { downloadService } from '@/services/download';
import { formatTanggal, loadJson, todayIso } from '@/tools/documents/doc-common.lib';
import {
  LABELS, addCard, addColumn, boardCsv, cardAt, cleanBoard, dueState, fromJson, moveCard, moveColumn, newCard, nudge, removeCard, removeColumn, renameColumn, toJson, updateCard,
  type Board, type KCard, type Label, type Step,
} from '@/tools/playground/kanban.lib';
import { AreaField, SelectField, TextField, fieldBox, fmt, iconButton } from '@/islands/documents/DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Put tasks on cards and move them from column to column. Drag with the mouse, use the grip on a phone, or Shift and the arrow keys. The board is saved in this browser.',
  cols: ['To do', 'In progress', 'Done'], sample: ['Open a card to edit it', 'Drag me to the next column'], addCard: 'Add card', cardTitle: 'New card in {c}', add: 'Add', addColumn: 'Add column', newColumn: 'New column', colName: 'Column name', left: 'Move {c} left', right: 'Move {c} right', delCol: 'Delete column {c}', confirmCol: 'Delete “{c}” and its {n} cards?',
  edit: 'Edit card', title: 'Title', note: 'Note', due: 'Due date', labels: 'Labels', labelName: 'Name for {l}', rename: 'Rename labels', column: 'Column', del: 'Delete card', done: 'Done', drag: 'Drag {c}', moved: '{c}: {col}, place {n} of {m}', deleted: '“{c}” deleted.', undo: 'Undo',
  late: 'Overdue', today: 'Today', save: 'Save board', csv: 'CSV', open: 'Open board', bad: 'This file is not a saved board.', fresh: 'New board', confirmNew: 'Start a new board? All cards on this one will be deleted.', full: 'The browser’s storage is full, so changes are no longer saved. Save the board to a file.',
  keys: 'Keyboard: arrows go from card to card, Enter opens one, Shift + arrows move it, N adds a card, Delete removes it.', csvHead: ['Column', 'Card', 'Labels', 'Due date', 'Note'],
  colours: { red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple' } as Record<Label, string>,
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Tulis tugas di kartu lalu pindahkan dari kolom ke kolom. Seret dengan mouse, pakai pegangannya di ponsel, atau Shift dan tombol panah. Papan tersimpan di browser ini.',
    cols: ['Akan dikerjakan', 'Sedang dikerjakan', 'Selesai'], sample: ['Buka kartu untuk mengubahnya', 'Seret saya ke kolom berikutnya'], addCard: 'Tambah kartu', cardTitle: 'Kartu baru di {c}', add: 'Tambah', addColumn: 'Tambah kolom', newColumn: 'Kolom baru', colName: 'Nama kolom', left: 'Geser {c} ke kiri', right: 'Geser {c} ke kanan', delCol: 'Hapus kolom {c}', confirmCol: 'Hapus “{c}” beserta {n} kartunya?',
    edit: 'Ubah kartu', title: 'Judul', note: 'Catatan', due: 'Tenggat', labels: 'Label', labelName: 'Nama untuk {l}', rename: 'Ganti nama label', column: 'Kolom', del: 'Hapus kartu', done: 'Selesai', drag: 'Seret {c}', moved: '{c}: {col}, urutan {n} dari {m}', deleted: '“{c}” dihapus.', undo: 'Urungkan',
    late: 'Lewat', today: 'Hari ini', save: 'Simpan papan', csv: 'CSV', open: 'Buka papan', bad: 'Berkas ini bukan papan yang tersimpan.', fresh: 'Papan baru', confirmNew: 'Mulai papan baru? Semua kartu di papan ini akan dihapus.', full: 'Penyimpanan browser penuh, jadi perubahan tidak tersimpan lagi. Simpan papan ke berkas.',
    keys: 'Keyboard: panah berpindah kartu, Enter membukanya, Shift + panah memindahkannya, N menambah kartu, Delete menghapus.', csvHead: ['Kolom', 'Kartu', 'Label', 'Tenggat', 'Catatan'],
    colours: { red: 'Merah', orange: 'Oranye', yellow: 'Kuning', green: 'Hijau', blue: 'Biru', purple: 'Ungu' },
  },
};
const PAINT: Record<Label, string> = { red: 'bg-red-400', orange: 'bg-orange-400', yellow: 'bg-yellow-300', green: 'bg-green-400', blue: 'bg-sky-300', purple: 'bg-purple-300' };
const STORE = 'gwt:kanban-board:v1';
const start = (lang: Lang, cards = true): Board => ({
  labels: {}, columns: TR[lang].cols.map((title, i) => ({ id: `c${i}`, title, cards: i || !cards ? [] : TR[lang].sample.map((s, j) => ({ id: `s${j}`, title: s, note: '', labels: j ? [] : ['blue' as const], due: '' })) })),
});
interface Drag { id: string; x: number; y: number; dx: number; dy: number; w: number; col: string; index: number }

export default function KanbanBoard({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [board, setBoard] = useState<Board>(() => start(lang));
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const [error, setError] = useState('');
  const [today, setToday] = useState('');
  const [adding, setAdding] = useState<{ col: string; text: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [undo, setUndo] = useState<{ board: Board; text: string } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef(board);
  boardRef.current = board;

  useEffect(() => {
    const b = cleanBoard(loadJson<{ board?: unknown }>(STORE)?.board);
    if (b) setBoard(b);
    setToday(todayIso()); setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(STORE, JSON.stringify({ board })); setFull(false); } catch { setFull(true); }
  }, [board, loaded]);
  const cardEl = (id: string) => wrapRef.current?.querySelector<HTMLElement>(`[data-card="${id}"]`);
  useEffect(() => { if (focusId) { cardEl(focusId)?.focus(); setFocusId(null); } }, [focusId, board]);

  const change = (b: Board) => { setBoard(b); setUndo(null); setError(''); };
  const announce = useCallback((b: Board, id: string) => {
    const at = cardAt(b, id);
    if (at) setSaid(fmt(t.moved, { c: b.columns[at.col].cards[at.row].title, col: b.columns[at.col].title, n: at.row + 1, m: b.columns[at.col].cards.length }));
  }, [t]);
  const deleteCard = (c: KCard) => {
    const at = cardAt(board, c.id)!, next = removeCard(board, c.id), near = next.columns[at.col].cards[Math.min(at.row, next.columns[at.col].cards.length - 1)];
    setUndo({ board, text: fmt(t.deleted, { c: c.title }) }); setBoard(next); setOpenId(null);
    if (near) setFocusId(near.id);
  };
  const submitCard = () => {
    if (!adding?.text.trim()) return;
    change(addCard(board, adding.col, newCard(adding.text.trim())));
    setAdding({ ...adding, text: '' });
  };

  const onKey = (e: React.KeyboardEvent, c: KCard, colId: string) => {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    const step = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, Step>)[e.key];
    if (step && e.shiftKey) {
      e.preventDefault();
      const next = nudge(board, c.id, step);
      if (next !== board) { change(next); setFocusId(c.id); announce(next, c.id); }
    } else if (step) {
      e.preventDefault();
      const at = cardAt(board, c.id)!;
      if (step === 'up' || step === 'down') { const n = board.columns[at.col].cards[at.row + (step === 'up' ? -1 : 1)]; if (n) cardEl(n.id)?.focus(); return; }
      for (let i = at.col + (step === 'left' ? -1 : 1); board.columns[i]; i += step === 'left' ? -1 : 1) {
        const k = board.columns[i].cards; // skip empty columns
        if (k.length) { cardEl(k[Math.min(at.row, k.length - 1)].id)?.focus(); return; }
      }
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpenId(c.id); }
    else if (e.key === 'Delete') { e.preventDefault(); deleteCard(c); }
    else if (e.key.toLowerCase() === 'n') { e.preventDefault(); setAdding({ col: colId, text: '' }); }
  };

  // ---- dragging: the whole card with a mouse, the grip by touch (so the page can still scroll)
  const swallow = useRef(false);
  const beginDrag = (e: React.PointerEvent, c: KCard, grip: boolean) => {
    if (e.button !== 0 || (e.pointerType === 'touch' && !grip)) return;
    if (grip) { e.preventDefault(); e.stopPropagation(); }
    const el = cardEl(c.id)!, r = el.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY }, pid = e.pointerId;
    let state: Drag | null = null, timer = 0;
    const place = (x: number, y: number): Pick<Drag, 'col' | 'index'> | null => {
      const cols = [...(wrapRef.current?.querySelectorAll<HTMLElement>('[data-col]') ?? [])];
      if (!cols.length) return null;
      const dist = (n: HTMLElement) => { const b = n.getBoundingClientRect(); return x < b.left ? b.left - x : x > b.right ? x - b.right : 0; };
      const col = cols.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      const cards = [...col.querySelectorAll<HTMLElement>('[data-card]')].filter(n => n.dataset.card !== c.id);
      return { col: col.dataset.col!, index: cards.filter(n => { const b = n.getBoundingClientRect(); return y > b.top + b.height / 2; }).length };
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      if (!state && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < 5) return;
      ev.preventDefault();
      const p = place(ev.clientX, ev.clientY);
      if (!p) return;
      if (!state) timer = window.setInterval(scroll, 16);
      state = { id: c.id, x: ev.clientX, y: ev.clientY, dx: from.x - r.left, dy: from.y - r.top, w: r.width, ...p };
      setDrag(state);
    };
    // Near an edge the board and the page scroll along.
    const scroll = () => {
      if (!state || !wrapRef.current) return;
      const b = wrapRef.current.getBoundingClientRect();
      if (state.x > b.right - 40) wrapRef.current.scrollLeft += 10; else if (state.x < b.left + 40) wrapRef.current.scrollLeft -= 10;
      if (state.y > window.innerHeight - 40) window.scrollBy(0, 10); else if (state.y < 40) window.scrollBy(0, -10);
    };
    const stop = (drop: boolean) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', cancel); window.removeEventListener('keydown', esc, true);
      window.clearInterval(timer); setDrag(null);
      if (!state) return;
      swallow.current = true; setTimeout(() => { swallow.current = false; }, 0); // the click after a drag must not open the card
      if (drop) { const next = moveCard(boardRef.current, c.id, state.col, state.index); change(next); announce(next, c.id); }
    };
    const up = (ev: PointerEvent) => { if (ev.pointerId === pid) stop(true); };
    const cancel = (ev: PointerEvent) => { if (ev.pointerId === pid) stop(false); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false); } };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', cancel); window.addEventListener('keydown', esc, true);
  };

  const due = (c: KCard) => {
    const s = today ? dueState(c.due, today) : null;
    if (!s) return null;
    const tone = { late: 'bg-red-400 text-black', today: 'bg-yellow-300 text-black', soon: 'bg-muted', later: 'bg-muted' }[s];
    return <span className={`inline-flex items-center gap-1 border-2 border-border px-1.5 text-xs font-semibold ${tone}`}><CalendarDays className="h-3 w-3" />{s === 'late' ? `${t.late}: ` : ''}{s === 'today' ? t.today : formatTanggal(c.due, lang)}</span>;
  };
  const face = (c: KCard) => (
    <>
      {c.labels.length > 0 && <span className="mb-1.5 flex flex-wrap gap-1">{c.labels.map(l => <span key={l} className={`border-2 border-border px-1.5 text-xs font-semibold text-black ${PAINT[l]}`}>{board.labels[l] || t.colours[l]}</span>)}</span>}
      <span className="block whitespace-pre-wrap break-words text-sm font-semibold">{c.title}</span>
      {(c.due || c.note) && <span className="mt-1.5 flex flex-wrap items-center gap-2">{due(c)}{c.note && <StickyNote className="h-4 w-4 text-muted-foreground" aria-label={t.note} />}</span>}
    </>
  );
  const gap = <li aria-hidden="true" className="h-10 border-2 border-dashed border-accent" />;
  const at = openId ? cardAt(board, openId) : null, open = at && board.columns[at.col].cards[at.row], dragged = drag && cardAt(board, drag.id);
  const closeCard = useCallback(() => { setOpenId(id => { if (id) setFocusId(id); return null; }); }, []);
  const save = (s: string, name: string, type: string) => void downloadService.download(new Blob([s], { type }), name);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      {full && <Alert variant="error">{t.full}</Alert>}
      <div ref={wrapRef} className={`flex items-start gap-3 overflow-x-auto pb-3 ${drag ? 'select-none' : ''}`} data-testid="board">
        {board.columns.map((col, ci) => {
          let slot = 0;
          return (
            <section key={col.id} data-col={col.id} aria-label={col.title} className="w-[17rem] shrink-0 border-2 border-border bg-muted p-2 shadow-brutal-sm">
              <div className="flex items-center gap-1">
                <input value={col.title} aria-label={t.colName} maxLength={200} onChange={e => change(renameColumn(board, col.id, e.target.value))} className="min-w-0 flex-1 bg-transparent px-1 py-1 text-sm font-bold uppercase outline-none focus:ring-2 focus:ring-accent" />
                <span className="px-1 text-sm tabular-nums text-muted-foreground" data-testid="col-count">{col.cards.length}</span>
                {([[t.left, ArrowLeft, -1, ci === 0], [t.right, ArrowRight, 1, ci === board.columns.length - 1]] as const).map(([l, Icon, by, off]) => <button key={by} type="button" disabled={off} aria-label={fmt(l, { c: col.title })} onClick={() => change(moveColumn(board, col.id, by))} className="p-1.5 disabled:opacity-25"><Icon className="h-4 w-4" /></button>)}
                <button type="button" disabled={board.columns.length < 2} aria-label={fmt(t.delCol, { c: col.title })} className="p-1.5 disabled:opacity-25" onClick={() => { if (!col.cards.length || window.confirm(fmt(t.confirmCol, { c: col.title, n: col.cards.length }))) change(removeColumn(board, col.id)); }}><Trash2 className="h-4 w-4" /></button>
              </div>
              <ul className="mt-2 min-h-[2.5rem] space-y-2">
                {col.cards.map(c => {
                  const me = drag?.id === c.id, here = !me && drag?.col === col.id && drag.index === slot;
                  if (!me) slot++;
                  return [
                    here && <li key="gap" aria-hidden="true" className="h-10 border-2 border-dashed border-accent" />,
                    <li key={c.id}>
                      <div data-card={c.id} tabIndex={0} role="button" aria-label={c.title} onClick={() => { if (!swallow.current) setOpenId(c.id); }} onKeyDown={e => onKey(e, c, col.id)} onPointerDown={e => beginDrag(e, c, false)}
                        className={`flex cursor-pointer items-start gap-1 border-2 border-border bg-background p-2 outline-none focus-visible:ring-2 focus-visible:ring-accent ${me ? 'opacity-30' : ''}`}>
                        <div className="min-w-0 flex-1">{face(c)}</div>
                        <span role="presentation" title={fmt(t.drag, { c: c.title })} data-testid="grip" onPointerDown={e => beginDrag(e, c, true)} onClick={e => e.stopPropagation()} className="-m-1 cursor-grab touch-none p-2 text-muted-foreground"><GripVertical className="h-4 w-4" /></span>
                      </div>
                    </li>,
                  ];
                })}
                {drag?.col === col.id && drag.index >= slot && gap}
              </ul>
              {adding?.col === col.id ? (
                <form className="mt-2 space-y-2" onSubmit={e => { e.preventDefault(); submitCard(); }}>
                  <textarea autoFocus rows={2} value={adding.text} aria-label={fmt(t.cardTitle, { c: col.title })} maxLength={500} onChange={e => setAdding({ ...adding, text: e.target.value })} className={fieldBox}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submitCard(); } if (e.key === 'Escape') setAdding(null); }} />
                  <div className="flex gap-2"><Button type="submit" disabled={!adding.text.trim()}>{t.add}</Button><Button variant="ghost" onClick={() => setAdding(null)}>{t.done}</Button></div>
                </form>
              ) : <button type="button" onClick={() => setAdding({ col: col.id, text: '' })} className="mt-2 flex w-full items-center gap-1 p-2 text-left text-sm font-semibold hover:bg-accent hover:text-accent-foreground"><Plus className="h-4 w-4" />{t.addCard}</button>}
            </section>
          );
        })}
        <Button variant="secondary" className="shrink-0" onClick={() => change(addColumn(board, t.newColumn))}><Plus className="h-4 w-4" />{t.addColumn}</Button>
      </div>
      {drag && dragged && <div className="pointer-events-none fixed z-50 rotate-2 border-2 border-border bg-background p-2 shadow-brutal" style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.w }}>{face(board.columns[dragged.col].cards[dragged.row])}</div>}
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
      {undo && <div className="flex flex-wrap items-center gap-3 text-sm" role="status">{undo.text}<Button variant="secondary" onClick={() => { setBoard(undo.board); setUndo(null); }}><Undo2 className="h-4 w-4" />{t.undo}</Button></div>}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => save(toJson(board), 'kanban-board.json', 'application/json')}><Download className="h-4 w-4" />{t.save}</Button>
        <Button variant="secondary" onClick={() => save(`\ufeff${boardCsv(board, t.csvHead)}`, 'kanban-board.csv', 'text/csv;charset=utf-8')}><Download className="h-4 w-4" />{t.csv}</Button>
        <LoadFileButton label={t.open} accept=".json,application/json" onLoad={s => { const b = fromJson(s); if (b) change(b); else setError(t.bad); }} />
        <Button variant="ghost" onClick={() => { if (window.confirm(t.confirmNew)) change(start(lang, false)); }}>{t.fresh}</Button>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <p className="text-xs text-muted-foreground">{t.keys}</p>

      {open && at && (
        <Modal title={t.edit} onClose={closeCard}>
          <div className="max-h-[70vh] space-y-3 overflow-y-auto p-0.5">
            <AreaField label={t.title} rows={2} value={open.title} onChange={v => change(updateCard(board, open.id, { title: v.slice(0, 500) }))} />
            <AreaField label={t.note} rows={4} value={open.note} onChange={v => change(updateCard(board, open.id, { note: v.slice(0, 20_000) }))} />
            <div className="grid grid-cols-2 gap-3">
              <TextField type="date" label={t.due} value={open.due} onChange={v => change(updateCard(board, open.id, { due: v }))} />
              <SelectField label={t.column} value={board.columns[at.col].id} onChange={v => { const n = moveCard(board, open.id, v, MAX_INDEX); change(n); announce(n, open.id); }} options={board.columns.map(c => [c.id, c.title] as const)} />
            </div>
            <div role="group" aria-label={t.labels} className="space-y-1 text-sm">
              <span className="block font-semibold">{t.labels}</span>
              <div className="flex flex-wrap gap-2">
                {LABELS.map(l => { const on = open.labels.includes(l); return <button key={l} type="button" aria-pressed={on} onClick={() => change(updateCard(board, open.id, { labels: LABELS.filter(x => (x === l ? !on : open.labels.includes(x))) }))} className={`min-h-9 border-2 border-border px-2 text-black ${PAINT[l]} ${on ? 'font-bold shadow-brutal-sm' : 'opacity-50'}`}>{on ? '✓ ' : ''}{board.labels[l] || t.colours[l]}</button>; })}
              </div>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer font-semibold">{t.rename}</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">{LABELS.map(l => <TextField key={l} label={fmt(t.labelName, { l: t.colours[l].toLowerCase() })} value={board.labels[l] ?? ''} placeholder={t.colours[l]} onChange={v => change({ ...board, labels: { ...board.labels, [l]: v.slice(0, 40) } })} />)}</div>
            </details>
            <div className="flex flex-wrap justify-between gap-3">
              <Button onClick={closeCard}>{t.done}</Button>
              <button type="button" className={`${iconButton} w-auto gap-2 px-3 text-sm`} onClick={() => deleteCard(open)}><Trash2 className="h-4 w-4" />{t.del}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
const MAX_INDEX = Number.MAX_SAFE_INTEGER;
