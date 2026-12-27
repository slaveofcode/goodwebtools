/**
 * Sudoku: solver, logical grading, hints and a generator whose puzzles always
 * have exactly one solution. Cells are 0-80 by row, 0 means empty.
 */
export type Grid = number[];
export const LEVELS = ['easy', 'medium', 'hard', 'expert'] as const;
export type Level = (typeof LEVELS)[number];
/** Hardest kind of step a puzzle needs. */
export type Grade = 'singles' | 'pairs' | 'fish' | 'beyond';
export type Reason = 'naked' | 'row' | 'col' | 'box' | 'deep';
export interface Step { cell: number; value: number; reason: Reason }

const ALL = 0x1ff, N = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const rowOf = (i: number) => Math.floor(i / 9), colOf = (i: number) => i % 9, boxOf = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3);
const ROWS = N.map(r => N.map(c => r * 9 + c)), COLS = N.map(c => N.map(r => r * 9 + c));
const BOXES = N.map(b => N.map(k => Math.floor(b / 3) * 27 + (b % 3) * 3 + Math.floor(k / 3) * 9 + (k % 3)));
const UNITS = [...ROWS, ...COLS, ...BOXES];
export const PEERS = Array.from({ length: 81 }, (_, i) => [...new Set([...ROWS[rowOf(i)], ...COLS[colOf(i)], ...BOXES[boxOf(i)]])].filter(j => j !== i));
const bits = (m: number) => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
const digit = (m: number) => 32 - Math.clz32(m);

export const parseGrid = (s: string): Grid => [...s.replace(/[^\d.]/g, '')].slice(0, 81).map(c => (c === '.' ? 0 : Number(c)));
export function conflicts(g: Grid): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < 81; i++) if (g[i]) for (const p of PEERS[i]) if (g[p] === g[i]) bad.add(i);
  return bad;
}
export const isSolved = (g: Grid) => g.every(Boolean) && conflicts(g).size === 0;

/** Search with the most constrained cell first; stops after `limit` solutions. */
function search(g: Grid, limit: number, pick?: (mask: number) => number[]): { count: number; first: Grid | null } {
  const grid = [...g], row = Array(9).fill(0), col = Array(9).fill(0), box = Array(9).fill(0);
  let count = 0, first: Grid | null = null;
  for (let i = 0; i < 81; i++) if (grid[i]) {
    const b = 1 << (grid[i] - 1);
    if ((row[rowOf(i)] | col[colOf(i)] | box[boxOf(i)]) & b) return { count: 0, first: null };
    row[rowOf(i)] |= b; col[colOf(i)] |= b; box[boxOf(i)] |= b;
  }
  const go = () => {
    let best = -1, mask = 0, least = 10;
    for (let i = 0; i < 81; i++) if (!grid[i]) {
      const m = ALL & ~(row[rowOf(i)] | col[colOf(i)] | box[boxOf(i)]), n = bits(m);
      if (n < least) { least = n; best = i; mask = m; if (n < 2) break; }
    }
    if (best < 0) { count++; first ??= [...grid]; return; }
    const r = rowOf(best), c = colOf(best), x = boxOf(best);
    const order = pick ? pick(mask) : N.filter(d => mask & (1 << d)).map(d => d + 1);
    for (const d of order) {
      const b = 1 << (d - 1);
      grid[best] = d; row[r] |= b; col[c] |= b; box[x] |= b;
      go();
      grid[best] = 0; row[r] &= ~b; col[c] &= ~b; box[x] &= ~b;
      if (count >= limit) return;
    }
  };
  go();
  return { count, first };
}
export const solve = (g: Grid) => search(g, 1).first;
export const countSolutions = (g: Grid, limit = 2) => search(g, limit).count;

// ---------------------------------------------------------------- human logic
class Logic {
  cand: number[];
  constructor(public g: Grid) { this.cand = g.map((v, i) => (v ? 0 : ALL & ~PEERS[i].reduce((m, p) => (g[p] ? m | (1 << (g[p] - 1)) : m), 0))); }
  place(i: number, v: number) { this.g[i] = v; this.cand[i] = 0; for (const p of PEERS[i]) this.cand[p] &= ~(1 << (v - 1)); }
  private drop(cells: number[], mask: number) { let hit = false; for (const i of cells) if (this.cand[i] & mask) { this.cand[i] &= ~mask; hit = true; } return hit; }

