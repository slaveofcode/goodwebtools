import { describe, it, expect } from 'vitest';
import { START, applyUci, attacked, fromFen, legalMoves, moveToUci, outcome, perft, pgn, positionKey, replay, san, toFen, uciToMove } from './chess.lib';

/** Published move counts from the Chess Programming Wiki. */
const PERFT: [string, string, number[]][] = [
  ['start', START, [20, 400, 8902, 197281]],
  ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['position 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];
describe('move generator', () => {
  it.each(PERFT)('perft of %s', (_, fen, counts) => { counts.forEach((n, i) => expect(perft(fromFen(fen)!, i + 1)).toBe(n)); }, 60_000);
  it('leaves the position as it was', () => {
    const p = fromFen(PERFT[1][1])!, before = toFen(p), hash = [p.lo, p.hi];
    perft(p, 3);
    expect(toFen(p)).toBe(before); expect([p.lo, p.hi]).toEqual(hash);
  });
});

const uci = (fen: string) => legalMoves(fromFen(fen)!).map(moveToUci).sort();
const play = (...m: string[]) => replay(START, m)!;

describe('FEN', () => {
  it('round-trips', () => { for (const [, fen] of PERFT) expect(toFen(fromFen(fen)!)).toBe(fen); });
  it('rejects nonsense', () => {
    for (const bad of ['', 'x', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN w KQkq - 0 1', 'kk6/8/8/8/8/8/8/K7 w - - 0 1', 'k7/8/8/8/8/8/8/K6R w - - 0', '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 'P3k3/8/8/8/8/8/8/4K3 w - - 0 1']) expect(fromFen(bad), bad).toBeNull();
  });
  it('drops castling rights that the pieces do not allow', () => { expect(toFen(fromFen('4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1')!)).toBe('4k3/8/8/8/8/8/8/4K2R w K - 0 1'); });
});

describe('special moves', () => {
  it('castling: not out of, through or into check', () => {
    expect(uci('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual(expect.arrayContaining(['e1g1', 'e1c1']));
    const through = uci('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(through).not.toContain('e1g1'); expect(through).toContain('e1c1');
    expect(uci('4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1').filter(m => m === 'e1g1' || m === 'e1c1')).toEqual([]);
    // An attacked b1 does not stop castling long.
    expect(uci('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).toContain('e1c1');
    expect(toFen(replay('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', ['e1g1'])!.pos)).toBe('4k3/8/8/8/8/8/8/R4RK1 b - - 1 1');
  });
  it('en passant only right away, and not when it opens the king', () => {
    expect(play('e2e4', 'a7a6', 'e4e5', 'd7d5').pos.ep).toBeGreaterThanOrEqual(0);
    expect(uci(toFen(play('e2e4', 'a7a6', 'e4e5', 'd7d5').pos))).toContain('e5d6');
    expect(uci(toFen(play('e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6').pos))).not.toContain('e5d6');
    expect(uci('8/8/8/K2pP2r/8/8/8/4k3 w - d6 0 1')).not.toContain('e5d6');
  });
  it('promotes to four pieces', () => { expect(uci('4k3/P7/8/8/8/8/8/4K3 w - - 0 1').filter(m => m.startsWith('a7'))).toEqual(['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r']); });
});

describe('end of the game', () => {
  const end = (fen: string) => outcome(fromFen(fen)!, []);
  it('mate, stalemate, bare pieces', () => {
    const fools = play('f2f3', 'e7e5', 'g2g4', 'd8h4');
    expect(outcome(fools.pos, fools.keys)).toEqual({ winner: 'b', reason: 'mate' });
    expect(end('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual({ winner: null, reason: 'stalemate' });
    expect(end('8/8/4k3/8/8/3K4/8/8 w - - 0 1')).toEqual({ winner: null, reason: 'material' });
    expect(end('8/8/4k3/8/8/3KN3/8/8 w - - 0 1')?.reason).toBe('material');
    expect(end('8/8/4kb2/8/8/3K2B1/8/8 w - - 0 1')?.reason).toBe('material'); // f6 and g3: both dark
    expect(end('8/8/4k1b1/8/8/3K2B1/8/8 w - - 0 1')).toBeNull(); // different colours: mate is possible
    expect(end('8/8/4kn2/8/8/3KN3/8/8 w - - 0 1')).toBeNull();
    expect(end('8/8/4kp2/8/8/3K4/8/8 w - - 0 1')).toBeNull();
  });
  it('threefold repetition and fifty moves', () => {
    const back = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const two = play(...back), three = play(...back, ...back);
    expect(outcome(two.pos, two.keys)).toBeNull();
    expect(outcome(three.pos, three.keys)).toEqual({ winner: null, reason: 'repetition' });
    expect(end('4k3/8/8/8/8/8/8/R3K3 w - - 99 80')).toBeNull();
    expect(end('4k3/8/8/8/8/8/8/R3K3 w - - 100 80')?.reason).toBe('fifty');
    // Mate on the last move counts before the fifty-move rule.
    expect(end('R5k1/5ppp/8/8/8/8/8/4K3 b - - 100 80')?.reason).toBe('mate');
  });
  it('en passant only changes the position when it can be played', () => {
    expect(positionKey(play('e2e4').pos)).toBe(positionKey(fromFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')!));
    const p = play('e2e4', 'a7a6', 'e4e5', 'd7d5').pos;
    expect(positionKey(p)).not.toBe(positionKey(fromFen(toFen(p).replace(' d6 ', ' - '))!));
  });
});

describe('notation', () => {
  const s = (fen: string, m: string) => { const p = fromFen(fen)!; return san(p, uciToMove(p, m)!); };
  it('writes standard moves', () => {
    expect(s(START, 'g1f3')).toBe('Nf3');
    expect(s('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'e1c1')).toBe('O-O-O');
    expect(s('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7a8q')).toBe('a8=Q+');
    expect(s('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8')).toBe('Ra8#');
    expect(s('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5')).toBe('exd5');
  });
  it('tells two equal pieces apart', () => {
    expect(s('4k3/8/8/8/8/8/8/R3K2R w - - 0 1', 'a1d1')).toBe('Rd1'); // the king blocks the other rook
    expect(s('4k3/8/8/8/8/2N3N1/8/4K3 w - - 0 1', 'c3e2')).toBe('Nce2');
    expect(s('4k3/8/8/2N5/8/2N5/8/4K3 w - - 0 1', 'c3e4')).toBe('N3e4');
    expect(s('4k3/8/8/8/2N3N1/8/8/2N1K3 w - - 0 1', 'c4e3')).toBe('Nce3');
  });
  it('writes a PGN', () => {
    expect(pgn(['f3', 'e5', 'g4', 'Qh4#'], '0-1', { date: '2027.08.17' })).toBe('[Event "?"]\n[Site "?"]\n[Date "2027.08.17"]\n[Round "?"]\n[White "?"]\n[Black "?"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1\n');
  });
  it('refuses illegal moves', () => {
    expect(uciToMove(fromFen(START)!, 'e2e5')).toBeNull();
    expect(replay(START, ['e2e4', 'e2e4'])).toBeNull();
    expect(applyUci(fromFen(START)!, 'e2e4')).toBe(true);
  });
  it('knows attacked squares', () => { const p = fromFen(START)!; expect(attacked(p, 0x25, 0)).toBe(true); expect(attacked(p, 0x35, 0)).toBe(false); });
});
