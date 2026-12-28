/**
 * A small chess engine: iterative deepening alpha-beta with a transposition
 * table, null move, killers, history and a capture search at the leaves.
 * Scores are in hundredths of a pawn for the side to move.
 */
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, from, inCheck, kind, legalMoves, make, makeNull, moveToUci, promo, pseudoMoves, replay, to, unmake, unmakeNull, type Move, type Position } from './chess.lib';

export const LEVELS = ['beginner', 'easy', 'medium', 'hard', 'expert'] as const;
export type Level = (typeof LEVELS)[number];
/** How deep and how long to think, and how far (in hundredths of a pawn) the choice may be off. */
const SETUP: Record<Level, { depth: number; time: number; slack: number; blunder: number }> = {
  beginner: { depth: 1, time: 300, slack: 120, blunder: 0.3 }, easy: { depth: 2, time: 400, slack: 60, blunder: 0.1 }, medium: { depth: 3, time: 800, slack: 20, blunder: 0 },
  hard: { depth: 6, time: 1200, slack: 0, blunder: 0 }, expert: { depth: 40, time: 3000, slack: 0, blunder: 0 },
};
export interface Request { fen: string; moves: string[]; level?: Level; depth?: number; time?: number; rnd?: () => number }
export interface Thought { move: string; score: number; depth: number; mate: number | null }

const MATE = 30_000, VALUE = [0, 100, 320, 330, 500, 950, 0], PHASE = [0, 0, 1, 1, 2, 4, 0];

// Square values from simple ideas rather than a table: pieces like the centre,
// pawns like to advance, the king hides early and comes out late.
const PST_MID = Array.from({ length: 7 }, () => new Int16Array(128)), PST_END = Array.from({ length: 7 }, () => new Int16Array(128));
for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
  const r = s >> 4, f = s & 15, c = Math.min(r, 7 - r) + Math.min(f, 7 - f), cf = Math.min(f, 7 - f); // c: 0 corner to 6 centre
  PST_MID[PAWN][s] = [0, 0, 2, 6 + cf * 6, 12 + cf * 8, 25 + cf * 6, 60, 0][r] - (r === 1 && cf === 3 ? 16 : 0); PST_END[PAWN][s] = [0, 0, 6, 14, 30, 60, 110, 0][r];
  PST_MID[KNIGHT][s] = c * 9 - 32 - (r === 0 ? 8 : 0); PST_END[KNIGHT][s] = c * 8 - 28;
  PST_MID[BISHOP][s] = c * 5 - 14 - (r === 0 ? 8 : 0); PST_END[BISHOP][s] = c * 4 - 12;
  PST_MID[ROOK][s] = (r === 6 ? 14 : 0) + cf * 2; PST_END[ROOK][s] = r === 6 ? 14 : 4;
  PST_MID[QUEEN][s] = c * 2 - 4 - (r > 1 && r < 5 ? 3 : 0); PST_END[QUEEN][s] = c * 5 - 14;
  PST_MID[KING][s] = (r === 0 ? 0 : -18 * Math.min(r, 4)) + (cf === 0 ? 14 : cf === 1 ? 26 : cf === 2 ? 0 : -6); PST_END[KING][s] = c * 10 - 30;
}

