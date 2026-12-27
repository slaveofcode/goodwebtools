import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CornerDownRight, FileDown, Image as ImageIcon, Maximize2, Minimize2, Move, Pencil, Plus, Redo2, Scan, Trash2, Undo2, ZoomIn, ZoomOut, FoldVertical, FileText, FileJson } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { LoadFileButton, fileExt } from '@/components/ui/LoadFileButton';
import { useExpand } from '@/hooks/useExpand';
import { downloadService } from '@/services/download';
import { loadJson, saveJson } from '@/tools/documents/doc-common.lib';
import { svgToPng } from '@/tools/documents/art.lib';
import {
  FONT, MAX_NODES, addChild, addSibling, balance, cleanMap, countNodes, find, fromJson, fromOutline, isInside, layout, mapSvg, moveTo, neighbour, node, parentOf, remove, setFolded, setText, shift, textY, toJson, toOutline,
  type Box, type Direction, type MapNode, type Measure,
} from '@/tools/draw/mindmap.lib';
import { Choice, fmt, iconButton } from '@/islands/documents/DocFields';
import type { Lang } from '@/i18n/config';

const en = {
  intro: 'Click a box and type. Tab adds a branch under it, Enter adds one beside it, and the map arranges itself. It is saved in this browser.',
  child: 'Add branch', sibling: 'Add beside', edit: 'Edit text', del: 'Delete', up: 'Move up', down: 'Move down', fold: 'Fold or unfold', moveMode: 'Move to…', undo: 'Undo', redo: 'Redo', zoomIn: 'Zoom in', zoomOut: 'Zoom out', fit: 'Show whole map', expand: 'Full screen', exit: 'Leave full screen',
  map: 'Mind map', text: 'Text of the branch', pick: 'Choose the branch to move “{t}” to. Press Esc to cancel.', cancel: 'Cancel', shape: 'Layout', both: 'Both sides', right: 'To the right',
  png: 'PNG', svg: 'SVG', json: 'Save map', outline: 'Outline (.md)', open: 'Open map or outline', bad: 'This file has no mind map or outline.', newMap: 'New map', confirm: 'Start a new map? The current one will be cleared.', count: 'Boxes: {n}', full: 'A map can have at most {n} boxes.', failed: 'The image could not be made. Try SVG instead.',
  help: 'Keyboard shortcuts', keys: [['Arrows', 'go to another box'], ['Tab', 'add a branch'], ['Enter', 'add a box beside it'], ['F2 or just type', 'edit the text'], ['Shift+Enter', 'new line in the text'], ['Delete', 'delete the branch'], ['Ctrl+↑ / Ctrl+↓', 'change the order'], ['M', 'move to another branch'], ['Space', 'fold or unfold'], ['Ctrl+Z / Ctrl+Y', 'undo or redo'], ['+ / − / 0', 'zoom, show all']],
  touch: 'Drag the background to move the map, pinch to zoom, double-tap a box to edit it, and drag a box onto another to move it there.', centre: 'Main idea',
};
const TR: Record<Lang, typeof en> = {
  en,
  id: {
    intro: 'Klik sebuah kotak lalu ketik. Tab menambah cabang di bawahnya, Enter menambah kotak di sebelahnya, dan peta tersusun sendiri. Tersimpan di browser ini.',
    child: 'Tambah cabang', sibling: 'Tambah sejajar', edit: 'Ubah teks', del: 'Hapus', up: 'Naikkan', down: 'Turunkan', fold: 'Lipat atau buka', moveMode: 'Pindahkan ke…', undo: 'Urungkan', redo: 'Ulangi', zoomIn: 'Perbesar', zoomOut: 'Perkecil', fit: 'Tampilkan semua', expand: 'Layar penuh', exit: 'Keluar layar penuh',
    map: 'Mind map', text: 'Teks cabang', pick: 'Pilih cabang tujuan untuk “{t}”. Tekan Esc untuk batal.', cancel: 'Batal', shape: 'Susunan', both: 'Dua sisi', right: 'Ke kanan',
    png: 'PNG', svg: 'SVG', json: 'Simpan peta', outline: 'Kerangka (.md)', open: 'Buka peta atau kerangka', bad: 'Berkas ini tidak berisi mind map atau kerangka.', newMap: 'Peta baru', confirm: 'Mulai peta baru? Peta yang sekarang akan dikosongkan.', count: 'Kotak: {n}', full: 'Satu peta paling banyak berisi {n} kotak.', failed: 'Gambar tidak dapat dibuat. Coba SVG.',
    help: 'Pintasan keyboard', keys: [['Panah', 'pindah ke kotak lain'], ['Tab', 'tambah cabang'], ['Enter', 'tambah kotak sejajar'], ['F2 atau langsung ketik', 'ubah teks'], ['Shift+Enter', 'baris baru di dalam teks'], ['Delete', 'hapus cabang'], ['Ctrl+↑ / Ctrl+↓', 'ubah urutan'], ['M', 'pindahkan ke cabang lain'], ['Spasi', 'lipat atau buka'], ['Ctrl+Z / Ctrl+Y', 'urungkan atau ulangi'], ['+ / − / 0', 'zoom, tampilkan semua']],
    touch: 'Seret latar untuk menggeser peta, cubit untuk zoom, ketuk dua kali kotak untuk mengubah teksnya, dan seret kotak ke kotak lain untuk memindahkannya.', centre: 'Ide utama',
  },
};
const SAMPLE: Record<Lang, string> = {
  en: '# Study plan\n- Subjects\n  - Maths\n  - Biology\n- Time\n  - 45 minutes a day\n- Materials\n  - Notes\n  - Practice questions\n- Goal\n  - Exam in June',
  id: '# Rencana belajar\n- Mata pelajaran\n  - Matematika\n  - Biologi\n- Waktu\n  - 45 menit sehari\n- Bahan\n  - Catatan\n  - Latihan soal\n- Target\n  - Ujian bulan Juni',
};
/** The sample needs the same ids on the server and in the browser. */
function sample(lang: Lang): MapNode {
  let i = 0;
  const walk = (n: MapNode): MapNode => ({ ...n, id: `s${i++}`, children: n.children.map(walk) });
  return walk(fromOutline(SAMPLE[lang])!);
}
const STORE = 'gwt:mind-map:v1';
const guess: Measure = (s, size) => s.length * size * 0.55;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
interface View { x: number; y: number; k: number }

