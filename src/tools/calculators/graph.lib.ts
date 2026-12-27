/**
 * Everything behind the function grapher: a safe formula reader (built on the scientific
 * calculator's function table, never `eval`), curve sampling that respects gaps and jumps,
 * and a numeric search for roots, turning points and crossings. Pure.
 */
import type { Lang } from '@/i18n/config';
import { CONSTANTS, FUNCTIONS, INV_TRIG, TRIG, type AngleMode } from './scientific.lib';

export type Fn = (x: number) => number;
export interface View { x0: number; x1: number; y0: number; y1: number }
export type Compiled = { kind: 'y'; f: Fn } | { kind: 'x'; at: number };

const FN: Record<string, Fn> = {
  ...FUNCTIONS, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sec: x => 1 / Math.cos(x), csc: x => 1 / Math.sin(x), cot: x => 1 / Math.tan(x),
  cbrt: Math.cbrt, log2: Math.log2, floor: Math.floor, ceil: Math.ceil, sign: Math.sign,
};
const TURNS = new Set([...TRIG, 'sec', 'csc', 'cot']);
export const GRAPH_FUNCTIONS = Object.keys(FN);
const NAMES = [...Object.keys(FN).filter(n => n !== 'log2'), ...Object.keys(CONSTANTS), 'x'].sort((a, b) => b.length - a.length);

function tokens(text: string): string[] {
  const s = text.toLowerCase().replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/π/g, ' pi ').replace(/√/g, ' sqrt ').replace(/²/g, '^2').replace(/³/g, '^3').replace(/(\d),(?=\d)/g, '$1.');
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i), num = /^(?:\d+(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?/.exec(rest);
    if (/^\s/.test(rest)) { i++; continue; }
    if (num) { out.push(num[0]); i += num[0].length; continue; }
    const name = /^log2\s*\(/.test(rest) ? 'log2' : NAMES.find(n => rest.startsWith(n));
    if (name) { out.push(name); i += name.length; continue; }
    if (!'+-*/^()|'.includes(s[i])) throw new Error('unexpected');
    out.push(s[i++]);
  }
  return out;
}

function compileExpr(text: string, angle: AngleMode, allowX: boolean): Fn {
  if (text.length > 300) throw new Error('long');
  const tok = tokens(text);
  let i = 0, bar = false;
  const fail = (): never => { throw new Error('syntax'); };
  const sum = (): Fn => {
    let a = term();
    while (tok[i] === '+' || tok[i] === '-') { const minus = tok[i++] === '-', l = a, r = term(); a = minus ? x => l(x) - r(x) : x => l(x) + r(x); }
    return a;
  };
  const isStart = (t: string | undefined) => t !== undefined && (/^[\d.a-z(]/.test(t) || (t === '|' && !bar));
  const term = (): Fn => {
    let a = signed();
    for (;;) {
      const l = a;
      if (tok[i] === '*') { i++; const r = signed(); a = x => l(x) * r(x); }
      else if (tok[i] === '/') { i++; const r = signed(); a = x => l(x) / r(x); }
      else if (isStart(tok[i])) { const r = power(); a = x => l(x) * r(x); }
      else return a;
    }
  };
  // The minus sign binds weaker than a power, so −x² is −(x²).
  const signed = (): Fn => { if (tok[i] === '-') { i++; const a = signed(); return x => -a(x); } if (tok[i] === '+') { i++; return signed(); } return power(); };
  const power = (): Fn => {
    const a = atom();
    if (tok[i] !== '^') return a;
    i++;
    const b = tok[i] === '-' ? signed() : power();
    return x => Math.pow(a(x), b(x));
  };
  const group = (): Fn => { const keep = bar; bar = false; const a = sum(); if (tok[i++] !== ')') fail(); bar = keep; return a; };
  const atom = (): Fn => {
    const t = tok[i++];
    if (t === undefined) return fail();
    if (t === '(') return group();
    if (t === '|') { bar = true; const a = sum(); if (tok[i++] !== '|') fail(); bar = false; return x => Math.abs(a(x)); }
    if (t === 'x') return allowX ? x => x : fail();
    if (Object.hasOwn(CONSTANTS, t)) { const v = CONSTANTS[t]; return () => v; }
    if (/^[\d.]/.test(t)) { const v = Number(t); return () => v; }
    if (!Object.hasOwn(FN, t)) return fail();
    // sin^2(x) means (sin x)^2
    let exp: number | null = null;
    if (tok[i] === '^') { exp = /^\d+$/.test(tok[i + 1] ?? '') ? Number(tok[i + 1]) : fail(); i += 2; }
    let arg: Fn;
    if (tok[i] === '(') { i++; arg = group(); }
    else {
      // Without brackets the function takes what is multiplied on: sin 2x + 1 is sin(2x) + 1.
      if (!isStart(tok[i]) && tok[i] !== '-') return fail();
      arg = tok[i] === '-' ? signed() : power();
      while (isStart(tok[i]) && !Object.hasOwn(FN, tok[i])) { const l = arg, r = power(); arg = x => l(x) * r(x); }
    }
    const f = FN[t], deg = angle === 'deg';
    const g: Fn = deg && TURNS.has(t) ? x => f((arg(x) * Math.PI) / 180) : deg && INV_TRIG.has(t) ? x => (f(arg(x)) * 180) / Math.PI : x => f(arg(x));
    return exp === null ? g : x => Math.pow(g(x), exp!);
  };
  const a = sum();
  if (i < tok.length) fail();
  return a;
}

/** Read "2x+1", "y = sin(x)", "f(x) = |x|" or a vertical line "x = 3". Throws when it cannot be read. */
export function compileGraph(text: string, angle: AngleMode): Compiled {
  const s = text.trim(), vertical = /^x\s*=(.+)$/i.exec(s);
  if (vertical) {
    const at = compileExpr(vertical[1], angle, false)(0);
    if (!Number.isFinite(at)) throw new Error('value');
    return { kind: 'x', at };
  }
  return { kind: 'y', f: compileExpr(s.replace(/^(?:y|[a-z]\s*\(\s*x\s*\))\s*=/i, ''), angle, true) };
}

/** A round step so that about `target` steps fit in the range. */
export function niceStep(range: number, target: number): number {
  const raw = range / target, p = 10 ** Math.floor(Math.log10(raw) + 1e-9);
  return Number(([1, 2, 5, 10].find(m => m * p >= raw * (1 - 1e-9))! * p).toPrecision(3));
}
export function ticks(from: number, to: number, step: number): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + step * 1e-9 && out.length < 200; k++) out.push(Number((k * step).toPrecision(12)));
  return out;
}

