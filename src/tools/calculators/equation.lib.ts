/**
 * Solve typed equations: linear, quadratic and cubic in one unknown, and linear systems in
 * up to three. Coefficients are exact fractions; roots stay exact whenever they can be written
 * with a fraction or a square root. The text is parsed here and never evaluated as code. Pure.
 */
import type { Lang } from '@/i18n/config';
import { factorize } from './gcd.lib';
import { eliminate, type Matrix, type RowStep } from './matrix.lib';
import { formatMath } from './mathnum.lib';
import { ONE, ZERO, absBig, add, div, gcdBig, int, isOne, isZero, lcmBig, mul, neg, parseRat, rat, ratText, sub, toNumber, type Rat } from './rational.lib';

/** A polynomial: sorted letters of each term ("xxy" is x²y, "" the constant) to its coefficient. */
export type Poly = Map<string, Rat>;
export type EqError = 'empty' | 'syntax' | 'divide' | 'power' | 'equals' | 'degree' | 'nonlinear' | 'unknowns' | 'vars' | 'long';
class ParseError extends Error { constructor(public code: EqError) { super(code); } }
const MAX_POWER = 9, MAX_LENGTH = 200;

const clean = (p: Poly): Poly => new Map([...p].filter(([, v]) => !isZero(v)));
const plus = (a: Poly, b: Poly, k: Rat = ONE): Poly => { const r = new Map(a); for (const [t, v] of b) r.set(t, add(r.get(t) ?? ZERO, mul(v, k))); return clean(r); };
function times(a: Poly, b: Poly): Poly {
  const r: Poly = new Map();
  for (const [s, v] of a) for (const [t, w] of b) {
    const k = [...s, ...t].sort().join('');
    if (k.length > MAX_POWER) throw new ParseError('power');
    r.set(k, add(r.get(k) ?? ZERO, mul(v, w)));
  }
  return clean(r);
}