export default function MindMap({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const [root, setRoot] = useState<MapNode>(() => sample(lang));
  const [past, setPast] = useState<MapNode[]>([]);
  const [future, setFuture] = useState<MapNode[]>([]);
  const [sel, setSel] = useState('s0');
  const [editing, setEditing] = useState<{ id: string; value: string; from: string | null; all: boolean } | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [direction, setDirection] = useState<Direction>('both');
  const [view, setView] = useState<View>({ x: 300, y: 220, k: 1 });
  const [measure, setMeasure] = useState<{ f: Measure }>({ f: guess });
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; over: string | null } | null>(null);
  const { ref: stageRef, expanded, enter, exit } = useExpand<HTMLDivElement>();
  const boardRef = useRef<HTMLDivElement>(null), editRef = useRef<HTMLTextAreaElement>(null);

  const l = useMemo(() => layout(root, measure.f, direction), [root, measure, direction]);
  const box = l.boxes.find(b => b.id === sel) ?? l.boxes[0];

  // ---- view
  const fit = useCallback((to: { x: number; y: number; w: number; h: number }) => {
    const el = boardRef.current;
    if (!el) return;
    const W = el.clientWidth, H = el.clientHeight, k = clamp(Math.min((W - 24) / to.w, (H - 24) / to.h), 0.15, 1.25);
    setView({ k, x: W / 2 - (to.x + to.w / 2) * k, y: H / 2 - (to.y + to.h / 2) * k });
  }, []);
  const [refit, setRefit] = useState(0);
  const latest = useRef(l);
  latest.current = l;
  useLayoutEffect(() => { if (loaded) fit(latest.current); }, [refit, loaded, direction, expanded, fit]);
  const zoom = useCallback((f: number, cx?: number, cy?: number) => setView(v => {
    const el = boardRef.current, k = clamp(v.k * f, 0.15, 3), x = cx ?? (el?.clientWidth ?? 0) / 2, y = cy ?? (el?.clientHeight ?? 0) / 2;
    return { k, x: x - ((x - v.x) / v.k) * k, y: y - ((y - v.y) / v.k) * k };
  }), []);

  useEffect(() => {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) setMeasure({ f: (s, size, bold) => { ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; return ctx.measureText(s).width; } });
    const d = loadJson<{ root?: unknown; direction?: string }>(STORE), saved = cleanMap(d?.root);
    if (saved) { setRoot(saved); setSel(saved.id); }
    // A narrow screen has room for one side only.
    if (d ? d.direction === 'right' : (boardRef.current?.clientWidth ?? 999) < 560) setDirection('right');
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => saveJson(STORE, { root, direction }), 300);
    return () => clearTimeout(id);
  }, [root, direction, loaded]);
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    // Ctrl + wheel (also a trackpad pinch) zooms; a plain wheel still scrolls the page.
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoom(Math.exp(-e.deltaY * 0.004), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom]);
  // Keep the chosen box in sight.
  const { x: bx, y: by, w: bw, h: bh } = box;
  useEffect(() => {
    const el = boardRef.current;
    if (!el || !loaded) return;
    setView(v => {
      const m = 12, x = v.x + bx * v.k, y = v.y + by * v.k;
      const dx = x < m ? m - x : Math.min(0, el.clientWidth - m - (x + bw * v.k)), dy = y < m ? m - y : Math.min(0, el.clientHeight - m - (y + bh * v.k));
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
  }, [sel, bx, by, bw, bh, loaded]);

  // ---- editing
  const apply = (next: MapNode, select?: string) => {
    if (next === root) return;
    setPast(p => [...p.slice(-99), root]); setFuture([]); setRoot(next); setError('');
    if (select) setSel(select);
  };
  const undo = () => { const p = past[past.length - 1]; if (!p) return; setPast(past.slice(0, -1)); setFuture([root, ...future]); setRoot(p); setEditing(null); if (!find(p, sel)) setSel(p.id); };
  const redo = () => { const n = future[0]; if (!n) return; setFuture(future.slice(1)); setPast([...past, root]); setRoot(n); if (!find(n, sel)) setSel(n.id); };
  const startEdit = (id: string, value?: string) => { setSel(id); setEditing({ id, value: value ?? find(root, id)?.text ?? '', from: null, all: value === undefined }); };
  const add = (kind: 'child' | 'sibling', base = root, at = sel) => {
    if (countNodes(base) >= MAX_NODES) { setError(fmt(t.full, { n: MAX_NODES })); return; }
    const n = node('');
    const next = kind === 'child' || at === base.id ? addChild(base, at, n) : addSibling(base, at, n);
    setPast(p => [...p.slice(-99), root]); setFuture([]); setRoot(next); setSel(n.id); setMoving(null);
    setEditing({ id: n.id, value: '', from: at, all: false });
  };
  /** Finish typing. A new box left empty goes away again. */
  const commit = (save = true): MapNode => {
    if (!editing) return root;
    const { id, value, from } = editing, text = value.trim();
    setEditing(null);
    boardRef.current?.focus({ preventScroll: true });
    if (from !== null && (!save || !text)) { const next = remove(root, id); setRoot(next); setPast(x => x.slice(0, -1)); setSel(from); return next; }
    if (!save || !text) return root;
    const next = setText(root, id, text);
    if (from !== null) setRoot(next); else apply(next);
    return next;
  };
  const del = () => {
    if (sel === root.id) return;
    const p = parentOf(root, sel)!, i = p.children.findIndex(c => c.id === sel), near = p.children[i + 1] ?? p.children[i - 1] ?? p;
    apply(remove(root, sel), near.id);
  };
  const dropOn = (id: string, target: string) => { apply(moveTo(root, id, target), id); setMoving(null); };
  const choose = (id: string) => { if (moving) dropOn(moving, id); else setSel(id); };
  const fold = () => apply(setFolded(root, sel, !find(root, sel)?.folded));
  useEffect(() => { if (editing) { const el = editRef.current; el?.focus({ preventScroll: true }); if (editing.all) el?.select(); else el?.setSelectionRange(editing.value.length, editing.value.length); } }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: React.KeyboardEvent) => {
    if (editing) return;
    const cmd = e.ctrlKey || e.metaKey, k = e.key;
    const arrow = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[k as 'ArrowUp'];
    const run = (f: () => void) => { e.preventDefault(); f(); };
    if (cmd && k.toLowerCase() === 'z') return run(e.shiftKey ? redo : undo);
    if (cmd && k.toLowerCase() === 'y') return run(redo);
    if (cmd && (k === 'ArrowUp' || k === 'ArrowDown')) return run(() => apply(shift(root, sel, k === 'ArrowUp' ? -1 : 1)));
    if (cmd || e.altKey) return;
    if (arrow) return run(() => { const n = neighbour(l, sel, arrow); if (n) setSel(n); });
    if (k === 'Escape') { if (moving) { e.stopPropagation(); setMoving(null); } return; }
    if (moving) { if (k === 'Enter' || k === ' ') run(() => { const id = moving; if (sel !== id) dropOn(id, sel); }); return; }
    // Shift+Tab leaves the map, so the keyboard is never trapped in it.
    if (k === 'Tab' && !e.shiftKey) return run(() => add('child'));
    if (k === 'Enter') return run(() => add('sibling'));
    if (k === 'F2') return run(() => startEdit(sel));
    if (k === 'Delete' || k === 'Backspace') return run(del);
    if (k === ' ') return run(fold);
    if (k === '+' || k === '=') return run(() => zoom(1.25));
    if (k === '-') return run(() => zoom(0.8));
    if (k === '0') return run(() => fit(l));
    if (k === 'm' || k === 'M') { if (sel !== root.id) run(() => setMoving(sel)); return; }
    if (k.length === 1) run(() => startEdit(sel, k));
  };

  // ---- mouse and touch
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ id: string | null; x: number; y: number; moved: boolean; view: View } | null>(null);
  const tap = useRef({ id: '', at: 0 });
  const local = (e: React.PointerEvent) => { const r = boardRef.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const hit = (p: { x: number; y: number }): Box | undefined => { const x = (p.x - view.x) / view.k, y = (p.y - view.y) / view.k; return l.boxes.find(b => x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3); };
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as Element).closest('textarea')) return;
    e.preventDefault();
    if (editing) commit(); else boardRef.current?.focus({ preventScroll: true });
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    boardRef.current!.setPointerCapture(e.pointerId);
    press.current = pointers.current.size === 1 ? { id: hit(p)?.id ?? null, ...p, moved: false, view } : null;
    if (pointers.current.size > 1) setDrag(null);
  };
  const onMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const p = local(e);
    if (pointers.current.size === 2) {
      const other = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)![1], dist = (a: typeof p) => Math.hypot(a.x - other.x, a.y - other.y) || 1;
      const f = dist(p) / dist(before), from = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 }, to = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 };
      setView(v => { const k = clamp(v.k * f, 0.15, 3); return { k, x: to.x - ((from.x - v.x) / v.k) * k, y: to.y - ((from.y - v.y) / v.k) * k }; });
    } else if (press.current) {
      const q = press.current;
      if (Math.hypot(p.x - q.x, p.y - q.y) > 6) q.moved = true;
      if (q.moved && q.id && q.id !== root.id) { const over = hit(p)?.id ?? null; setDrag({ id: q.id, ...p, over: over && !isInside(root, q.id, over) ? over : null }); }
      else if (q.moved) setView({ ...q.view, x: q.view.x + p.x - q.x, y: q.view.y + p.y - q.y });
    }
    pointers.current.set(e.pointerId, p);
  };
  const onUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const q = press.current;
    press.current = null;
    if (drag) { if (drag.over && e.type === 'pointerup') dropOn(drag.id, drag.over); setDrag(null); return; }
    if (!q || q.moved || e.type !== 'pointerup' || !q.id) return;
    const now = Date.now();
    if (tap.current.id === q.id && now - tap.current.at < 400 && !moving) { startEdit(q.id); tap.current.id = ''; return; }
    tap.current = { id: q.id, at: now };
    choose(q.id);
  };

  // ---- files
  const fileName = (root.text.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'mind-map').slice(0, 60);
  const save = (data: Blob | string, ext: string, type: string) => void downloadService.download(typeof data === 'string' ? new Blob([data], { type }) : data, `${fileName}.${ext}`);
  const png = async () => {
    const W = l.w + 64, H = l.h + 64, scale = Math.min(2, 8000 / Math.max(W, H), Math.sqrt(16_000_000 / (W * H)));
    try { save(await svgToPng(mapSvg(l, { background: '#ffffff' }), H / W, Math.max(1, Math.round(W * scale))), 'png', 'image/png'); } catch { setError(t.failed); }
  };
  const openFile = (text: string, name: string) => {
    const got = fileExt(name) === 'json' ? fromJson(text) : fromOutline(text);
    if (!got) { setError(t.bad); return; }
    apply(balanceIfNeeded(got), got.id); setRefit(n => n + 1);
  };

  const target = drag?.over ?? null, isRoot = sel === root.id, selected = find(root, sel) ?? root;
  const btn = `${iconButton} h-10 w-10`;
  const tools: [string, typeof Plus, () => void, boolean?][] = [
    [t.child, CornerDownRight, () => add('child')], [t.sibling, Plus, () => add('sibling'), isRoot], [t.edit, Pencil, () => startEdit(sel)], [t.del, Trash2, del, isRoot],
    [t.up, ArrowUp, () => apply(shift(root, sel, -1)), isRoot], [t.down, ArrowDown, () => apply(shift(root, sel, 1)), isRoot], [t.moveMode, Move, () => { setMoving(sel); boardRef.current?.focus({ preventScroll: true }); }, isRoot], [t.fold, FoldVertical, fold, isRoot || !selected.children.length],
    [t.undo, Undo2, undo, !past.length], [t.redo, Redo2, redo, !future.length], [t.zoomOut, ZoomOut, () => zoom(0.8)], [t.zoomIn, ZoomIn, () => zoom(1.25)], [t.fit, Scan, () => fit(l)], expanded ? [t.exit, Minimize2, exit] : [t.expand, Maximize2, enter],
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t.intro}</p>
      <div ref={stageRef} className={expanded ? 'fixed inset-0 z-50 flex flex-col gap-2 bg-background p-2' : 'space-y-2'}>
        <div role="toolbar" aria-label={t.map} className="flex flex-wrap gap-1.5">
          {tools.map(([label, Icon, run, off]) => <button key={label} type="button" className={btn} aria-label={label} title={label} disabled={off} onClick={run}><Icon className="h-4 w-4" /></button>)}
        </div>
        {moving && <div className="flex flex-wrap items-center gap-3 border-2 border-border bg-accent px-3 py-2 text-sm text-accent-foreground" role="status"><span className="min-w-0 flex-1 break-words">{fmt(t.pick, { t: find(root, moving)?.text ?? '' })}</span><button type="button" className="border-2 border-current px-2 py-1 font-bold" onClick={() => setMoving(null)}>{t.cancel}</button></div>}
        <div ref={boardRef} tabIndex={0} role="tree" aria-label={t.map} aria-activedescendant={`mm-${sel}`} onKeyDown={onKey} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-testid="board"
          className={`relative touch-none select-none overflow-hidden border-2 border-border bg-white outline-none focus-visible:ring-4 focus-visible:ring-accent ${expanded ? 'min-h-0 flex-1' : 'h-[60vh] min-h-[340px]'} ${drag ? 'cursor-grabbing' : 'cursor-grab'}`}>
          <svg width="100%" height="100%" className="absolute inset-0" fontFamily={FONT}>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {l.edges.map(e => <path key={e.id} d={e.d} fill="none" stroke={e.color} strokeWidth={e.width} strokeLinecap="round" opacity={drag?.id === e.id ? 0.25 : 1} />)}
              {l.boxes.map(b => {
                const on = b.id === sel, n = b.lines.join(' ');
                return (
                  <g key={b.id} id={`mm-${b.id}`} role="treeitem" aria-label={n} aria-selected={on} aria-level={b.depth + 1} aria-expanded={b.hidden ? false : undefined} className="cursor-pointer" opacity={drag?.id === b.id || moving === b.id ? 0.4 : 1}>
                    {on && <rect x={b.x - 5} y={b.y - 5} width={b.w + 10} height={b.h + 10} rx={9} fill="none" stroke="#111111" strokeWidth={2.5} strokeDasharray="6 4" />}
                    <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={6} fill={target === b.id ? '#fde047' : b.depth === 0 ? '#111111' : b.depth === 1 ? b.color : '#ffffff'} stroke={b.color} strokeWidth={2} />
                    {b.lines.map((s, i) => <text key={i} x={b.x + b.w / 2} y={textY(b, i)} textAnchor="middle" fontSize={b.size} fontWeight={b.bold ? 'bold' : undefined} fill={b.depth < 2 && target !== b.id ? '#ffffff' : '#111111'}>{s}</text>)}
                    {b.hidden > 0 && <g><circle cx={b.left ? b.x - 14 : b.x + b.w + 14} cy={b.y + b.h / 2} r={11} fill="#ffffff" stroke={b.color} strokeWidth={2} /><text x={b.left ? b.x - 14 : b.x + b.w + 14} y={b.y + b.h / 2 + 4} textAnchor="middle" fontSize={11} fill="#111111">{b.hidden}</text></g>}
                  </g>
                );
              })}
            </g>
          </svg>
          {drag && <div className="pointer-events-none absolute max-w-[12rem] truncate border-2 border-black bg-yellow-300 px-2 py-1 text-xs font-bold text-black" style={{ left: drag.x + 12, top: drag.y + 12 }}>{find(root, drag.id)?.text}</div>}
          {editing && box.id === editing.id && (
            <textarea ref={editRef} value={editing.value} aria-label={t.text} rows={Math.max(1, editing.value.split('\n').length)} maxLength={2000}
              onChange={e => setEditing({ ...editing, value: e.target.value })} onBlur={() => commit()}
              onKeyDown={e => {
                e.stopPropagation();
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); commit(); }
                else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
                else if (e.key === 'Tab') { e.preventDefault(); if (editing.value.trim()) { const base = commit(); add('child', base, editing.id); } }
              }}
              className="absolute z-10 resize-none select-text border-2 border-black bg-yellow-100 p-2 text-base text-black outline-none"
              style={{ width: 240, maxWidth: 'calc(100% - 16px)', left: clamp(view.x + (box.x + box.w / 2) * view.k - 120, 8, Math.max(8, (boardRef.current?.clientWidth ?? 300) - 248)), top: clamp(view.y + (box.y + box.h / 2) * view.k - 22, 4, Math.max(4, (boardRef.current?.clientHeight ?? 300) - 60)) }} />
          )}
        </div>
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <Choice label={t.shape} value={direction} onChange={setDirection} options={[['both', t.both], ['right', t.right]]} />
        <span className="text-sm text-muted-foreground" data-testid="count">{fmt(t.count, { n: countNodes(root) })}</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void png()}><ImageIcon className="h-4 w-4" />{t.png}</Button>
        <Button variant="secondary" onClick={() => save(mapSvg(l, { background: '#ffffff' }).replace(' width="100%">', ` width="${Math.round(l.w + 64)}" height="${Math.round(l.h + 64)}">`), 'svg', 'image/svg+xml')}><FileDown className="h-4 w-4" />{t.svg}</Button>
        <Button variant="secondary" onClick={() => save(toOutline(root), 'md', 'text/markdown')}><FileText className="h-4 w-4" />{t.outline}</Button>
        <Button variant="secondary" onClick={() => save(toJson(root), 'json', 'application/json')}><FileJson className="h-4 w-4" />{t.json}</Button>
        <LoadFileButton label={t.open} accept=".json,.md,.txt,.markdown" onLoad={openFile} />
        <Button variant="ghost" onClick={() => { if (window.confirm(t.confirm)) { const n = node(t.centre); apply(n, n.id); setRefit(x => x + 1); } }}>{t.newMap}</Button>
      </div>
      <details className="border-2 border-border p-3 text-sm">
        <summary className="cursor-pointer font-bold">{t.help}</summary>
        <dl className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
          {t.keys.map(([k, v]) => <div key={k} className="flex flex-wrap gap-2"><dt><kbd className="border-2 border-border bg-muted px-1.5 font-mono text-xs">{k}</kbd></dt><dd>{v}</dd></div>)}
        </dl>
      </details>
      <p className="text-xs text-muted-foreground">{t.touch}</p>
    </div>
  );
}

/** A file from elsewhere may have every branch on one side; ours keep their own. */
function balanceIfNeeded(m: MapNode): MapNode {
  return m.children.length > 1 && m.children.every(c => c.side === m.children[0].side) ? balance(m) : m;
}
