/** Mine finder: open every cell without a mine. Pure; each action returns a new field. */
export const LEVELS = ['easy', 'medium', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
export interface Field {
  w: number; h: number; mines: number; placed: boolean; mine: boolean[]; open: boolean[]; flag: boolean[];
  state: 'playing' | 'won' | 'lost';
  /** Mines that were set off. */
  hit: number[];
  /** Mines minus flags. */
  left: number;
  count: (i: number) => number;
}
type Data = Omit<Field, 'left' | 'count'>;

/** A narrow screen gets fewer columns, with about the same share of mines. */
export function sizeFor(level: Level, narrow: boolean): { w: number; h: number; mines: number } {
  return narrow ? { easy: { w: 8, h: 10, mines: 10 }, medium: { w: 10, h: 16, mines: 25 }, hard: { w: 12, h: 20, mines: 48 } }[level]
    : { easy: { w: 9, h: 9, mines: 10 }, medium: { w: 16, h: 16, mines: 40 }, hard: { w: 30, h: 16, mines: 99 } }[level];
}
export function neighbours(f: { w: number; h: number }, i: number): number[] {
  const r = Math.floor(i / f.w), c = i % f.w, out: number[] = [];
  for (let y = Math.max(0, r - 1); y <= Math.min(f.h - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(f.w - 1, c + 1); x++) if (y !== r || x !== c) out.push(y * f.w + x);
  return out;
}
const finish = (d: Data): Field => ({
  ...d, left: d.mines - d.flag.filter(Boolean).length, count: i => neighbours(d, i).filter(j => d.mine[j]).length,
});
const data = ({ left: _l, count: _c, ...d }: Field): Data => d;

export function create(w: number, h: number, mines: number): Field {
  const none = () => Array(w * h).fill(false) as boolean[];
  return finish({ w, h, mines: Math.min(mines, w * h - 1), placed: false, mine: none(), open: none(), flag: none(), state: 'playing', hit: [] });
}
/** Mines go anywhere but on the first cell, and beside it only when there is no other room. */
function place(f: Field, first: number, rnd: () => number): boolean[] {
  const near = new Set(neighbours(f, first)), all = f.mine.map((_, i) => i).filter(i => i !== first);
  const shuffle = (a: number[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const spots = new Set([...shuffle(all.filter(i => !near.has(i))), ...shuffle([...near])].slice(0, f.mines));
  return f.mine.map((_, i) => spots.has(i));
}

function reveal(f: Field, cells: number[]): Field {
  const open = [...f.open], hit = cells.filter(i => f.mine[i]);
  if (hit.length) { hit.forEach(i => { open[i] = true; }); return finish({ ...data(f), open, hit, state: 'lost' }); }
  const queue = [...cells];
  while (queue.length) {
    const i = queue.pop()!;
    if (open[i] || f.flag[i]) continue;
    open[i] = true;
    if (f.count(i) === 0) queue.push(...neighbours(f, i).filter(j => !open[j]));
  }
  const won = open.every((o, i) => o || f.mine[i]);
  return finish({ ...data(f), open, state: won ? 'won' : 'playing', flag: won ? f.mine : f.flag });
}
export function open(f: Field, i: number, rnd: () => number = Math.random): Field {
  if (f.state !== 'playing' || f.open[i] || f.flag[i]) return f;
  return reveal(f.placed ? f : finish({ ...data(f), placed: true, mine: place(f, i, rnd) }), [i]);
}
export function toggleFlag(f: Field, i: number): Field {
  if (f.state !== 'playing' || f.open[i]) return f;
  return finish({ ...data(f), flag: f.flag.map((x, j) => (j === i ? !x : x)) });
}
/** On an open number with enough flags beside it, open the other cells around it. */
export function chord(f: Field, i: number): Field {
  if (f.state !== 'playing' || !f.open[i]) return f;
  const n = neighbours(f, i), rest = n.filter(j => !f.open[j] && !f.flag[j]);
  return rest.length && f.count(i) > 0 && n.filter(j => f.flag[j]).length === f.count(i) ? reveal(f, rest) : f;
}

export function fromSaved(raw: unknown): Field | null {
  const s = raw as Partial<Data> | null;
  if (!s || typeof s !== 'object' || !Number.isInteger(s.w) || !Number.isInteger(s.h) || !Number.isInteger(s.mines) || s.w! < 1 || s.h! < 1 || s.w! * s.h! > 2000) return null;
  const ok = (a: unknown): a is boolean[] => Array.isArray(a) && a.length === s.w! * s.h! && a.every(x => typeof x === 'boolean');
  if (!ok(s.mine) || !ok(s.open) || !ok(s.flag) || s.mine.filter(Boolean).length !== (s.placed ? s.mines : 0)) return null;
  const hit = s.mine.flatMap((m, i) => (m && s.open![i] ? [i] : []));
  return finish({ w: s.w!, h: s.h!, mines: s.mines!, placed: !!s.placed, mine: s.mine, open: s.open, flag: s.flag, hit, state: hit.length ? 'lost' : s.placed && s.open.every((o, i) => o || s.mine![i]) ? 'won' : 'playing' });
}