export function parsePoly(text: string, lang: Lang): Poly {
  const s = text.toLowerCase().replace(/[−–]/g, '-').replace(/[×·]/g, '*').replace(/[÷:]/g, '/').replace(/²/g, '^2').replace(/³/g, '^3');
  if (s.length > MAX_LENGTH) throw new ParseError('long');
  const tok = s.match(/\d+(?:[.,]\d+)*|[.,]\d+|[a-z]|[-+*/^()[\]]|\S/g) ?? [];
  let i = 0;
  const bad = () => new ParseError('syntax');
  const sum = (): Poly => {
    let r = term();
    while (tok[i] === '+' || tok[i] === '-') { const k = tok[i++] === '-' ? int(-1) : ONE; r = plus(r, term(), k); }
    return r;
  };
  const term = (): Poly => {
    if (tok[i] === '-') { i++; return plus(new Map(), term(), int(-1)); }
    if (tok[i] === '+') { i++; return term(); }
    let r = power();
    for (;;) {
      if (tok[i] === '*') { i++; r = times(r, signed()); }
      else if (tok[i] === '/') {
        i++;
        const d = signed(), c = d.get('');
        if (d.size !== 1 || !c) throw new ParseError('divide');
        r = plus(new Map(), r, div(ONE, c));
      } else if (tok[i] !== undefined && /^[a-z\d.,([]/.test(tok[i])) r = times(r, power());
      else return r;
    }
  };
  const signed = (): Poly => { if (tok[i] === '-') { i++; return plus(new Map(), signed(), int(-1)); } return power(); };
  const power = (): Poly => {
    const base = atom();
    if (tok[i] !== '^') return base;
    const e = tok[++i];
    if (!/^\d+$/.test(e ?? '')) throw bad();
    i++;
    if (Number(e) > MAX_POWER) throw new ParseError('power');
    let r: Poly = new Map([['', ONE]]);
    for (let k = 0; k < Number(e); k++) r = times(r, base);
    return r;
  };
  const atom = (): Poly => {
    const x = tok[i++];
    if (x === undefined) throw bad();
    if (x === '(' || x === '[') { const r = sum(); if (tok[i++] !== (x === '(' ? ')' : ']')) throw bad(); return r; }
    if (/^[a-z]$/.test(x)) return new Map([[x, ONE]]);
    const v = /^[\d.,]/.test(x) ? parseRat(x, lang) : null;
    if (!v) throw bad();
    return clean(new Map([['', v]]));
  };
  const r = sum();
  if (i < tok.length) throw bad();
  return r;
}

const paren = (v: bigint) => (v < 0n ? `(${v})` : String(v));
const coefText = (v: Rat) => (v.d === 1n ? String(v.n) : `(${ratText(v)})`);
/** Join signed terms: [2, "z"] and [-3, "y"] become "2z − 3y". */
function joinTerms(terms: [Rat, string][]): string {
  let out = '';
  for (const [v, name] of terms) {
    if (isZero(v)) continue;
    const minus = v.n < 0n, a = minus ? neg(v) : v, body = name ? (isOne(a) ? name : coefText(a) + name) : ratText(a);
    out += out ? ` ${minus ? '−' : '+'} ${body}` : (minus ? '-' : '') + body;
  }
  return out || '0';
}
/** Coefficients from the constant up. */
export const polyText = (c: Rat[], x: string) => joinTerms(c.map((v, i): [Rat, string] => [v, i === 0 ? '' : i === 1 ? x : `${x}^${i}`]).reverse());

export interface Root { text: string; approx: string; re: number; im: number; exact: boolean; times: number }
export interface EqStep { note: string; math: string }
export interface PolyResult {
  type: 'poly'; kind: 'one' | 'none' | 'all'; variable: string; degree: number; standard: string; roots: Root[]; steps: EqStep[];
  discriminant?: bigint; factored?: string; vertex?: [Rat, Rat];
}
export interface SystemResult { type: 'system'; kind: 'one' | 'none' | 'many'; vars: string[]; values?: Rat[]; general?: string[]; start: Matrix; steps: RowStep[] }

const T = {
  en: {
    move: 'Expand and move everything to the left side.', ints: (k: string) => `Multiply by ${k} to clear the fractions.`, isolate: 'Move the constant to the right.', divide: (k: string) => `Divide both sides by ${k}.`,
    abc: 'Read off the coefficients.', disc: 'Work out the discriminant D = b² − 4ac.', two: 'D is above 0, so there are two real roots.', one: 'D is 0, so there is one repeated root.', none: 'D is below 0, so there are no real roots, only two complex ones (i is √-1).',
    formula: 'Put the numbers in x = (-b ± √D) / 2a and simplify.', factor: 'The same equation in factored form.', found: (p: string) => `Try the fractions made from divisors of the first and last coefficient. ${p} fits.`, deflate: (f: string) => `Divide by ${f}. What is left is a quadratic.`,
    cubic: 'No fraction fits, so the roots are found numerically, starting from the cubic discriminant.', cubic3: 'It is above 0: three different real roots.', cubic1: 'It is below 0: one real root and two complex ones.', always: 'Both sides are the same, so every number is a solution.', never: 'This can never be true, so there is no solution.',
  },
  id: {
    move: 'Jabarkan lalu pindahkan semua suku ke ruas kiri.', ints: (k: string) => `Kalikan dengan ${k} supaya tidak ada pecahan.`, isolate: 'Pindahkan konstanta ke ruas kanan.', divide: (k: string) => `Bagi kedua ruas dengan ${k}.`,
    abc: 'Tentukan koefisiennya.', disc: 'Hitung diskriminan D = b² − 4ac.', two: 'D lebih dari 0, jadi ada dua akar real.', one: 'D sama dengan 0, jadi ada satu akar kembar.', none: 'D kurang dari 0, jadi tidak ada akar real, hanya dua akar kompleks (i adalah √-1).',
    formula: 'Masukkan ke rumus x = (-b ± √D) / 2a lalu sederhanakan.', factor: 'Persamaan yang sama dalam bentuk faktor.', found: (p: string) => `Coba pecahan dari faktor koefisien pertama dan terakhir. ${p} memenuhi.`, deflate: (f: string) => `Bagi dengan ${f}. Sisanya persamaan kuadrat.`,
    cubic: 'Tidak ada pecahan yang memenuhi, jadi akarnya dicari secara numerik, dimulai dari diskriminan kubik.', cubic3: 'Nilainya lebih dari 0: ada tiga akar real berbeda.', cubic1: 'Nilainya kurang dari 0: ada satu akar real dan dua akar kompleks.', always: 'Kedua ruas sama, jadi semua bilangan adalah penyelesaian.', never: 'Ini tidak mungkin benar, jadi tidak ada penyelesaian.',
  },
};

function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; }
}
/** n = s² × r with r as small as we can make it. */
function squarePart(n: bigint): [bigint, bigint] {
  const root = isqrt(n);
  if (root * root === n) return [root, 1n];
  let s = 1n, r = n;
  if (n < 10n ** 20n) { for (const [p, e] of factorize(n)) s *= p ** BigInt(Math.floor(e / 2)); return [s, n / (s * s)]; }
  for (let p = 2n; p < 1000n; p++) while (r % (p * p) === 0n) { r /= p * p; s *= p; }
  return [s, r];
}