const pawnFiles = [new Int8Array(10), new Int8Array(10)], back = [new Int8Array(10), new Int8Array(10)];
export function evaluate(p: Position): number {
  const b = p.board, mid = [0, 0], end = [0, 0], bishops = [0, 0];
  let phase = 0;
  for (const c of [0, 1]) { pawnFiles[c].fill(0); back[c].fill(9); }
  for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const x = b[s]; if ((x & 7) === PAWN) { const c = x >> 3, f = (s & 15) + 1, r = c ? 7 - (s >> 4) : s >> 4; pawnFiles[c][f]++; if (r < back[c][f]) back[c][f] = r; } }
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const x = b[s];
    if (!x) continue;
    const k = x & 7, c = x >> 3, o = 1 - c, sq = c ? s ^ 0x70 : s, f = (s & 15) + 1, r = sq >> 4;
    mid[c] += VALUE[k] + PST_MID[k][sq]; end[c] += VALUE[k] + PST_END[k][sq]; phase += PHASE[k];
    if (k === PAWN) {
      if (pawnFiles[c][f] > 1) { mid[c] -= 8; end[c] -= 14; }
      if (!pawnFiles[c][f - 1] && !pawnFiles[c][f + 1]) { mid[c] -= 10; end[c] -= 12; }
      // Passed: no enemy pawn ahead on this or the next files.
      if ([f - 1, f, f + 1].every(g => back[o][g] === 9 || 7 - back[o][g] <= r)) { mid[c] += r * r * 2; end[c] += r * r * 5; }
    } else if (k === BISHOP || k === ROOK || k === KNIGHT) {
      if (k === BISHOP) bishops[c]++;
      if (k === ROOK && !pawnFiles[c][f]) mid[c] += pawnFiles[o][f] ? 10 : 20;
      // Room to move.
      if (k !== KNIGHT) { let n = 0; for (const d of k === BISHOP ? [17, 15, -17, -15] : [1, -1, 16, -16]) for (let t = s + d; !(t & 0x88); t += d) { n++; if (b[t]) break; } mid[c] += n * 3; end[c] += n * 3; }
    } else if (k === KING) {
      let shield = 0;
      for (const d of c ? [-15, -16, -17] : [15, 16, 17]) if (!((s + d) & 0x88) && b[s + d] === PAWN + c * 8) shield++;
      mid[c] += shield * 11;
    }
  }
  for (const c of [0, 1]) if (bishops[c] > 1) { mid[c] += 28; end[c] += 40; }
  const ph = Math.min(24, phase), me = p.turn >> 3;
  let score = ((mid[me] - mid[1 - me]) * ph + (end[me] - end[1 - me]) * (24 - ph)) / 24;
  // With no pawns left, drive the losing king to the edge and bring the own king closer.
  if (ph <= 10) { const win = score > 200 ? me : score < -200 ? 1 - me : -1; if (win >= 0) { const a = p.kings[win], z = p.kings[1 - win], rr = z >> 4, ff = z & 15; const push = (6 - Math.min(rr, 7 - rr) - Math.min(ff, 7 - ff)) * 10 + (14 - Math.abs((a >> 4) - rr) - Math.abs((a & 15) - ff)) * 4; score += win === me ? push : -push; } }
  return Math.round(score);
}

class Stop extends Error {}
const SIZE = 1 << 18;
interface Entry { hi: number; lo: number; depth: number; score: number; flag: 0 | 1 | 2; move: Move }

