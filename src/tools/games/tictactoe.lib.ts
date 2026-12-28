/** Tic-tac-toe on 3×3, with a computer that can play perfectly. */
export type Mark = 'X' | 'O';
export type Cells = (Mark | null)[];
export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

export const empty = (): Cells => Array(9).fill(null);
export const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X');
export const free = (b: Cells) => b.flatMap((c, i) => (c ? [] : [i]));
export const play = (b: Cells, i: number, m: Mark): Cells => b.map((c, j) => (j === i ? m : c));
export function result(b: Cells): { winner: Mark | 'draw'; line: number[] } | null {
  for (const line of LINES) { const m = b[line[0]]; if (m && b[line[1]] === m && b[line[2]] === m) return { winner: m, line }; }
  return b.every(Boolean) ? { winner: 'draw', line: [] } : null;
}

/** Value for the player to move: positive wins, sooner is better. */
function value(b: Cells, who: Mark, seen: Map<string, number>): number {
  const r = result(b);
  if (r) return r.winner === 'draw' ? 0 : -(free(b).length + 1);
  const key = b.map(c => c ?? '.').join('') + who, hit = seen.get(key);
  if (hit !== undefined) return hit;
  const v = Math.max(...free(b).map(i => -value(play(b, i, who), other(who), seen)));
  seen.set(key, v);
  return v;
}
export function bestMoves(b: Cells, who: Mark): number[] {
  const seen = new Map<string, number>(), v = free(b).map(i => ({ i, v: -value(play(b, i, who), other(who), seen) })), top = Math.max(...v.map(x => x.v));
  return v.filter(x => x.v === top).map(x => x.i);
}
/** Easy plays anywhere, medium wins or blocks when it can, hard never loses. */
export function chooseMove(b: Cells, who: Mark, level: Level, rnd: () => number = Math.random): number {
  const open = free(b), pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
  if (!open.length || result(b)) return -1;
  if (level === 'hard') return pick(bestMoves(b, who));
  if (level === 'medium') for (const m of [who, other(who)]) { const now = open.filter(i => result(play(b, i, m))?.winner === m); if (now.length) return pick(now); }
  return pick(open);
}