export function zoomView(v: View, factor: number, cx: number, cy: number): View {
  const n = { x0: cx + (v.x0 - cx) * factor, x1: cx + (v.x1 - cx) * factor, y0: cy + (v.y0 - cy) * factor, y1: cy + (v.y1 - cy) * factor };
  const ok = (a: number, b: number) => b - a > 1e-8 * Math.max(1, Math.abs(a), Math.abs(b)) && b - a < 1e12 && Math.max(Math.abs(a), Math.abs(b)) < 1e13;
  return ok(n.x0, n.x1) && ok(n.y0, n.y1) ? n : v;
}

/** The last x with a value when walking from a good x to a bad one. */
function edge(f: Fn, good: number, bad: number): number {
  let a = good, b = bad;
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (Number.isFinite(f(m))) a = m; else b = m; }
  return a;
}
/** Does the gap between two samples stay open however closely we look? */
function jumps(f: Fn, a: number, b: number): boolean {
  let l = a, r = b, fl = f(a), fr = f(b);
  const first = Math.abs(fr - fl);
  for (let i = 0; i < 18; i++) {
    const m = (l + r) / 2, fm = f(m);
    if (!Number.isFinite(fm)) return true;
    if (Math.abs(fm - fl) > Math.abs(fr - fm)) { r = m; fr = fm; } else { l = m; fl = fm; }
  }
  return Math.abs(fr - fl) > first * 0.3;
}

/** Curve pieces in pixels, split where the function has no value, jumps, or runs off to infinity. */
export function samplePaths(f: Fn, v: View, w: number, h: number): [number, number][][] {
  const X = (px: number) => v.x0 + (px / w) * (v.x1 - v.x0), P = (x: number) => ((x - v.x0) / (v.x1 - v.x0)) * w;
  const Y = (y: number) => Math.min(6 * h, Math.max(-5 * h, ((v.y1 - y) / (v.y1 - v.y0)) * h));
  const out: [number, number][][] = [];
  let cur: [number, number][] = [], px = 0, py = NaN;
  const end = () => { if (cur.length > 1) out.push(cur); cur = []; };
  for (let i = 0; i <= w; i++) {
    const x = X(i), y = f(x), ok = Number.isFinite(y), was = Number.isFinite(py);
    if (i && ok !== was) {
      const e = ok ? edge(f, x, px) : edge(f, px, x), at: [number, number] = [P(e), Y(f(e))];
      if (ok) cur = [at]; else { cur.push(at); end(); }
    } else if (i && ok && Math.abs(Y(y) - Y(py)) > 2 && jumps(f, px, x)) end();
    if (ok) cur.push([i, Y(y)]);
    px = x; py = y;
  }
  end();
  return out;
}

const N = 2000, MAX_POINTS = 60;
function golden(g: Fn, a: number, b: number): number {
  const k = (Math.sqrt(5) - 1) / 2;
  let l = a, r = b, c = r - k * (r - l), d = l + k * (r - l), gc = g(c), gd = g(d);
  for (let i = 0; i < 90; i++) {
    if (gc < gd) { r = d; d = c; gd = gc; c = r - k * (r - l); gc = g(c); } else { l = c; c = d; gc = gd; d = l + k * (r - l); gd = g(d); }
  }
  return (l + r) / 2;
}
/** Prefer a short number when it is at least as good, so a root at 2 is not shown as 1.9999999998. */
function snap(x: number, span: number, good: (x: number) => boolean): number {
  if (Math.abs(x) < span * 1e-9 && good(0)) return 0;
  for (const d of [5, 8, 11]) { const r = Number(x.toPrecision(d)); if (Math.abs(r - x) < span * 1e-6 && good(r)) return r; }
  return x;
}