export function think(q: Request): Thought | null {
  const start = replay(q.fen, q.moves);
  if (!start) return null;
  const { pos: p } = start, setup = SETUP[q.level ?? 'expert'], rnd = q.rnd ?? Math.random;
  const maxDepth = q.depth ?? setup.depth, deadline = performance.now() + (q.time ?? setup.time), slack = q.level && q.moves.length < 6 ? Math.max(setup.slack, 15) : setup.slack; // some variety in the opening
  const noisy = q.level !== undefined && slack > 0;
  const root = legalMoves(p);
  if (!root.length) return null;

  // Positions of the game so far, to see repetitions coming.
  const seen: number[] = [], hist = new Int32Array(16 * 128), killers: Move[][] = Array.from({ length: 80 }, () => [0, 0]), table: (Entry | undefined)[] = new Array(SIZE);
  { const r = replay(q.fen, []); if (r) { seen.push(r.pos.lo); for (const u of q.moves) { const m = legalMoves(r.pos).find(x => moveToUci(x) === u)!; make(r.pos, m); seen.push(r.pos.lo); } seen.pop(); } }
  let nodes = 0;
  const tick = () => { if ((++nodes & 1023) === 0 && performance.now() > deadline) throw new Stop(); };

  const order = (moves: Move[], first: Move, ply: number): Move[] => {
    const score = moves.map(m => {
      if (m === first) return 1e9;
      const taken = kind(m) === 1 ? PAWN : p.board[to(m)] & 7;
      if (taken || promo(m)) return 1e7 + VALUE[taken] * 16 + VALUE[promo(m)] - (p.board[from(m)] & 7);
      return m === killers[ply]?.[0] ? 9e6 : m === killers[ply]?.[1] ? 8e6 : hist[p.board[from(m)] * 128 + to(m)];
    });
    return moves.map((m, i) => [m, score[i]]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  };

  function quiet(alpha: number, beta: number, ply: number): number {
    tick();
    const check = ply < 60 && inCheck(p);
    let best = check ? -MATE + ply : evaluate(p);
    if (!check) { if (best >= beta) return best; if (best > alpha) alpha = best; }
    for (const m of order(pseudoMoves(p, !check), 0, 79)) {
      // A capture that cannot reach alpha even with the piece for free is not worth looking at.
      if (!check && !promo(m) && best + VALUE[p.board[to(m)] & 7] + 200 < alpha && kind(m) !== 1) continue;
      if (!make(p, m)) continue;
      const v = -quiet(-beta, -alpha, ply + 1);
      unmake(p);
      if (v > best) { best = v; if (v > alpha) alpha = v; if (v >= beta) break; }
    }
    return best;
  }

  function search(depth: number, alpha: number, beta: number, ply: number, canSkip: boolean): number {
    tick();
    if (p.half >= 100) return legalMoves(p).length || !inCheck(p) ? 0 : -MATE + ply;
    for (let i = seen.length - 2, n = p.half; i >= 0 && n > 0; i -= 2, n -= 2) if (seen[i] === p.lo) return 0;
    const check = inCheck(p);
    if (check) depth++;
    if (depth <= 0 || ply > 70) return quiet(alpha, beta, ply);
    const slot = p.lo & (SIZE - 1), e = table[slot];
    let first = 0;
    if (e && e.lo === p.lo && e.hi === p.hi) {
      first = e.move;
      const v = e.score > MATE - 200 ? e.score - ply : e.score < -MATE + 200 ? e.score + ply : e.score;
      if (e.depth >= depth && (e.flag === 0 || (e.flag === 1 && v >= beta) || (e.flag === 2 && v <= alpha))) return v;
    }
    seen.push(p.lo);
    try {
      // If passing is already good enough, a real move will be too. Not in pawn endings.
      if (canSkip && !check && depth >= 3 && beta < MATE - 200 && hasPieces(p) && evaluate(p) >= beta) {
        makeNull(p);
        let v: number;
        try { v = -search(depth - 3, -beta, -beta + 1, ply + 1, false); } finally { unmakeNull(p); }
        if (v >= beta) return beta;
      }
      let best = -Infinity, move = 0, n = 0;
      const low = alpha;
      for (const m of order(pseudoMoves(p), first, ply)) {
        const calm = !p.board[to(m)] && !promo(m) && kind(m) !== 1;
        if (!make(p, m)) continue;
        n++;
        let v: number;
        try {
          if (n === 1) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
          else {
            const less = calm && !check && depth >= 3 && n > 4 ? 1 : 0; // late quiet moves get a shorter look first
            v = -search(depth - 1 - less, -alpha - 1, -alpha, ply + 1, true);
            if (v > alpha && (less || v < beta)) v = -search(depth - 1, -beta, -alpha, ply + 1, true);
          }
        } finally { unmake(p); }
        if (v > best) { best = v; move = m; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
          if (calm) { const k = killers[ply]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; } hist[p.board[from(m)] * 128 + to(m)] += depth * depth; }
          break;
        }
      }
      if (!n) return check ? -MATE + ply : 0;
      table[slot] = { lo: p.lo, hi: p.hi, depth, move, flag: best >= beta ? 1 : best <= low ? 2 : 0, score: best > MATE - 200 ? best + ply : best < -MATE + 200 ? best - ply : best };
      return best;
    } finally { seen.pop(); }
  }

  let ranked = order(root, 0, 0).map(m => ({ m, v: 0 })), done = 0;
  try {
    for (let depth = 1; depth <= maxDepth; depth++) {
      let alpha = -Infinity;
      const next: typeof ranked = [];
      seen.push(p.lo);
      try {
        for (const { m } of ranked) {
          make(p, m);
          let v: number;
          // Weaker levels need a real score for every move, the others only for the best.
          try {
            if (noisy || alpha === -Infinity) v = -search(depth - 1, -MATE, MATE, 1, true);
            else { v = -search(depth - 1, -alpha - 1, -alpha, 1, true); if (v > alpha) v = -search(depth - 1, -MATE, -alpha, 1, true); else v = Math.min(v, alpha) - 1; }
          } finally { unmake(p); }
          next.push({ m, v });
          if (v > alpha) alpha = v;
          // A better move found before time runs out still counts.
          if (!noisy && v === alpha && done && next.length > 1) ranked = [{ m, v }, ...ranked.filter(x => x.m !== m)];
        }
      } finally { seen.pop(); }
      ranked = next.sort((a, b) => b.v - a.v);
      done = depth;
      if (Math.abs(ranked[0].v) > MATE - 200 || (root.length === 1 && !noisy)) break;
    }
  } catch (e) { if (!(e instanceof Stop)) throw e; }

  let pick = ranked[0];
  if (noisy && pick.v < MATE - 200) {
    const blunder = rnd() < setup.blunder, near = ranked.filter(x => x.v >= pick.v - (blunder ? 400 : slack));
    pick = near[Math.floor(rnd() * near.length)];
  }
  const left = MATE - Math.abs(pick.v);
  return { move: moveToUci(pick.m), score: pick.v, depth: done, mate: left < 200 ? Math.sign(pick.v) * Math.ceil(left / 2) : null };
}

const hasPieces = (p: Position) => { for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const x = p.board[s]; if (x && (x & 8) === p.turn && (x & 7) !== PAWN && (x & 7) !== KING) return true; } return false; };
