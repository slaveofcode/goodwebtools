/** Memory: find the pairs. Pure; every action returns a new game. */
export const SIZES = [12, 16, 20, 24, 36] as const;
export type Size = (typeof SIZES)[number];
export interface Memory { cards: number[]; open: number[]; found: number[]; tries: number; players: 1 | 2; turn: 0 | 1; score: [number, number] }

export function setup(size: Size, players: 1 | 2, pictures: number, rnd: () => number = Math.random): Memory {
  const mix = (a: number[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = mix(Array.from({ length: pictures }, (_, i) => i)).slice(0, size / 2);
  return { cards: mix([...pick, ...pick]), open: [], found: [], tries: 0, players, turn: 0, score: [0, 0] };
}
/** Turn two cards that do not match back over; the other player is next. */
export const settle = (g: Memory): Memory => (g.open.length < 2 ? g : { ...g, open: [], turn: g.players === 2 ? (g.turn ? 0 : 1) : 0 });
export function flip(g: Memory, i: number): Memory {
  if (!(i in g.cards) || g.found.includes(i) || (g.open.length < 2 && g.open.includes(i))) return g;
  const n = settle(g), first = n.open[0];
  if (first === undefined) return { ...n, open: [i] };
  if (n.cards[first] !== n.cards[i]) return { ...n, open: [first, i], tries: n.tries + 1 };
  const score: [number, number] = [...n.score];
  score[n.turn]++;
  return { ...n, open: [], found: [...n.found, first, i], tries: n.tries + 1, score };
}
export const done = (g: Memory) => g.found.length === g.cards.length;
export const stars = (tries: number, pairs: number) => (tries <= pairs * 1.6 ? 3 : tries <= pairs * 2.4 ? 2 : 1);
