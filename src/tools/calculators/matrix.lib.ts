/**
 * Matrices with exact fractions: arithmetic, determinant, inverse, rank and reduced row
 * echelon form, with every row operation recorded. Also used to solve linear systems. Pure.
 */
import type { Lang } from '@/i18n/config';
import { ONE, ZERO, add, cmp, div, isOne, isZero, mul, neg, ratText, sub, type Rat } from './rational.lib';

export type Matrix = Rat[][];
export const MAX_SIZE = 6;
export interface RowStep { note: string; matrix: Matrix }

const same = (a: Matrix, b: Matrix) => { if (a.length !== b.length || a[0].length !== b[0].length) throw new RangeError('size'); };
const zip = (a: Matrix, b: Matrix, f: (x: Rat, y: Rat) => Rat): Matrix => { same(a, b); return a.map((r, i) => r.map((x, j) => f(x, b[i][j]))); };
export const matAdd = (a: Matrix, b: Matrix) => zip(a, b, add);
export const matSub = (a: Matrix, b: Matrix) => zip(a, b, sub);
export const matScale = (a: Matrix, k: Rat): Matrix => a.map(r => r.map(x => mul(x, k)));
export const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map(r => r[j]));
export const identity = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO)));
export function matMul(a: Matrix, b: Matrix): Matrix {
  if (a[0].length !== b.length) throw new RangeError('size');
  return a.map(r => b[0].map((_, j) => r.reduce((s, x, k) => add(s, mul(x, b[k][j])), ZERO)));
}
/** A whole power; a negative one uses the inverse and throws when there is none. */
export function matPow(a: Matrix, n: number): Matrix {
  let base = a;
  if (n < 0) { const inv = inverse(a, 'en'); if (!inv) throw new RangeError('singular'); base = inv.matrix; }
  let out = identity(a.length);
  for (let k = Math.abs(n); k; k = Math.floor(k / 2)) { if (k % 2) out = matMul(out, base); if (k > 1) base = matMul(base, base); }
  return out;
}

const br = (x: Rat) => (x.d === 1n && x.n >= 0n ? ratText(x) : `(${ratText(x)})`);

/** Gauss–Jordan elimination. `columns` limits where pivots may be, for an augmented matrix. */
export function eliminate(input: Matrix, lang: Lang, columns = input[0].length): { matrix: Matrix; rank: number; pivots: number[]; steps: RowStep[] } {
  let m = input.map(r => [...r]);
  const steps: RowStep[] = [], pivots: number[] = [], R = lang === 'id' ? 'B' : 'R';
  const log = (note: string) => { m = m.map(r => [...r]); steps.push({ note, matrix: m }); m = m.map(r => [...r]); };
  for (let c = 0, r = 0; c < columns && r < m.length; c++) {
    // A pivot of 1 keeps the numbers small, as one would choose by hand.
    const open = m.map((_, i) => i).filter(i => i >= r && !isZero(m[i][c]));
    if (!open.length) continue;
    const p = isZero(m[r][c]) ? open.find(i => isOne(m[i][c])) ?? open[0] : r;
    if (p !== r) { [m[p], m[r]] = [m[r], m[p]]; log(lang === 'id' ? `Tukar ${R}${r + 1} dan ${R}${p + 1}` : `Swap ${R}${r + 1} and ${R}${p + 1}`); }
    const v = m[r][c];
    if (!isOne(v)) { m[r] = m[r].map(x => div(x, v)); log(`${R}${r + 1} ÷ ${br(v)}`); }
    for (let i = 0; i < m.length; i++) {
      const k = m[i][c];
      if (i === r || isZero(k)) continue;
      m[i] = m[i].map((x, j) => sub(x, mul(k, m[r][j])));
      const abs = cmp(k, ZERO) < 0 ? neg(k) : k;
      log(`${R}${i + 1} ${abs === k ? '−' : '+'} ${isOne(abs) ? '' : `${br(abs)} × `}${R}${r + 1}`);
    }
    pivots.push(c);
    r++;
  }
  return { matrix: m, rank: pivots.length, pivots, steps };
}

