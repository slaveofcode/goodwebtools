import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { Download, Eye, EyeOff, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { downloadService } from '@/services/download';
import { compileGraph, csvTable, findExtrema, findRoots, intersections, niceStep, samplePaths, ticks, zoomView, type Compiled, type Fn, type View } from '@/tools/calculators/graph.lib';
import type { AngleMode } from '@/tools/calculators/scientific.lib';
import { formatMath } from '@/tools/calculators/mathnum.lib';
import { parseRat, toNumber } from '@/tools/calculators/rational.lib';
import { localizePath, type Lang } from '@/i18n/config';
import { fieldCls } from './MathParts';

const TR = {
  en: {
    intro: 'Type one or more functions of x. Drag to move, scroll or pinch to zoom, and tap the graph to read values. Roots, turning points and crossings in view are listed below it.',
    fn: (n: number) => `Function ${n}`, add: 'Add a function', remove: (n: number) => `Remove function ${n}`, hide: (n: number) => `Hide function ${n}`, show: (n: number) => `Show function ${n}`,
    bad: 'This cannot be read. Write it like x^2 - 3x + 1, sin(x) or 1/(x+2), with x as the only letter.', insert: (k: string) => `Insert ${k}`, angle: 'Angles in', rad: 'Radians', deg: 'Degrees',
    graph: 'Graph', zoomIn: 'Zoom in', zoomOut: 'Zoom out', reset: 'Reset view', x: 'Value at x =', undef: 'no value', points: 'Points in view', none: 'No roots, turning points or crossings in this view.',
    root: 'Root', max: 'Maximum', min: 'Minimum', cross: 'Crossing', y0: 'Crosses the y-axis', numeric: 'Found numerically in the part you see, so values are rounded. Zoom in to check points that lie close together.', more: (n: number) => `The first ${n} are shown. Zoom in to see the others.`,
    range: 'Set the range', bounds: { x0: 'x from', x1: 'x to', y0: 'y from', y1: 'y to' }, badRange: 'Each “from” must be smaller than its “to”.', apply: 'Apply', csv: 'Table (CSV)', examples: 'Examples:', solve: 'Need exact solutions with steps?', solveLink: 'Open the Equation Solver', kind: 'Kind', where: 'Function', fail: 'The image could not be made in this browser. Try SVG instead.',
  },
  id: {
    intro: 'Ketik satu fungsi x atau lebih. Geser untuk berpindah, gulir atau cubit untuk memperbesar, dan ketuk grafik untuk membaca nilainya. Akar, titik puncak, dan titik potong yang terlihat ditulis di bawahnya.',
    fn: (n: number) => `Fungsi ${n}`, add: 'Tambah fungsi', remove: (n: number) => `Hapus fungsi ${n}`, hide: (n: number) => `Sembunyikan fungsi ${n}`, show: (n: number) => `Tampilkan fungsi ${n}`,
    bad: 'Fungsi ini tidak terbaca. Tulis seperti x^2 - 3x + 1, sin(x), atau 1/(x+2), dengan x sebagai satu-satunya huruf.', insert: (k: string) => `Sisipkan ${k}`, angle: 'Sudut dalam', rad: 'Radian', deg: 'Derajat',
    graph: 'Grafik', zoomIn: 'Perbesar', zoomOut: 'Perkecil', reset: 'Kembali ke awal', x: 'Nilai di x =', undef: 'tidak ada nilai', points: 'Titik yang terlihat', none: 'Tidak ada akar, titik puncak, atau titik potong di tampilan ini.',
    root: 'Akar', max: 'Maksimum', min: 'Minimum', cross: 'Titik potong', y0: 'Memotong sumbu y', numeric: 'Dicari secara numerik di bagian yang terlihat, jadi nilainya dibulatkan. Perbesar untuk memeriksa titik yang berdekatan.', more: (n: number) => `Ditampilkan ${n} titik pertama. Perbesar untuk melihat yang lain.`,
    range: 'Atur rentang', bounds: { x0: 'x dari', x1: 'x sampai', y0: 'y dari', y1: 'y sampai' }, badRange: 'Setiap nilai “dari” harus lebih kecil daripada “sampai”.', apply: 'Terapkan', csv: 'Tabel (CSV)', examples: 'Contoh:', solve: 'Perlu penyelesaian tepat dengan langkahnya?', solveLink: 'Buka Kalkulator Persamaan', kind: 'Jenis', where: 'Fungsi', fail: 'Gambar tidak bisa dibuat di browser ini. Coba SVG.',
  },
};

/** Line colours in a colour-blind-safe order, for the light and the dark plot. */
const COLORS = { light: ['#257de0', '#f47230', '#00b894', '#ee7fac', '#6a4ce2', '#008a17'], dark: ['#338ced', '#e76624', '#00a888', '#e24d8b', '#9887ef', '#0aac23'] };
const INK = { light: { bg: '#ffffff', text: '#191919', soft: '#666666', grid: '#e4e4e4', axis: '#666666' }, dark: { bg: '#1a1a1a', text: '#efefef', soft: '#b0b0b0', grid: '#333333', axis: '#a0a0a0' } };
const EXAMPLES = [['x^2 - 4', 'x + 2'], ['sin(x)', 'cos(x)'], ['1/(x-1)'], ['x^3 - 3x'], ['|x - 2|', '3'], ['e^x', 'ln(x)']];
const KEYS = ['x', '^', '√(', '(', ')', '|', 'π', 'sin(', 'cos(', 'tan(', 'ln(', '/'];
const STORE = 'gwt:graphing-calculator', MAX_FNS = 6, MAX_ROWS = 40;
interface Row { text: string; on: boolean }
interface Point { kind: 'root' | 'max' | 'min' | 'cross' | 'y0'; x: number; y: number; who: number[] }

export default function GraphingCalculator({ lang = 'en' }: { lang?: Lang }) {
  const L = lang === 'id' ? 'id' : 'en', t = TR[L];
  const [rows, setRows] = useState<Row[]>([{ text: 'x^2 - 4', on: true }, { text: 'x + 2', on: true }]);
  const [angle, setAngle] = useState<AngleMode>('rad');
  const [size, setSize] = useState({ w: 640, h: 400 });
  const [view, setView] = useState<View>({ x0: -10, x1: 10, y0: -6.25, y1: 6.25 });
  const [traceX, setTraceX] = useState<number | null>(null);
  const [traceText, setTraceText] = useState('');
  const [dark, setDark] = useState(false);
  const [error, setError] = useState('');
  const [bounds, setBounds] = useState<Record<keyof View, string> | null>(null);
  const wrap = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), focus = useRef<{ el: HTMLInputElement; i: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>()), moved = useRef(0), loaded = useRef(false);

  const home = (w: number, h: number): View => ({ x0: -10, x1: 10, y0: (-10 * h) / w, y1: (10 * h) / w });
  useEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => {
      const w = Math.max(200, Math.round(el.clientWidth)), h = Math.round(w < 600 ? w * 0.95 : Math.min(620, w * 0.62));
      // Keep the proportions, so slopes look the same after a resize.
      setSize(s => { if (s.w === w && s.h === h) return s; setView(v => { const c = (v.y0 + v.y1) / 2, k = (h / w) / (s.h / s.w), half = ((v.y1 - v.y0) / 2) * k; return { ...v, y0: c - half, y1: c + half }; }); return { w, h }; });
    });
    ro.observe(el);
    const root = document.documentElement, theme = () => setDark(root.classList.contains('dark'));
    theme();
    const mo = new MutationObserver(theme);
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as { rows: Row[]; angle: AngleMode } | null;
      if (s && Array.isArray(s.rows) && s.rows.length) { setRows(s.rows.slice(0, MAX_FNS).map(r => ({ text: String(r.text), on: r.on !== false }))); setAngle(s.angle === 'deg' ? 'deg' : 'rad'); }
    } catch { /* private mode or an old draft */ }
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  useEffect(() => {
    if (!loaded.current) { loaded.current = true; return; }
    try { localStorage.setItem(STORE, JSON.stringify({ rows, angle })); } catch { /* private mode */ }
  }, [rows, angle]);

  const fns = useMemo(() => rows.map((r): Compiled | null => { try { return compileGraph(r.text, angle); } catch { return null; } }), [rows, angle]);
  const curves = useMemo(() => fns.flatMap((f, i) => (f?.kind === 'y' && rows[i].on ? [{ i, f: f.f }] : [])), [fns, rows]);
  const paths = useMemo(() => curves.map(c => ({ i: c.i, d: samplePaths(c.f, view, size.w, size.h).map(p => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`).join('') })), [curves, view, size]);

  const calm = useDeferredValue(view);
  const points = useMemo(() => {
    const out: Point[] = [], inside = (y: number) => y >= calm.y0 && y <= calm.y1;
    curves.forEach((c, k) => {
      for (const x of findRoots(c.f, calm.x0, calm.x1)) out.push({ kind: 'root', x, y: 0, who: [c.i] });
      for (const e of findExtrema(c.f, calm.x0, calm.x1)) if (inside(e.y)) out.push({ kind: e.type, x: e.x, y: e.y, who: [c.i] });
      const y = c.f(0);
      if (calm.x0 <= 0 && calm.x1 >= 0 && Number.isFinite(y) && inside(y)) out.push({ kind: 'y0', x: 0, y, who: [c.i] });
      for (const d of curves.slice(k + 1)) for (const p of intersections(c.f, d.f, calm.x0, calm.x1)) if (inside(p.y)) out.push({ kind: 'cross', x: p.x, y: p.y, who: [c.i, d.i] });
    });
    return out.filter(p => p.kind !== 'root' || inside(0));
  }, [curves, calm]);

  const { w, h } = size, theme = dark ? 'dark' : 'light', ink = INK[theme], color = (i: number) => COLORS[theme][i % MAX_FNS];
  const px = (x: number) => ((x - view.x0) / (view.x1 - view.x0)) * w, py = (y: number) => ((view.y1 - y) / (view.y1 - view.y0)) * h;
  const f = (n: number) => formatMath(n, L, 7), axisText = (n: number) => formatMath(n, L, 6);
  const xStep = niceStep(view.x1 - view.x0, w / 60), yStep = niceStep(view.y1 - view.y0, h / 45);
  const axisX = Math.min(w - 4, Math.max(4, px(0))), axisY = Math.min(h - 16, Math.max(2, py(0)));

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => setView(v => {
    const p = at ?? { x: 0.5, y: 0.5 };
    return zoomView(v, factor, v.x0 + p.x * (v.x1 - v.x0), v.y1 - p.y * (v.y1 - v.y0));
  }), []);
  useEffect(() => {
    // React registers wheel listeners as passive, and then the page would scroll along with the zoom.
    const el = svg.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const b = el.getBoundingClientRect(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004), { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [zoom]);

  const setTrace = (x: number) => { const r = Number(x.toFixed(Math.max(0, 2 - Math.floor(Math.log10((view.x1 - view.x0) / 10))))); setTraceX(r); setTraceText(formatMath(r, L, 8).replace(L === 'id' ? /\./g : /,/g, '')); };
  const local = (e: RPointerEvent) => { const b = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - b.left) / b.width) * w, y: ((e.clientY - b.top) / b.height) * h }; };
  const down = (e: RPointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); pointers.current.set(e.pointerId, local(e)); if (pointers.current.size === 1) moved.current = 0; };
  const move = (e: RPointerEvent) => {
    const p = local(e), old = pointers.current.get(e.pointerId);
    if (!old) { if (e.pointerType === 'mouse') setTrace(view.x0 + (p.x / w) * (view.x1 - view.x0)); return; }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    moved.current += Math.hypot(p.x - old.x, p.y - old.y);
    pointers.current.set(e.pointerId, p);
    if (other) {
      const before = Math.hypot(old.x - other.x, old.y - other.y), after = Math.hypot(p.x - other.x, p.y - other.y);
      if (before > 5 && after > 5) zoom(before / after, { x: (p.x + other.x) / 2 / w, y: (p.y + other.y) / 2 / h });
    } else setView(v => { const dx = ((p.x - old.x) / w) * (v.x1 - v.x0), dy = ((p.y - old.y) / h) * (v.y1 - v.y0); return { x0: v.x0 - dx, x1: v.x1 - dx, y0: v.y0 + dy, y1: v.y1 + dy }; });
  };
  const up = (e: RPointerEvent) => { const p = local(e); if (pointers.current.delete(e.pointerId) && moved.current < 6 && e.type === 'pointerup' && !pointers.current.size) setTrace(view.x0 + (p.x / w) * (view.x1 - view.x0)); };

  const setText = (i: number, text: string) => setRows(r => r.map((x, j) => (j === i ? { ...x, text } : x)));
  const insert = (k: string) => {
    const at = focus.current ?? null, i = at && at.i < rows.length ? at.i : 0, el = at?.el, cur = rows[i].text, a = el?.selectionStart ?? cur.length, b = el?.selectionEnd ?? cur.length;
    setText(i, cur.slice(0, a) + k + cur.slice(b));
    if (el) requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + k.length, a + k.length); });
  };

  const svgBlob = () => new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(svg.current!)}`], { type: 'image/svg+xml' });
  const png = async () => {
    setError('');
    const url = URL.createObjectURL(svgBlob());
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w * 2; c.height = h * 2;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no blob');
      await downloadService.download(blob, 'graph.png');
    } catch { setError(t.fail); } finally { URL.revokeObjectURL(url); }
  };
  const csv = () => {
    const step = niceStep(view.x1 - view.x0, 100), from = Math.ceil(view.x0 / step) * step;
    void downloadService.download(new Blob(['\ufeff', csvTable(curves.map(c => ({ label: rows[c.i].text, f: c.f as Fn })), from, view.x1, step, L)], { type: 'text/csv;charset=utf-8' }), 'graph.csv');
  };
  const applyBounds = () => {
    if (!bounds) return;
    const n = Object.fromEntries(Object.entries(bounds).map(([k, s]) => { const r = parseRat(s, L); return [k, r ? toNumber(r) : NaN]; })) as unknown as View;
    if (n.x1 - n.x0 > 1e-7 && n.y1 - n.y0 > 1e-7 && Math.max(...Object.values(n).map(Math.abs)) < 1e12) { setView(n); setError(''); } else setError(t.badRange);
  };

  const small = 'border-2 border-border bg-muted p-2 hover:shadow-brutal-sm';
  const list = points.slice(0, MAX_ROWS);

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">{t.intro}</p>

      <div data-testid="functions" className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="space-y-1">
            <div className="flex items-center gap-2">
              <button aria-label={r.on ? t.hide(i + 1) : t.show(i + 1)} aria-pressed={r.on} onClick={() => setRows(rs => rs.map((x, j) => (j === i ? { ...x, on: !x.on } : x)))} className="flex shrink-0 items-center gap-1 p-1"><span className="h-4 w-4 border-2 border-border" style={{ background: r.on ? color(i) : 'transparent' }} />{r.on ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</button>
              {!r.text.includes('=') && <span aria-hidden="true" className="whitespace-nowrap font-mono text-sm">y =</span>}
              <input aria-label={t.fn(i + 1)} aria-invalid={Boolean(r.text.trim()) && !fns[i]} value={r.text} onChange={e => setText(i, e.target.value)} onFocus={e => { focus.current = { el: e.currentTarget, i }; }} spellCheck={false} autoCapitalize="off" autoComplete="off" className={`${fieldCls} font-mono !text-base`} />
              {rows.length > 1 && <button aria-label={t.remove(i + 1)} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="shrink-0 p-1 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>}
            </div>
            {r.text.trim() && !fns[i] && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-400">{t.bad}</p>}
          </div>
        ))}
        <div className="flex flex-wrap gap-1">{KEYS.map(k => <button key={k} aria-label={t.insert(k)} onMouseDown={e => e.preventDefault()} onClick={() => insert(k)} className="min-w-9 border-2 border-border bg-muted px-2 py-1 font-mono text-sm font-bold hover:shadow-brutal-sm">{k}</button>)}</div>
        <div className="flex flex-wrap items-center gap-3">
          {rows.length < MAX_FNS && <Button variant="secondary" onClick={() => setRows(r => [...r, { text: '', on: true }])}><Plus className="h-4 w-4" />{t.add}</Button>}
          <label className="flex items-center gap-2 text-sm">{t.angle}<select value={angle} onChange={e => setAngle(e.target.value as AngleMode)} className="border-2 border-border bg-background px-2 py-1"><option value="rad">{t.rad}</option><option value="deg">{t.deg}</option></select></label>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs"><span className="font-semibold">{t.examples}</span>{EXAMPLES.map(x => <button key={x[0]} onClick={() => { setRows(x.map(text => ({ text, on: true }))); setView(home(w, h)); }} className="border border-border px-1.5 py-0.5 font-mono hover:bg-muted">{x.join(' ; ')}</button>)}</div>
      </div>

      <div className="space-y-2">
        <div ref={wrap} className="min-w-0">
          <svg ref={svg} xmlns="http://www.w3.org/2000/svg" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" data-testid="graph" aria-label={`${t.graph}: ${curves.map(c => `y = ${rows[c.i].text}`).join('; ')}`}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none', cursor: 'crosshair', display: 'block', maxWidth: '100%' }} fontFamily="ui-sans-serif, system-ui, Arial, sans-serif" fontSize="11">
            <rect width={w} height={h} fill={ink.bg} />
            <g stroke={ink.grid} strokeWidth="1">
              {ticks(view.x0, view.x1, xStep).map(x => <line key={x} x1={px(x)} x2={px(x)} y1={0} y2={h} />)}
              {ticks(view.y0, view.y1, yStep).map(y => <line key={y} x1={0} x2={w} y1={py(y)} y2={py(y)} />)}
            </g>
            <g stroke={ink.axis} strokeWidth="1.5">
              {view.x0 <= 0 && view.x1 >= 0 && <line x1={px(0)} x2={px(0)} y1={0} y2={h} />}
              {view.y0 <= 0 && view.y1 >= 0 && <line x1={0} x2={w} y1={py(0)} y2={py(0)} />}
            </g>
            <g fill={ink.soft} stroke={ink.bg} strokeWidth="3" paintOrder="stroke">
              {ticks(view.x0, view.x1, xStep).filter(x => x !== 0 && px(x) > 14 && px(x) < w - 14).map(x => <text key={x} x={px(x)} y={axisY + 13} textAnchor="middle">{axisText(x)}</text>)}
              {ticks(view.y0, view.y1, yStep).filter(y => y !== 0 && py(y) > 8 && py(y) < h - 8).map(y => <text key={y} x={axisX < w - 60 ? axisX + 5 : axisX - 5} y={py(y) + 4} textAnchor={axisX < w - 60 ? 'start' : 'end'}>{axisText(y)}</text>)}
            </g>
            {fns.map((g, i) => (g?.kind === 'x' && rows[i].on ? <line key={i} x1={px(g.at)} x2={px(g.at)} y1={0} y2={h} stroke={color(i)} strokeWidth="2.5" /> : null))}
            {paths.map(p => <path key={p.i} data-curve={p.i} d={p.d} fill="none" stroke={color(p.i)} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />)}
            {view === calm && list.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r="4.5" fill={ink.text} stroke={ink.bg} strokeWidth="2"><title>{`${t[p.kind]} (${f(p.x)} ; ${f(p.y)})`}</title></circle>)}
            {traceX !== null && traceX >= view.x0 && traceX <= view.x1 && (
              <g><line x1={px(traceX)} x2={px(traceX)} y1={0} y2={h} stroke={ink.soft} strokeWidth="1" />{curves.map(c => { const y = c.f(traceX); return Number.isFinite(y) && y >= view.y0 && y <= view.y1 ? <circle key={c.i} cx={px(traceX)} cy={py(y)} r="5" fill={color(c.i)} stroke={ink.bg} strokeWidth="2" /> : null; })}</g>
            )}
            <g stroke={ink.bg} strokeWidth="3" paintOrder="stroke" fill={ink.text} fontSize="12">
              {rows.flatMap((r, i) => (r.on && fns[i] ? [i] : [])).map((i, k) => <g key={i}><rect x={8} y={9 + k * 17} width={14} height={4} fill={color(i)} strokeWidth="0" /><text x={27} y={15 + k * 17}>{(fns[i]!.kind === 'x' || /=/.test(rows[i].text) ? '' : 'y = ') + (rows[i].text.length > 34 ? `${rows[i].text.slice(0, 33)}…` : rows[i].text)}</text></g>)}
            </g>
          </svg>
        </div>
        <div className="flex flex-wrap gap-2">
          <button aria-label={t.zoomIn} title={t.zoomIn} onClick={() => zoom(0.6)} className={small}><Plus className="h-4 w-4" /></button>
          <button aria-label={t.zoomOut} title={t.zoomOut} onClick={() => zoom(1 / 0.6)} className={small}><Minus className="h-4 w-4" /></button>
          <button aria-label={t.reset} title={t.reset} onClick={() => setView(home(w, h))} className={small}><RotateCcw className="h-4 w-4" /></button>
          <Button variant="secondary" onClick={png}><Download className="h-4 w-4" />PNG</Button>
          <Button variant="secondary" onClick={() => void downloadService.download(svgBlob(), 'graph.svg')}><Download className="h-4 w-4" />SVG</Button>
          <Button variant="secondary" onClick={csv} disabled={!curves.length}><Download className="h-4 w-4" />{t.csv}</Button>
        </div>
      </div>

      <section className="space-y-2 border-2 border-border p-3">
        <label className="flex items-center gap-2 text-sm font-semibold"><span className="whitespace-nowrap">{t.x}</span><input data-testid="trace" value={traceText} placeholder="1" autoComplete="off" onChange={e => { setTraceText(e.target.value); const r = parseRat(e.target.value, L); setTraceX(r ? toNumber(r) : null); }} className={`${fieldCls} max-w-[10rem]`} /></label>
        {traceX !== null && <ul data-testid="values" className="space-y-1 text-sm">{curves.map(c => { const y = c.f(traceX); return <li key={c.i} className="flex items-center gap-2"><span className="h-3 w-3 shrink-0" style={{ background: color(c.i) }} /><span className="min-w-0 break-all font-mono">{rows[c.i].text}</span><span className="font-bold tabular-nums">= {Number.isFinite(y) ? f(y) : t.undef}</span></li>; })}</ul>}
      </section>

      <details className="border-2 border-border p-3 text-sm" onToggle={e => { if ((e.target as HTMLDetailsElement).open) setBounds(Object.fromEntries(Object.entries(view).map(([k, v]) => [k, formatMath(v, L, 6).replace(L === 'id' ? /\./g : /,/g, '')])) as Record<keyof View, string>); }}>
        <summary className="cursor-pointer font-semibold">{t.range}</summary>
        {bounds && (
          <div className="mt-2 space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(['x0', 'x1', 'y0', 'y1'] as const).map(k => <label key={k} className="space-y-1"><span className="block text-xs">{t.bounds[k]}</span><input value={bounds[k]} onChange={e => setBounds({ ...bounds, [k]: e.target.value })} className={fieldCls} /></label>)}</div>
            <Button variant="secondary" onClick={applyBounds}>{t.apply}</Button>
          </div>
        )}
      </details>
      {error && <Alert variant="error">{error}</Alert>}

      <section className="space-y-2">
        <h2 className="text-sm font-black uppercase tracking-wide">{t.points}</h2>
        {list.length ? (
          <div className="overflow-x-auto">
            <table data-testid="points" className="w-full text-left text-sm tabular-nums">
              <thead><tr className="border-b-2 border-border"><th className="p-1">{t.kind}</th><th className="p-1">{t.where}</th><th className="p-1">x</th><th className="p-1">y</th></tr></thead>
              <tbody>{list.map((p, i) => <tr key={i} className="border-b border-border"><td className="p-1">{t[p.kind]}</td><td className="p-1"><span className="inline-flex flex-wrap items-center gap-1 font-mono text-xs">{p.who.map(k => <span key={k} className="inline-flex items-center gap-1"><span className="h-3 w-3" style={{ background: color(k) }} />{rows[k]?.text}</span>)}</span></td><td className="p-1 font-bold">{f(p.x)}</td><td className="p-1 font-bold">{f(p.y)}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="text-sm">{t.none}</p>}
        {points.length > MAX_ROWS && <p className="text-xs">{t.more(MAX_ROWS)}</p>}
        <p className="text-xs text-muted-foreground">{t.numeric}</p>
      </section>
      <p className="text-sm">{t.solve} <a href={localizePath('/tools/equation-solver', lang)} className="font-bold underline">{t.solveLink}</a></p>
    </div>
  );
}
