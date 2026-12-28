import { describe, it, expect } from 'vitest';
import { autoStep, bestMove, canComplete, deal, draw, fromSaved, isWon, move, rank, suit, type Card, type Game, type Pile } from './solitaire.lib';

const rng = (s: number) => () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x80000000; };
/** "KH" → card number; suits are S H C D. */
const c = (t: string): Card => 'SHCD'.indexOf(t.slice(-1)) * 13 + ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(t.slice(0, -1));
const pile = (down: string[], up: string[]): Pile => ({ down: down.map(c), up: up.map(c) });
const game = (p: Partial<Game>): Game => ({ stock: [], waste: [], found: [0, 0, 0, 0], tab: Array.from({ length: 7 }, () => pile([], [])), three: false, moves: 0, ...p });
const all = (g: Game) => [...g.stock, ...g.waste, ...g.tab.flatMap(p => [...p.down, ...p.up]), ...g.found.flatMap((n, s) => Array.from({ length: n }, (_, r) => s * 13 + r))].sort((a, b) => a - b);

it('deals 1 to 7 cards with the top one open and 24 in the stock', () => {
  const g = deal(false, rng(1));
  expect(g.tab.map(p => [p.down.length, p.up.length])).toEqual([[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]]);
  expect(g.stock).toHaveLength(24);
  expect(all(g)).toEqual(Array.from({ length: 52 }, (_, i) => i));
  expect(rank(c('KD'))).toBe(13); expect(suit(c('KD'))).toBe(3);
});

describe('stock', () => {
  it('draws one or three and turns over when empty', () => {
    let g = draw(game({ stock: ['2S', '3S', '4S', '5S'].map(c), three: true }));
    expect(g.waste).toEqual(['5S', '4S', '3S'].map(c)); // the last drawn lies on top
    g = draw(g); expect(g.waste[3]).toBe(c('2S'));
    g = draw(g); expect(g.waste).toEqual([]); expect(g.stock).toEqual(['2S', '3S', '4S', '5S'].map(c));
    expect(draw(game({ stock: [c('2S')] })).waste).toEqual([c('2S')]);
    const none = game({}); expect(draw(none)).toBe(none);
  });
});

describe('moves', () => {
  const g = game({ waste: [c('QH')], tab: [pile([], ['KS']), pile(['2D'], ['JC']), pile([], ['AH']), pile([], []), pile([], ['KH']), pile([], ['2H']), pile([], ['10D', '9S', '8H'])] });
  it('stacks down in alternating colours', () => {
    const a = move(g, { from: 'waste', to: 't0' })!;
    expect(a.tab[0].up).toEqual(['KS', 'QH'].map(c)); expect(a.moves).toBe(1);
    expect(move(g, { from: 'waste', to: 't4' })).toBeNull(); // red on red
    expect(move(a, { from: 't1', to: 't0' })!.tab[1]).toEqual(pile([], ['2D'])); // the card below turns up
  });
  it('moves a run, whole or from a card in the middle', () => {
    expect(move(g, { from: 't6', to: 't1' })!.tab[1].up).toEqual(['JC', '10D', '9S', '8H'].map(c));
    expect(move(g, { from: 't6', index: 1, to: 't1' })).toBeNull(); // 9 on jack
  });
  it('lets only kings on an empty column', () => {
    expect(move(g, { from: 't4', to: 't3' })!.tab[3].up).toEqual([c('KH')]);
    expect(move(g, { from: 'waste', to: 't3' })).toBeNull();
  });
  it('builds suits up from the ace, and back down again', () => {
    expect(move(g, { from: 't5', to: 'found' })).toBeNull();
    const a = move(g, { from: 't2', to: 'found' })!, b = move(a, { from: 't5', to: 'found' })!;
    expect(b.found).toEqual([0, 2, 0, 0]);
    expect(move({ ...b, tab: [pile([], ['3S']), ...b.tab.slice(1)] }, { from: 'f1', to: 't0' })!.found[1]).toBe(1);
    expect(move(g, { from: 't6', index: 0, to: 'found' })).toBeNull(); // only the last card
  });
});

describe('help', () => {
  it('a tap prefers a useful move', () => {
    const g = game({ tab: [pile(['4C'], ['QH']), pile([], ['KS']), pile([], ['KC', 'QD', 'JS']), pile([], ['AS']), pile([], []), pile([], []), pile([], [])] });
    expect(bestMove(g, 't0', 0)).toEqual({ from: 't0', index: 0, to: 't1' });
    expect(bestMove(g, 't3', 0)).toEqual({ from: 't3', index: 0, to: 'found' });
    expect(bestMove(g, 't1', 0)).toBeNull(); // a king alone gains nothing from another empty column
  });
  it('finishes by itself once every card is open', () => {
    let g = game({ found: [12, 13, 13, 11], tab: [pile([], ['KS', 'QD']), pile([], ['KD']), ...Array.from({ length: 5 }, () => pile([], []))] });
    expect(canComplete(g)).toBe(true); expect(isWon(g)).toBe(false);
    while (!isWon(g)) g = autoStep(g)!;
    expect(g.found).toEqual([13, 13, 13, 13]);
    expect(autoStep(g)).toBeNull();
    expect(canComplete(deal(false, rng(2)))).toBe(false);
  });
});

it('keeps all 52 cards through a long random game', () => {
  for (let s = 1; s < 25; s++) {
    let g = deal(s % 2 === 0, rng(s)); const rnd = rng(s + 100);
    for (let i = 0; i < 300; i++) {
      const from = (['waste', 't0', 't1', 't2', 't3', 't4', 't5', 't6', 'f0', 'f1'] as const)[Math.floor(rnd() * 10)], to = (['found', 't0', 't1', 't2', 't3', 't4', 't5', 't6'] as const)[Math.floor(rnd() * 8)];
      g = move(g, { from, to, index: from[0] === 't' ? Math.floor(rnd() * 4) : undefined }) ?? draw(g);
    }
    expect(all(g)).toEqual(Array.from({ length: 52 }, (_, i) => i));
    for (const p of g.tab) { if (p.down.length) expect(p.up.length).toBeGreaterThan(0); p.up.forEach((x, i) => { if (i) { expect(rank(x)).toBe(rank(p.up[i - 1]) - 1); expect(suit(x) % 2).not.toBe(suit(p.up[i - 1]) % 2); } }); }
    expect(fromSaved(JSON.parse(JSON.stringify(g)))).toEqual(g);
  }
  expect(fromSaved({ ...deal(false, rng(1)), stock: [] })).toBeNull();
  expect(fromSaved('x')).toBeNull();
});
