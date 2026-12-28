import { describe, it, expect } from 'vitest';
import { START, fromFen, legalMoves, moveToUci, outcome, positionKey, make, replay } from './chess.lib';
import { LEVELS, evaluate, think } from './chess-engine.lib';

const best = (fen: string, depth: number, moves: string[] = []) => think({ fen, moves, depth, time: 20_000 })!;

describe('search', () => {
  it('mates in one and in two', () => {
    expect(best('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 2).move).toBe('a1a8');
    // Back rank: Qd8+ Rxd8 Rxd8#.
    const two = best('2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', 4);
    expect(two.move).toBe('d2d8'); expect(two.mate).toBe(2);
  });
  it('wins a loose piece and does not take a protected one', () => {
    expect(best('4k3/8/8/3q4/8/8/3R4/3RK3 w - - 0 1', 3).move).toBe('d2d5');
    expect(best('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', 3).move).not.toBe('d2d6');
  });
  it('underpromotes only when that wins', () => {
    expect(best('8/P6k/8/8/8/8/8/K7 w - - 0 1', 3).move).toBe('a7a8q');
    // The knight gives check and attacks the queen at the same time.
    expect(best('8/3q1P1k/8/8/8/8/P7/K7 w - - 0 1', 4).move).toBe('f7f8n');
  });
  it('does not give stalemate when winning, and takes a draw when losing', () => {
    const r = best('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', 3);
    const after = replay('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1', [r.move])!;
    expect(outcome(after.pos, after.keys)?.reason).not.toBe('stalemate');
    // Two rooks are about to mate, but the queen can give check for ever.
    const draw = best('6k1/6p1/8/7Q/8/8/rr6/7K w - - 0 1', 6);
    expect(draw.score).toBe(0);
  });
  it('gives nothing back when the game is over', () => { expect(think({ fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', moves: [], depth: 3, time: 1000 })).toBeNull(); });
  it('scores the same from both sides', () => {
    expect(evaluate(fromFen(START)!)).toBe(0);
    const w = evaluate(fromFen('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1')!), b = evaluate(fromFen('r3k2r/pppbbppp/2n2q1P/1P2p3/3pn3/BN2PNP1/P1PPQPB1/R3K2R b KQkq - 0 1')!);
    expect(w).toBe(b);
  });
});

describe('levels', () => {
  const rng = (s: number) => () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  function game(white: (typeof LEVELS)[number], black: (typeof LEVELS)[number], seed: number) {
    const pos = fromFen(START)!, keys = [positionKey(pos)], moves: string[] = [], rnd = rng(seed);
    for (let i = 0; i < 240; i++) {
      const end = outcome(pos, keys);
      if (end) return end.winner;
      const r = think({ fen: START, moves, level: pos.turn ? black : white, rnd, time: 60 })!;
      const m = legalMoves(pos).find(x => moveToUci(x) === r.move);
      expect(m).toBeDefined();
      make(pos, m!); keys.push(positionKey(pos)); moves.push(r.move);
    }
    return null;
  }
  it('medium beats beginner from both sides', () => {
    expect(game('medium', 'beginner', 1)).toBe('w');
    expect(game('beginner', 'medium', 2)).toBe('b');
  }, 60_000);
  it('a time limit is kept', () => {
    const t = performance.now();
    think({ fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', moves: [], depth: 60, time: 300 });
    expect(performance.now() - t).toBeLessThan(900);
  });
});