const numRoot = (re: number, im: number, lang: Lang): Omit<Root, 'text' | 'times'> => {
  const a = Math.abs(im), i = a ? `${formatMath(a, lang) === '1' ? '' : formatMath(a, lang)}i` : '';
  return { re, im, exact: false, approx: !im ? formatMath(re, lang) : re ? `${formatMath(re, lang)} ${im < 0 ? '−' : '+'} ${i}` : (im < 0 ? '-' : '') + i };
};
const ratRoot = (v: Rat, lang: Lang, times = 1): Root => ({ ...numRoot(toNumber(v), 0, lang), text: ratText(v), exact: true, times });

/** (−b ± √D) / 2a for whole coefficients, larger root first. */
function quadraticRoots(a: bigint, b: bigint, c: bigint, lang: Lang): { D: bigint; roots: Root[]; rational: Rat[] } {
  const D = b * b - 4n * a * c, [s, r] = squarePart(absBig(D));
  if (D === 0n) { const v = rat(-b, 2n * a); return { D, roots: [ratRoot(v, lang, 2)], rational: [v] }; }
  if (D > 0n && r === 1n) {
    const v = [rat(-b + s, 2n * a), rat(-b - s, 2n * a)].sort((x, y) => (sub(y, x).n > 0n ? 1 : -1));
    return { D, roots: v.map(x => ratRoot(x, lang)), rational: v };
  }
  const g = gcdBig(gcdBig(b, s), 2n * a), den = absBig(2n * a) / g, p = (a < 0n ? b : -b) / g, q = s / g;
  const surd = (q === 1n && (r > 1n || D < 0n) ? '' : String(q)) + (D < 0n ? 'i' : '') + (r > 1n ? `√${r}` : '');
  const text = (minus: boolean) => (p === 0n ? (minus ? '-' : '') + (den > 1n ? `${r > 1n ? `(${surd})` : surd}/${den}` : surd) : den > 1n ? `(${p} ${minus ? '−' : '+'} ${surd})/${den}` : `${p} ${minus ? '−' : '+'} ${surd}`);
  const re = toNumber(rat(p, den)), off = toNumber(rat(q, den)) * Math.sqrt(Number(r));
  const at = (minus: boolean): Root => {
    if (D < 0n) return { ...numRoot(re, minus ? -off : off, lang), text: text(minus), exact: true, times: 1 };
    // When −b and √D nearly cancel, use the product of the roots instead of the difference.
    const v = minus ? re - off : re + off, other = minus ? re + off : re - off;
    return { ...numRoot(Math.abs(v) < Math.abs(other) * 1e-3 ? toNumber(rat(c, a)) / other : v, 0, lang), text: text(minus), exact: true, times: 1 };
  };
  return { D, roots: [at(false), at(true)], rational: [] };
}

/** "(2x − 1)(x + 3)" with the leading number in front. */
function factorText(a: bigint, roots: Rat[], x: string): string {
  const k = roots.reduce((v, r) => div(v, int(r.d)), int(a));
  const groups = [...new Set(roots.map(ratText))].map(t => { const r = roots.find(v => ratText(v) === t)!, n = roots.filter(v => ratText(v) === t).length; const f = polyText([int(-r.n), int(r.d)], x); return (r.n === 0n ? f : `(${f})`) + (n > 1 ? `^${n}` : ''); });
  return `${isOne(k) ? '' : k.n === -1n && k.d === 1n ? '-' : ratText(k)}${groups.join('')} = 0`;
}

const evalAt = (c: bigint[], v: Rat) => c.reduceRight((s, k) => add(mul(s, v), int(k)), ZERO);

/** Real roots of a cubic with doubles, polished with Newton steps. */
function realCubicRoots(co: number[]): number[] {
  const [d, c, b, a] = co, B = b / a, C = c / a, D = d / a, p = C - (B * B) / 3, q = (2 * B ** 3) / 27 - (B * C) / 3 + D, disc = (q / 2) ** 2 + (p / 3) ** 3;
  let t: number[];
  if (disc > 0) { const s = Math.sqrt(disc), u = Math.cbrt(q > 0 ? -q / 2 - s : -q / 2 + s); t = [u ? u - p / (3 * u) : 0]; }
  else if (p === 0) t = [0];
  else { const m = 2 * Math.sqrt(-p / 3), th = Math.acos(Math.min(1, Math.max(-1, (3 * q) / (p * m)))) / 3; t = [0, 1, 2].map(k => m * Math.cos(th - (2 * Math.PI * k) / 3)); }
  return t.map(v => {
    let x = v - B / 3;
    for (let i = 0; i < 30; i++) { const f = ((x + B) * x + C) * x + D, g = (3 * x + 2 * B) * x + C, n = x - f / g; if (!g || !Number.isFinite(n) || n === x) break; x = n; }
    return x;
  }).sort((x, y) => y - x);
}