export function findRoots(f: Fn, a: number, b: number): number[] {
  const step = (b - a) / N, xs = Array.from({ length: N + 1 }, (_, i) => a + i * step), ys = xs.map(f), out: number[] = [];
  const put = (x: number) => { const tol = Math.abs(f(x)) + 1e-14, r = snap(x, b - a, q => Math.abs(f(q)) <= tol); if (!out.some(o => Math.abs(o - r) < step / 2)) out.push(r); };
  for (let i = 0; i <= N && out.length < MAX_POINTS; i++) {
    const y = ys[i], p = ys[i - 1], n = ys[i + 1];
    // A single zero is a root; a whole stretch of zeros is not a point.
    if (y === 0) { if (p !== 0 && n !== 0) put(xs[i]); continue; }
    if (i && Number.isFinite(y) !== Number.isFinite(p)) {
      const good = Number.isFinite(y) ? i : i - 1, e = edge(f, xs[good], xs[good === i ? i - 1 : i]);
      if (Math.abs(f(e)) < 1e-5 * Math.abs(ys[good])) put(e);
      continue;
    }
    if (!Number.isFinite(y)) continue;
    if (i && p !== 0 && y > 0 !== p > 0) {
      let l = xs[i - 1], r = xs[i];
      for (let k = 0; k < 80; k++) { const m = (l + r) / 2; if (f(m) > 0 === p > 0) l = m; else r = m; }
      const at = Math.abs(f(l)) < Math.abs(f(r)) ? l : r;
      if (Math.abs(f(at)) < 1e-6 * Math.max(Math.abs(y), Math.abs(p))) put(at);
    } else if (i && i < N && p > 0 === y > 0 && n > 0 === y > 0 && Math.abs(y) <= Math.abs(p) && Math.abs(y) <= Math.abs(n)) {
      const m = golden(x => Math.abs(f(x)), xs[i - 1], xs[i + 1]);
      if (Math.abs(f(m)) < 1e-9 * Math.max(Math.abs(p), Math.abs(n))) put(m);
    }
  }
  return out.sort((p, q) => p - q);
}

export interface Extremum { type: 'max' | 'min'; x: number; y: number }
export function findExtrema(f: Fn, a: number, b: number): Extremum[] {
  const step = (b - a) / N, xs = Array.from({ length: N + 1 }, (_, i) => a + i * step), ys = xs.map(f), out: Extremum[] = [];
  for (let i = 1; i < N && out.length < MAX_POINTS; i++) {
    const [p, y, n] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![p, y, n].every(Number.isFinite)) continue;
    const s = y > p && y >= n ? 1 : y < p && y <= n ? -1 : 0;
    if (!s) continue;
    const m = golden(x => -s * f(x), xs[i - 1], y === n && i + 2 <= N ? xs[i + 2] : xs[i + 1]), top = f(m), gap = Math.max(Math.abs(y - p), Math.abs(y - n)), h = step * 1e-4;
    // Skip flat stretches, poles and jumps: around a real turning point the curve is smooth or at least joined.
    if ((y === n && top === y) || Math.abs(top - y) > 10 * gap || Math.abs(f(m + h) - top) > 0.1 * gap || Math.abs(f(m - h) - top) > 0.1 * gap) continue;
    if (gap < 1e-12 * Math.max(1, Math.abs(y))) continue;
    const x = snap(m, b - a, q => s * f(q) >= s * top - 1e-13 * Math.max(1, Math.abs(top)));
    out.push({ type: s > 0 ? 'max' : 'min', x, y: f(x) });
  }
  return out;
}

export const intersections = (f: Fn, g: Fn, a: number, b: number) => findRoots(x => f(x) - g(x), a, b).map(x => ({ x, y: f(x) }));

/** A table of values that opens in a spreadsheet. Empty where a function has no value. */
export function csvTable(fns: { label: string; f: Fn }[], from: number, to: number, step: number, lang: Lang): string {
  const n = Math.min(5000, Math.floor((to - from) / step + 1e-9)), sep = lang === 'id' ? ';' : ',';
  const num = (v: number) => { if (!Number.isFinite(v)) return ''; const s = String(Number(v.toPrecision(12))); return lang === 'id' ? s.replace('.', ',') : s; };
  const head = (s: string) => { const v = /^[=+\-@\t]/.test(s) ? `'${s}` : s; return /[",;\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  return [['x', ...fns.map(f => head(f.label))], ...Array.from({ length: n + 1 }, (_, i) => { const x = Number((from + i * step).toPrecision(12)); return [num(x), ...fns.map(f => num(f.f(x)))]; })].map(r => r.join(sep)).join('\r\n');
}