const T = {
  en: {
    two: 'Multiply along the main diagonal and subtract the product of the other diagonal.', three: 'Rule of Sarrus: add the three diagonals going down to the right, subtract the three going up.',
    tri: 'Remove the numbers under the diagonal. Adding a multiple of one row to another does not change the determinant; swapping two rows flips its sign.', product: 'Multiply the numbers on the diagonal', swapped: ', and change the sign for an odd number of swaps.', one: 'The determinant of a 1 × 1 matrix is its only number.',
  },
  id: {
    two: 'Kalikan diagonal utama, lalu kurangi dengan hasil kali diagonal lainnya.', three: 'Aturan Sarrus: jumlahkan tiga diagonal yang turun ke kanan, lalu kurangi dengan tiga diagonal yang naik.',
    tri: 'Hilangkan angka di bawah diagonal. Menambahkan kelipatan satu baris ke baris lain tidak mengubah determinan; menukar dua baris membalik tandanya.', product: 'Kalikan angka pada diagonal', swapped: ', lalu ubah tandanya karena jumlah pertukaran baris ganjil.', one: 'Determinan matriks 1 × 1 adalah satu-satunya angkanya.',
  },
};

export interface DetStep { note: string; math?: string; matrix?: Matrix }
export function determinant(a: Matrix, lang: Lang): { value: Rat; steps: DetStep[] } {
  const t = T[lang], n = a.length;
  if (n === 1) return { value: a[0][0], steps: [{ note: t.one, math: `det = ${ratText(a[0][0])}` }] };
  const list = (v: Rat[]) => v.map((x, i) => (i && x.n < 0n ? `(${ratText(x)})` : ratText(x))).join(' + ');
  if (n === 2) {
    const p = mul(a[0][0], a[1][1]), q = mul(a[0][1], a[1][0]), value = sub(p, q);
    return { value, steps: [{ note: t.two, math: `det = ${br(a[0][0])} × ${br(a[1][1])} − ${br(a[0][1])} × ${br(a[1][0])} = ${ratText(p)} − ${br(q)} = ${ratText(value)}` }] };
  }
  if (n === 3) {
    const at = (i: number, j: number) => a[i][j % 3], prod = (...x: Rat[]) => x.reduce(mul);
    const down = [0, 1, 2].map(k => prod(at(0, k), at(1, k + 1), at(2, k + 2))), up = [0, 1, 2].map(k => prod(at(2, k), at(1, k + 1), at(0, k + 2)));
    const d = down.reduce(add), u = up.reduce(add), value = sub(d, u);
    return { value, steps: [{ note: t.three, math: `det = (${list(down)}) − (${list(up)}) = ${ratText(d)} − ${br(u)} = ${ratText(value)}` }] };
  }
  const m = a.map(r => [...r]);
  let sign = 1;
  for (let c = 0; c < n; c++) {
    const p = m.findIndex((r, i) => i >= c && !isZero(r[c]));
    if (p < 0) return { value: ZERO, steps: [{ note: t.tri, matrix: m }, { note: `${t.product}.`, math: 'det = 0' }] };
    if (p !== c) { [m[p], m[c]] = [m[c], m[p]]; sign = -sign; }
    for (let i = c + 1; i < n; i++) { const k = div(m[i][c], m[c][c]); if (!isZero(k)) m[i] = m[i].map((x, j) => sub(x, mul(k, m[c][j]))); }
  }
  const diag = m.map((r, i) => r[i]), raw = diag.reduce(mul), value = sign < 0 ? neg(raw) : raw;
  return { value, steps: [{ note: t.tri, matrix: m }, { note: t.product + (sign < 0 ? t.swapped : '.'), math: `det = ${sign < 0 ? '-(' : ''}${diag.map(br).join(' × ')}${sign < 0 ? ')' : ''} = ${ratText(value)}` }] };
}

/** Reduce [A | I] to [I | A⁻¹]. Null when A has no inverse. */
export function inverse(a: Matrix, lang: Lang): { matrix: Matrix; steps: RowStep[] } | null {
  const n = a.length, id = identity(n), r = eliminate(a.map((row, i) => [...row, ...id[i]]), lang, n);
  return r.rank < n ? null : { matrix: r.matrix.map(row => row.slice(n)), steps: r.steps };
}

/** A block copied from a spreadsheet, or null for a single value. */
export function parseGrid(text: string): string[][] | null {
  const rows = text.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.trim().split(/\t|;|\s+/).map(c => c.trim()));
  return rows.length > 1 || (rows[0]?.length ?? 0) > 1 ? rows.slice(0, MAX_SIZE).map(r => r.slice(0, MAX_SIZE)) : null;
}
export const matText = (m: Matrix) => m.map(r => r.map(ratText).join('\t')).join('\n');