/** Solve a polynomial equation p(x) = 0. Coefficients from the constant up. */
export function solvePoly(input: Rat[], x: string, lang: Lang, original?: string): PolyResult | { error: EqError } {
  const c = [...input], t = T[lang], steps: EqStep[] = [];
  while (c.length > 1 && isZero(c[c.length - 1])) c.pop();
  const degree = c.length - 1, standard = `${polyText(c, x)} = 0`;
  if (degree > 3) return { error: 'degree' };
  const base = { type: 'poly' as const, variable: x, degree, standard };
  steps.push({ note: t.move, math: original && original !== standard ? `${original} → ${standard}` : standard });
  if (degree === 0) { const all = isZero(c[0]); return { ...base, kind: all ? 'all' : 'none', roots: [], steps: [...steps, { note: all ? t.always : t.never, math: standard }] }; }
  if (degree === 1) {
    const v = div(neg(c[0]), c[1]);
    if (!isZero(c[0])) steps.push({ note: t.isolate, math: `${polyText([ZERO, c[1]], x)} = ${ratText(neg(c[0]))}` });
    if (!isOne(c[1])) steps.push({ note: t.divide(ratText(c[1])), math: `${x} = ${ratText(v)}` });
    return { ...base, kind: 'one', roots: [ratRoot(v, lang)], steps };
  }
  const m = c.reduce((a, v) => lcmBig(a, v.d), 1n), k = c.map(v => v.n * (m / v.d));
  if (m > 1n) steps.push({ note: t.ints(String(m)), math: `${polyText(k.map(int), x)} = 0` });

  const quad = (q: bigint[]) => {
    const [c0, b, a] = q, r = quadraticRoots(a, b, c0, lang);
    steps.push({ note: t.abc, math: `a = ${a}, b = ${b}, c = ${c0}` });
    steps.push({ note: `${t.disc} ${r.D > 0n ? t.two : r.D === 0n ? t.one : t.none}`, math: `D = ${paren(b)}^2 − 4 × ${paren(a)} × ${paren(c0)} = ${r.D}` });
    steps.push({ note: t.formula, math: `${x} = (${-b} ± √${paren(r.D)}) / ${2n * a} → ${r.roots.map(v => v.text).join(' ; ')}` });
    return r;
  };
  if (degree === 2) {
    const r = quad(k), pair = r.rational.length === 1 ? [r.rational[0], r.rational[0]] : r.rational;
    const h = div(neg(c[1]), mul(int(2), c[2])), top = add(mul(add(mul(c[2], h), c[1]), h), c[0]);
    const factored = pair.length ? factorText(k[2], pair, x) : undefined;
    if (factored) steps.push({ note: t.factor, math: factored });
    return { ...base, kind: 'one', roots: r.roots, steps, discriminant: r.D, factored, vertex: [h, top] };
  }
  // Cubic: a numeric root tells which fraction p/q to test exactly.
  const big = k.reduce((a, v) => (absBig(v) > a ? absBig(v) : a), 1n), scaled = k.map(v => toNumber(rat(v, big))), reals = realCubicRoots(scaled);
  let hit: Rat | null = k[0] === 0n ? ZERO : null;
  const lead = absBig(k[3]);
  for (const r of reals) {
    for (let q = 1n; !hit && q <= lead && q <= 5000n; q++) {
      const near = r * Number(q);
      if (lead % q !== 0n || Math.abs(near) > 1e15 || Math.abs(near - Math.round(near)) > 1e-3) continue;
      const v = rat(BigInt(Math.round(near)), q);
      if (isZero(evalAt(k, v))) hit = v;
    }
  }
  if (hit) {
    const v = hit, f = polyText([int(-v.n), int(v.d)], x);
    // Synthetic division by (qx − p); the quotient has whole coefficients (Gauss's lemma).
    const q2 = k[3] / v.d, q1 = (k[2] + q2 * v.n) / v.d, q0 = (k[1] + q1 * v.n) / v.d;
    steps.push({ note: t.found(`${x} = ${ratText(v)}`), math: `${polyText(k.map(int), v.n < 0n || v.d > 1n ? `(${ratText(v)})` : `(${v.n})`)} = 0` });
    steps.push({ note: t.deflate(f), math: `${v.n === 0n ? f : `(${f})`}(${polyText([q0, q1, q2].map(int), x)}) = 0` });
    const r = quad([q0, q1, q2]), roots = [...r.roots];
    const twin = roots.find(z => z.text === ratText(v));
    if (twin) twin.times++; else roots.push(ratRoot(v, lang));
    roots.sort((p, q) => (p.im === 0 ? 0 : 1) - (q.im === 0 ? 0 : 1) || q.re - p.re);
    const all = r.rational.length ? [v, ...(r.rational.length === 1 ? [r.rational[0], r.rational[0]] : r.rational)] : [];
    const factored = all.length ? factorText(k[3], all, x) : undefined;
    if (factored) steps.push({ note: t.factor, math: factored });
    return { ...base, kind: 'one', roots, steps, factored };
  }
  const [d0, c1, b2, a3] = k, disc = 18n * a3 * b2 * c1 * d0 - 4n * b2 ** 3n * d0 + b2 ** 2n * c1 ** 2n - 4n * a3 * c1 ** 3n - 27n * a3 ** 2n * d0 ** 2n;
  let roots = reals.map(r => numRoot(r, 0, lang));
  if (disc < 0n) {
    const r = reals.length > 1 ? reals.reduce((p, q) => (Math.abs(q) > Math.abs(p) ? q : p)) : reals[0];
    const B = scaled[2] / scaled[3] + r, Cc = r ? -scaled[0] / scaled[3] / r : scaled[1] / scaled[3], im = Math.sqrt(Math.max(0, Cc - (B * B) / 4));
    roots = [numRoot(r, 0, lang), numRoot(-B / 2, im, lang), numRoot(-B / 2, -im, lang)];
  }
  steps.push({ note: `${t.cubic} ${disc > 0n ? t.cubic3 : t.cubic1}`, math: `Δ = 18abcd − 4b^3d + b^2c^2 − 4ac^3 − 27a^2d^2 = ${disc}` });
  return { ...base, kind: 'one', roots: roots.map(r => ({ ...r, text: `≈ ${r.approx}`, times: 1 })), steps };
}

