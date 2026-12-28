import { describe, it, expect } from 'vitest';
import { LEVELS, PEERS, conflicts, countSolutions, generate, grade, isSolved, nextStep, parseGrid, solve } from './sudoku.lib';

// The well-known example grid from the Wikipedia article on Sudoku, with its published solution.
const WIKI = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const WIKI_SOLVED = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

it('every cell has 20 peers', () => { expect(PEERS.every(p => p.length === 20)).toBe(true); });

describe('solver', () => {
  it('finds the published solution', () => { expect(solve(parseGrid(WIKI))!.join('')).toBe(WIKI_SOLVED); });
  it('counts solutions', () => {
    expect(countSolutions(parseGrid(WIKI), 2)).toBe(1);
    expect(countSolutions(Array(81).fill(0), 5)).toBe(5);
    const bad = parseGrid(WIKI); bad[2] = 5; // a second 5 in the row
    expect(countSolutions(bad, 2)).toBe(0);
    expect(solve(bad)).toBeNull();
    // Swapping 1 and 2 between two rows and columns of a solved grid leaves two answers.
    const two = parseGrid(WIKI_SOLVED);
    for (let a = 0; a < 81; a++) for (let c = a % 9 + 1; c < 9; c++) for (let r = 1; r < 9 - Math.floor(a / 9); r++) {
      const row = Math.floor(a / 9), b = row * 9 + c, d = a + r * 9, e = b + r * 9;
      if (two[a] && two[a] === two[e] && two[b] === two[d] && (Math.floor(row / 3) === Math.floor((row + r) / 3) || Math.floor((a % 9) / 3) === Math.floor(c / 3))) {
        const g = [...two]; g[a] = g[b] = g[d] = g[e] = 0;
        expect(countSolutions(g, 3)).toBe(2);
        return;
      }
    }
    throw new Error('no such rectangle');
  });
  it('knows a finished grid and conflicts', () => {
    expect(isSolved(parseGrid(WIKI_SOLVED))).toBe(true);
    expect(isSolved(parseGrid(WIKI))).toBe(false);
    const g = parseGrid(WIKI); g[2] = 5;
    expect([...conflicts(g)].sort((a, b) => a - b)).toEqual([0, 2]);
    expect(conflicts(parseGrid(WIKI)).size).toBe(0);
  });
});

describe('logic', () => {
  it('grades by the hardest step it needs', () => {
    expect(grade(parseGrid(WIKI))).toBe('singles');
    // A grid published as one of the hardest for people: simple logic is not enough.
    expect(grade(parseGrid('800000000003600000070090200050007000000045700000100030001000068008500010090000400'))).toBe('beyond');
  });
  it('each hint is a correct number for an empty cell, up to the end', () => {
    const g = parseGrid(WIKI), sol = parseGrid(WIKI_SOLVED);
    for (let i = 0; i < 81; i++) {
      const s = nextStep(g);
      if (!s) break;
      expect(g[s.cell]).toBe(0); expect(s.value).toBe(sol[s.cell]);
      g[s.cell] = s.value;
    }
    expect(g.join('')).toBe(WIKI_SOLVED);
    expect(nextStep(g)).toBeNull();
  });
});

describe('generator', () => {
  it.each(LEVELS)('%s puzzles have one solution and the right difficulty', level => {
    for (let s = 1; s <= 6; s++) {
      const { puzzle, solution } = generate(level, rng(s * 7919));
      expect(countSolutions(puzzle, 2)).toBe(1);
      expect(isSolved(solution)).toBe(true);
      expect(puzzle.every((v, i) => v === 0 || v === solution[i])).toBe(true);
      const g = grade(puzzle), n = puzzle.filter(Boolean).length;
      if (level === 'easy') { expect(g).toBe('singles'); expect(n).toBeGreaterThanOrEqual(36); }
      if (level === 'medium') { expect(g).toBe('singles'); expect(n).toBeLessThanOrEqual(33); }
      if (level === 'hard') expect(g).toBe('pairs');
      if (level === 'expert') expect(g).toBe('fish');
    }
  });
});
