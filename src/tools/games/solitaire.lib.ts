/**
 * Klondike solitaire. Cards are 0-51: suit * 13 + rank - 1, suits in the order
 * spades, hearts, clubs, diamonds, so odd suits are red. The last card of a
 * list lies on top. Pure; a move that is not allowed gives null.
 */
export type Card = number;
export interface Pile { down: Card[]; up: Card[] }
export interface Game { stock: Card[]; waste: Card[]; found: number[]; tab: Pile[]; three: boolean; moves: number }
export type From = 'waste' | `t${number}` | `f${number}`;
export type To = 'found' | `t${number}`;
export interface Move { from: From; to: To; /** First card of the run in an open column; the whole run when missing. */ index?: number }

export const rank = (c: Card) => (c % 13) + 1;
export const suit = (c: Card) => Math.floor(c / 13);
export const isRed = (c: Card) => suit(c) % 2 === 1;
const last = <T>(a: T[]) => a[a.length - 1];

export function deal(three: boolean, rnd: () => number = Math.random): Game {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  const tab = Array.from({ length: 7 }, (_, i) => { const p = d.splice(0, i + 1); return { down: p.slice(0, i), up: p.slice(i) }; });
  return { stock: d, waste: [], found: [0, 0, 0, 0], tab, three, moves: 0 };
}
export function draw(g: Game): Game {
  if (!g.stock.length) return g.waste.length ? { ...g, stock: [...g.waste].reverse(), waste: [], moves: g.moves + 1 } : g;
  const n = Math.min(g.three ? 3 : 1, g.stock.length);
  return { ...g, stock: g.stock.slice(0, -n), waste: [...g.waste, ...g.stock.slice(-n).reverse()], moves: g.moves + 1 };
}
export const fits = (card: Card, p: Pile) => (p.up.length ? isRed(card) !== isRed(last(p.up)) && rank(card) === rank(last(p.up)) - 1 : !p.down.length && rank(card) === 13);
const goesUp = (g: Game, card: Card) => g.found[suit(card)] === rank(card) - 1;

/** The cards a move takes along. */
export function lifted(g: Game, from: From, index = 0): Card[] {
  if (from === 'waste') return g.waste.length ? [last(g.waste)] : [];
  const n = Number(from[1]);
  if (from[0] === 'f') return g.found[n] ? [n * 13 + g.found[n] - 1] : [];
  return index >= 0 ? g.tab[n]?.up.slice(index) ?? [] : [];
}
export function move(g: Game, m: Move): Game | null {
  const cards = lifted(g, m.from, m.index);
  if (!cards.length || m.from === m.to) return null;
  if (m.to === 'found' ? cards.length > 1 || m.from[0] === 'f' || !goesUp(g, cards[0]) : !fits(cards[0], g.tab[Number(m.to[1])])) return null;
  const next: Game = { ...g, waste: g.waste, found: [...g.found], tab: [...g.tab], moves: g.moves + 1 };
  if (m.from === 'waste') next.waste = g.waste.slice(0, -1);
  else if (m.from[0] === 'f') next.found[Number(m.from[1])]--;
  else {
    const i = Number(m.from[1]), p = g.tab[i], up = p.up.slice(0, p.up.length - cards.length);
    next.tab[i] = up.length || !p.down.length ? { down: p.down, up } : { down: p.down.slice(0, -1), up: [last(p.down)] };
  }
  if (m.to === 'found') next.found[suit(cards[0])]++;
  else { const i = Number(m.to[1]); next.tab[i] = { ...next.tab[i], up: [...next.tab[i].up, ...cards] }; }
  return next;
}

/** Where a tapped card should go: up if it can, else a column, a filled one first. */
export function bestMove(g: Game, from: From, index = 0): Move | null {
  const cards = lifted(g, from, index);
  if (!cards.length) return null;
  if (cards.length === 1 && from[0] !== 'f' && goesUp(g, cards[0])) return { from, index, to: 'found' };
  const src = from[0] === 't' ? g.tab[Number(from[1])] : null;
  const to = g.tab.map((p, i) => ({ p, i })).filter(({ p, i }) => `t${i}` !== from && fits(cards[0], p) && !(src && !p.up.length && !src.down.length && index === 0)).sort((a, b) => b.p.up.length - a.p.up.length)[0];
  return to ? { from, index, to: `t${to.i}` } : null;
}
/** A move worth making anywhere, for the hint: null means draw or nothing left. */
export function hintMove(g: Game): Move | null {
  const list: From[] = ['waste', ...g.tab.map((_, i) => `t${i}` as From)];
  for (const from of list) { const n = from === 'waste' ? 0 : g.tab[Number(from[1])].up.length - 1, m = bestMove(g, from, Math.max(0, n)); if (m?.to === 'found') return m; }
  // Turning a hidden card over is worth more than anything else.
  for (const [i, p] of g.tab.map((p, i) => [i, p] as const).sort((a, b) => b[1].down.length - a[1].down.length)) if (p.up.length && (p.down.length || rank(p.up[0]) < 13)) { const m = bestMove(g, `t${i}`, 0); if (m) return m; }
  return bestMove(g, 'waste');
}
export const isWon = (g: Game) => g.found.every(n => n === 13);
export const canComplete = (g: Game) => !isWon(g) && !g.stock.length && g.waste.length <= 1 && g.tab.every(p => !p.down.length);
/** One card up, lowest first; used to finish a game that is already decided. */
export function autoStep(g: Game): Game | null {
  const from: From[] = ['waste', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];
  const ready = from.flatMap(f => { const i = f === 'waste' ? 0 : g.tab[Number(f[1])].up.length - 1, n = move(g, { from: f, index: i, to: 'found' }); return n ? [{ n, r: rank(lifted(g, f, i)[0]) }] : []; }).sort((a, b) => a.r - b.r);
  return ready[0]?.n ?? null;
}

export function fromSaved(raw: unknown): Game | null {
  const g = raw as Game | null, cards = (a: unknown): a is Card[] => Array.isArray(a) && a.every(x => Number.isInteger(x) && x >= 0 && x < 52);
  if (!g || typeof g !== 'object' || !cards(g.stock) || !cards(g.waste) || !Array.isArray(g.found) || g.found.length !== 4 || !g.found.every(n => Number.isInteger(n) && n >= 0 && n <= 13) || !Array.isArray(g.tab) || g.tab.length !== 7 || !g.tab.every(p => p && cards(p.down) && cards(p.up))) return null;
  const seen = [...g.stock, ...g.waste, ...g.tab.flatMap(p => [...p.down, ...p.up]), ...g.found.flatMap((n, s) => Array.from({ length: n }, (_, r) => s * 13 + r))];
  if (seen.length !== 52 || new Set(seen).size !== 52) return null;
  return { stock: g.stock, waste: g.waste, found: g.found, tab: g.tab.map(p => ({ down: p.down, up: p.up })), three: g.three === true, moves: Number.isInteger(g.moves) ? g.moves : 0 };
}