/** Solve a linear system. Each row holds the coefficients and then the right-hand side. */
export function solveSystem(rows: Matrix, vars: string[], lang: Lang): SystemResult {
  const n = vars.length, r = eliminate(rows, lang, n), base = { type: 'system' as const, vars, start: rows, steps: r.steps };
  if (r.matrix.some((row, i) => i >= r.rank && !isZero(row[n]))) return { ...base, kind: 'none' };
  if (r.rank === n) return { ...base, kind: 'one', values: r.matrix.slice(0, n).map(row => row[n]) };
  const general = vars.map((v, j) => {
    const i = r.pivots.indexOf(j);
    if (i < 0) return v;
    const free = vars.map((name, q): [Rat, string] => [r.pivots.includes(q) ? ZERO : neg(r.matrix[i][q]), name]);
    return `${v} = ${joinTerms([[r.matrix[i][n], ''], ...free])}`;
  });
  return { ...base, kind: 'many', general };
}

/** Solve whatever was typed: one equation, or several separated by new lines or semicolons. */
export function solveText(text: string, lang: Lang): PolyResult | SystemResult | { error: EqError } {
  const lines = text.split(/[\n;]+/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return { error: 'empty' };
  try {
    const eqs = lines.map(l => {
      const sides = l.split('=');
      if (sides.length > 2) throw new ParseError('equals');
      return plus(parsePoly(sides[0], lang), sides.length === 2 ? parsePoly(sides[1], lang) : new Map(), int(-1));
    });
    const vars = [...new Set(eqs.flatMap(e => [...e.keys()].join('').split('')))].filter(Boolean).sort();
    if (lines.length === 1) {
      if (vars.length > 1) return { error: 'unknowns' };
      const x = vars[0] ?? /[a-z]/i.exec(text)?.[0].toLowerCase() ?? 'x', c = Array.from({ length: Math.max(0, ...[...eqs[0].keys()].map(k => k.length)) + 1 }, (_, i) => eqs[0].get(x.repeat(i)) ?? ZERO);
      return solvePoly(c, x, lang, lines[0].includes('=') ? lines[0] : undefined);
    }
    if (vars.length > 3 || lines.length > 6) return { error: 'vars' };
    if (eqs.some(e => [...e.keys()].some(k => k.length > 1))) return { error: 'nonlinear' };
    if (!vars.length) return { error: 'syntax' };
    return solveSystem(eqs.map(e => [...vars.map(v => e.get(v) ?? ZERO), neg(e.get('') ?? ZERO)]), vars, lang);
  } catch (e) {
    if (e instanceof ParseError) return { error: e.code };
    throw e;
  }
}
