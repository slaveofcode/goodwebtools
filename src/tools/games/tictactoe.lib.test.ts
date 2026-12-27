import { describe, it, expect } from 'vitest';
import { bestMoves, chooseMove, empty, free, play, result, type Cells, type Mark } from './tictactoe.lib';

const board = (s: string): Cells => [...s].map(c => (c === '.' ? null : (c as Mark)));

it('finds the winner and the line', () => {
  expect(result(board('XXXOO....'))).toEqual({ winner: 'X', line: [0, 1, 2] });
  expect(result(board('O.XXOX..O'))).toEqual({ winner: 'O', line: [0, 4, 8] });
  expect(result(board('XOXXOOOXX'))).toEqual({ winner: 'draw', line: [] });
  expect(result(empty())).toBeNull();
});

it('counts all 255,168 possible games: 131,184 for X, 77,904 for O, 46,080 draws', () => {
  const n = { X: 0, O: 0, draw: 0 };
  const go = (b: Cells, who: Mark) => { const r = result(b); if (r) { n[r.winner]++; return; } for (const i of free(b)) go(play(b, i, who), who === 'X' ? 'O' : 'X'); };
  go(empty(), 'X');
  expect(n).toEqual({ X: 131184, O: 77904, draw: 46080 });
});

describe('computer', () => {
  it('wins at once, blocks, and answers a corner with the centre', () => {
    expect(bestMoves(board('XX.OO....'), 'X')).toEqual([2]);
    expect(bestMoves(board('XX.O.....'), 'O')).toEqual([2]);
    expect(bestMoves(board('X........'), 'O')).toEqual([4]);
    expect(bestMoves(empty(), 'X')).toHaveLength(9); // all lead to a draw
  });
  it.each(['X', 'O'] as const)('hard never loses as %s against any play', me => {
    const go = (b: Cells, who: Mark) => {
      const r = result(b);
      if (r) { expect(r.winner === me || r.winner === 'draw').toBe(true); return; }
      const next = who === 'X' ? 'O' : 'X';
      for (const i of who === me ? bestMoves(b, me) : free(b)) go(play(b, i, who), next);
    };
    go(empty(), 'X');
  });
  it('medium takes a win and blocks, easy only plays legal squares', () => {
    for (let k = 0; k < 20; k++) {
      const rnd = () => k / 20;
      expect(chooseMove(board('XX.OO....'), 'O', 'medium', rnd)).toBe(5);
      expect(chooseMove(board('XX.O.....'), 'O', 'medium', rnd)).toBe(2);
      expect(free(board('XX.OO....'))).toContain(chooseMove(board('XX.OO....'), 'O', 'easy', rnd));
      expect(bestMoves(board('X........'), 'O')).toContain(chooseMove(board('X........'), 'O', 'hard', rnd));
    }
    expect(chooseMove(board('XOXXOOOXX'), 'X', 'hard')).toBe(-1);
  });
});