  single(): Step | null {
    // A number with one place in a box is what people see first, then rows and columns.
    for (const [units, reason] of [[BOXES, 'box'], [ROWS, 'row'], [COLS, 'col']] as const) for (const u of units) {
      let once = 0, more = 0;
      for (const i of u) { more |= once & this.cand[i]; once |= this.cand[i]; }
      const only = once & ~more;
      if (only) { const b = only & -only; return { cell: u.find(i => this.cand[i] & b)!, value: digit(b), reason }; }
    }
    for (let i = 0; i < 81; i++) if (this.cand[i] && !(this.cand[i] & (this.cand[i] - 1))) return { cell: i, value: digit(this.cand[i]), reason: 'naked' };
    return null;
  }
  /** Locked candidates, naked and hidden pairs. */
  pairs(): boolean {
    for (let d = 1; d <= ALL; d <<= 1) for (let k = 0; k < 9; k++) {
      const inBox = BOXES[k].filter(i => this.cand[i] & d);
      if (inBox.length > 1) {
        const r = rowOf(inBox[0]), c = colOf(inBox[0]);
        if (inBox.every(i => rowOf(i) === r) && this.drop(ROWS[r].filter(i => boxOf(i) !== k), d)) return true;
        if (inBox.every(i => colOf(i) === c) && this.drop(COLS[c].filter(i => boxOf(i) !== k), d)) return true;
      }
      for (const line of [ROWS[k], COLS[k]]) {
        const at = line.filter(i => this.cand[i] & d);
        if (at.length > 1 && at.every(i => boxOf(i) === boxOf(at[0])) && this.drop(BOXES[boxOf(at[0])].filter(i => !line.includes(i)), d)) return true;
      }
    }
    return this.subsets(2);
  }
  /** n cells sharing n numbers, seen from the cells (naked) or the numbers (hidden). */
  private subsets(n: number): boolean {
    for (const u of UNITS) {
      const open = u.filter(i => this.cand[i]);
      if (open.length <= n) continue;
      for (const set of combos(open.filter(i => bits(this.cand[i]) <= n), n)) {
        const m = set.reduce((a, i) => a | this.cand[i], 0);
        if (bits(m) === n && this.drop(open.filter(i => !set.includes(i)), m)) return true;
      }
      const where = N.map(d => open.reduce((a, i, k) => (this.cand[i] & (1 << d) ? a | (1 << k) : a), 0));
      for (const set of combos(N.filter(d => where[d] && bits(where[d]) <= n), n)) {
        const m = set.reduce((a, d) => a | where[d], 0);
        if (bits(m) === n && this.drop(open.filter((_, k) => m & (1 << k)), ALL & ~set.reduce((a, d) => a | (1 << d), 0))) return true;
      }
    }
    return false;
  }
  /** Triples, quads, X-wing, swordfish and XY-wing. */
  fish(): boolean {
    if (this.subsets(3) || this.subsets(4)) return true;
    for (let d = 1; d <= ALL; d <<= 1) for (const [lines, cross, at] of [[ROWS, COLS, colOf], [COLS, ROWS, rowOf]] as const) {
      const where = lines.map(l => l.reduce((a, i) => (this.cand[i] & d ? a | (1 << at(i)) : a), 0));
      for (const n of [2, 3]) for (const set of combos(N.filter(k => where[k] && bits(where[k]) <= n), n)) {
        const m = set.reduce((a, k) => a | where[k], 0);
        if (bits(m) === n && this.drop(N.filter(k => m & (1 << k)).flatMap(k => cross[k]).filter(i => !set.some(k => lines[k].includes(i))), d)) return true;
      }
    }
    for (let i = 0; i < 81; i++) if (bits(this.cand[i]) === 2) {
      const wings = PEERS[i].filter(p => bits(this.cand[p]) === 2 && bits(this.cand[p] & this.cand[i]) === 1);
      for (const a of wings) for (const b of wings) if (a < b && (this.cand[a] & this.cand[i]) !== (this.cand[b] & this.cand[i])) {
        const z = this.cand[a] & this.cand[b] & ~this.cand[i];
        if (z && this.drop(PEERS[a].filter(p => p !== i && PEERS[b].includes(p)), z)) return true;
      }
    }
    return false;
  }
}
function combos<T>(list: T[], n: number): T[][] {
  if (n === 0) return [[]];
  return list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map(c => [x, ...c]));
}

export function grade(g: Grid): Grade {
  const l = new Logic([...g]);
  let need: Grade = 'singles';
  while (l.g.includes(0)) {
    const s = l.single();
    if (s) { l.place(s.cell, s.value); continue; }
    if (l.pairs()) { if (need === 'singles') need = 'pairs'; continue; }
    if (l.fish()) { need = 'fish'; continue; }
    return 'beyond';
  }
  return need;
}

/** The next number a person could find, with the reason. Expects a grid without mistakes. */
export function nextStep(g: Grid): Step | null {
  if (!g.includes(0)) return null;
  const l = new Logic([...g]);
  for (let deep = false; ; deep = true) {
    const s = l.single();
    if (s) return deep ? { ...s, reason: 'deep' } : s;
    if (!l.pairs() && !l.fish()) break;
  }
  const full = solve(g), cell = g.indexOf(0);
  return full && { cell, value: full[cell], reason: 'deep' };
}

// ---------------------------------------------------------------- generator
const mix = <T>(list: T[], rnd: () => number) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const WANT: Record<Level, { grade: Grade; stop: number; max: number }> = {
  easy: { grade: 'singles', stop: 38, max: 40 }, medium: { grade: 'singles', stop: 30, max: 33 }, hard: { grade: 'pairs', stop: 0, max: 81 }, expert: { grade: 'fish', stop: 0, max: 81 },
};
export function generate(level: Level, rnd: () => number = Math.random): { puzzle: Grid; solution: Grid; level: Level } {
  const want = WANT[level], rank = ['singles', 'pairs', 'fish', 'beyond'];
  for (;;) {
    const solution = search(Array(81).fill(0), 1, m => mix(N.filter(d => m & (1 << d)).map(d => d + 1), rnd)).first!;
    const g = [...solution];
    let left = 81;
    // Remove numbers in pairs opposite each other while the answer stays unique
    // and no step harder than wanted is needed.
    for (const i of mix(N.flatMap(r => N.map(c => r * 9 + c)).filter(i => i <= 40), rnd)) {
      if (left <= want.stop) break;
      const j = 80 - i, a = g[i], b = g[j];
      g[i] = g[j] = 0;
      if (countSolutions(g, 2) !== 1 || rank.indexOf(grade(g)) > rank.indexOf(want.grade)) { g[i] = a; g[j] = b; } else left -= i === j ? 1 : 2;
    }
    if (left <= want.max && grade(g) === want.grade) return { puzzle: g, solution, level };
  }
}
