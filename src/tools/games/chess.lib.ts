/**
 * Chess rules: legal moves with castling, en passant and promotion, the ways a
 * game ends, FEN, SAN and PGN. The board is 0x88: square = rank * 16 + file,
 * a1 = 0. Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king, +8 for black.
 */
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
export type Side = 0 | 8;
/** from | to << 7 | promotion << 14 | kind << 17 (1 en passant, 2 castling, 4 two squares). */
export type Move = number;
export interface Position {
  board: Int8Array; turn: Side; castle: number; ep: number; half: number; full: number; kings: [number, number];
  lo: number; hi: number; undo: number[];
}
export const from = (m: Move) => m & 127, to = (m: Move) => (m >> 7) & 127, promo = (m: Move) => (m >> 14) & 7, kind = (m: Move) => m >> 17;

const LETTERS = ' pnbrqk';
const N_STEPS = [33, 31, 18, 14, -33, -31, -18, -14], K_STEPS = [1, -1, 16, -16, 17, 15, -17, -15], DIAG = [17, 15, -17, -15], LINE = [1, -1, 16, -16];
const STEPS = [[], [], N_STEPS, DIAG, LINE, K_STEPS, K_STEPS];
export const squareName = (s: number) => 'abcdefgh'[s & 15] + ((s >> 4) + 1);
export const parseSquare = (t: string) => (/^[a-h][1-8]$/.test(t) ? (Number(t[1]) - 1) * 16 + t.charCodeAt(0) - 97 : -1);
/** Castling rights lost when something moves from or to a square. */
const KEEP = new Int8Array(128).fill(15);
KEEP[0] = 13; KEEP[7] = 14; KEEP[4] = 12; KEEP[0x70] = 7; KEEP[0x77] = 11; KEEP[0x74] = 3;

// Random keys for position hashes, always the same so tests and workers agree.
let seed = 0x2545f491;
const rnd32 = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const Z = Array.from({ length: 2 }, () => ({ piece: Int32Array.from({ length: 16 * 128 }, rnd32), castle: Int32Array.from({ length: 16 }, rnd32), ep: Int32Array.from({ length: 128 }, rnd32), turn: rnd32() }));
const flip = (p: Position, piece: number, sq: number) => { const i = piece * 128 + sq; p.lo ^= Z[0].piece[i]; p.hi ^= Z[1].piece[i]; };
const flipState = (p: Position) => { p.lo ^= Z[0].castle[p.castle] ^ (p.ep >= 0 ? Z[0].ep[p.ep] : 0); p.hi ^= Z[1].castle[p.castle] ^ (p.ep >= 0 ? Z[1].ep[p.ep] : 0); };

export function fromFen(fen: string): Position | null {
  const f = fen.trim().split(/\s+/);
  if (f.length !== 6 || !/^[wb]$/.test(f[1]) || !/^(-|K?Q?k?q?)$/.test(f[2]) || !/^(-|[a-h][36])$/.test(f[3]) || !/^\d{1,3}$/.test(f[4]) || !/^\d{1,4}$/.test(f[5])) return null;
  const rows = f[0].split('/');
  if (rows.length !== 8) return null;
  const p: Position = { board: new Int8Array(128), turn: f[1] === 'w' ? 0 : 8, castle: 0, ep: -1, half: Number(f[4]), full: Math.max(1, Number(f[5])), kings: [-1, -1], lo: 0, hi: 0, undo: [] };
  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (/[1-8]/.test(ch)) { c += Number(ch); continue; }
      const k = LETTERS.indexOf(ch.toLowerCase());
      if (k < 1 || c > 7 || (k === PAWN && (r === 0 || r === 7))) return null;
      const sq = (7 - r) * 16 + c++, piece = k + (ch === ch.toLowerCase() ? 8 : 0);
      if (k === KING) { if (p.kings[piece >> 3] >= 0) return null; p.kings[piece >> 3] = sq; }
      p.board[sq] = piece; flip(p, piece, sq);
    }
    if (c !== 8) return null;
  }
  if (p.kings[0] < 0 || p.kings[1] < 0 || attacked(p, p.kings[p.turn ? 0 : 1], p.turn)) return null;
  const has = (sq: number, piece: number) => p.board[sq] === piece;
  if (f[2].includes('K') && has(4, 6) && has(7, 4)) p.castle |= 1;
  if (f[2].includes('Q') && has(4, 6) && has(0, 4)) p.castle |= 2;
  if (f[2].includes('k') && has(0x74, 14) && has(0x77, 12)) p.castle |= 4;
  if (f[2].includes('q') && has(0x74, 14) && has(0x70, 12)) p.castle |= 8;
  const ep = parseSquare(f[3]);
  if (ep >= 0 && ep >> 4 === (p.turn ? 2 : 5) && !p.board[ep] && has(ep + (p.turn ? 16 : -16), p.turn ? 1 : 9)) p.ep = ep;
  flipState(p);
  if (p.turn) { p.lo ^= Z[0].turn; p.hi ^= Z[1].turn; }
  return p;
}
const placement = (p: Position) => {
  let s = '';
  for (let r = 7; r >= 0; r--) {
    let gap = 0;
    for (let c = 0; c < 8; c++) { const x = p.board[r * 16 + c]; if (!x) { gap++; continue; } if (gap) { s += gap; gap = 0; } const l = LETTERS[x & 7]; s += x & 8 ? l : l.toUpperCase(); }
    if (gap) s += gap;
    if (r) s += '/';
  }
  return s;
};
const rights = (p: Position) => ['K', 'Q', 'k', 'q'].filter((_, i) => p.castle & (1 << i)).join('') || '-';
export const toFen = (p: Position) => `${placement(p)} ${p.turn ? 'b' : 'w'} ${rights(p)} ${p.ep < 0 ? '-' : squareName(p.ep)} ${p.half} ${p.full}`;
/** What must be the same for a repetition: en passant counts only if it can really be played. */
export function positionKey(p: Position): string {
  const ep = p.ep >= 0 && legalMoves(p).some(m => kind(m) === 1);
  return `${placement(p)} ${p.turn} ${rights(p)} ${ep ? p.ep : '-'}`;
}

export function attacked(p: Position, sq: number, by: Side): boolean {
  const b = p.board, back = by ? 16 : -16;
  for (const d of [back + 1, back - 1]) { const s = sq + d; if (!(s & 0x88) && b[s] === PAWN + by) return true; }
  for (const d of N_STEPS) { const s = sq + d; if (!(s & 0x88) && b[s] === KNIGHT + by) return true; }
  for (let i = 0; i < 8; i++) {
    const d = K_STEPS[i], slider = i < 4 ? ROOK : BISHOP;
    for (let s = sq + d, near = true; !(s & 0x88); s += d, near = false) {
      const x = b[s];
      if (!x) continue;
      if ((x & 8) === by && ((x & 7) === slider || (x & 7) === QUEEN || (near && (x & 7) === KING))) return true;
      break;
    }
  }
  return false;
}
export const inCheck = (p: Position) => attacked(p, p.kings[p.turn >> 3], p.turn ? 0 : 8);

/** Moves that may still leave the own king in check. */
export function pseudoMoves(p: Position, capturesOnly = false): Move[] {
  const out: Move[] = [], b = p.board, me = p.turn, up = me ? -16 : 16;
  for (let s = 0; s < 128; s++) {
    if (s & 0x88) { s += 7; continue; }
    const x = b[s];
    if (!x || (x & 8) !== me) continue;
    const k = x & 7;
    if (k === PAWN) {
      const last = me ? 0 : 7;
      const add = (t: number, e = 0) => { if (t >> 4 === last) for (let q = QUEEN; q >= KNIGHT; q--) out.push(s | (t << 7) | (q << 14)); else out.push(s | (t << 7) | (e << 17)); };
      const one = s + up;
      if (!b[one] && (!capturesOnly || one >> 4 === last)) { add(one); if (s >> 4 === (me ? 6 : 1) && !b[one + up]) out.push(s | ((one + up) << 7) | (4 << 17)); }
      for (const t of [one - 1, one + 1]) if (!(t & 0x88)) { if (b[t] && (b[t] & 8) !== me) add(t); else if (t === p.ep) add(t, 1); }
      continue;
    }
    for (const d of STEPS[k]) for (let t = s + d; !(t & 0x88); t += d) {
      const y = b[t];
      if (y ? (y & 8) !== me : !capturesOnly) out.push(s | (t << 7));
      if (y || k === KNIGHT || k === KING) break;
    }
    if (k === KING && !capturesOnly) {
      const foe: Side = me ? 0 : 8, short = me ? 4 : 1, long = me ? 8 : 2;
      if (p.castle & short && !b[s + 1] && !b[s + 2] && !attacked(p, s, foe) && !attacked(p, s + 1, foe)) out.push(s | ((s + 2) << 7) | (2 << 17));
      if (p.castle & long && !b[s - 1] && !b[s - 2] && !b[s - 3] && !attacked(p, s, foe) && !attacked(p, s - 1, foe)) out.push(s | ((s - 2) << 7) | (2 << 17));
    }
  }
  return out;
}

const put = (p: Position, piece: number, sq: number) => { p.board[sq] = piece; flip(p, piece, sq); };
const lift = (p: Position, sq: number) => { const x = p.board[sq]; p.board[sq] = 0; flip(p, x, sq); return x; };
/** Play a move; false (and nothing changed) when it leaves the own king in check. */
export function make(p: Position, m: Move): boolean {
  const s = from(m), t = to(m), k = kind(m), me = p.turn;
  const { lo, hi } = p;
  flipState(p);
  const victim = k === 1 ? t + (me ? 16 : -16) : t, taken = p.board[victim] ? lift(p, victim) : 0, piece = lift(p, s);
  put(p, promo(m) ? promo(m) + me : piece, t);
  if ((piece & 7) === KING) p.kings[me >> 3] = t;
  if (k === 2) put(p, lift(p, t > s ? s + 3 : s - 4), t > s ? s + 1 : s - 1);
  p.undo.push(m, taken, p.castle, p.ep, p.half, lo, hi);
  p.castle &= KEEP[s] & KEEP[t];
  p.ep = k === 4 ? (s + t) / 2 : -1;
  p.half = taken || (piece & 7) === PAWN ? 0 : p.half + 1;
  if (me) p.full++;
  p.turn = me ? 0 : 8;
  flipState(p);
  p.lo ^= Z[0].turn; p.hi ^= Z[1].turn;
  if (attacked(p, p.kings[me >> 3], p.turn)) { unmake(p); return false; }
  return true;
}
export function unmake(p: Position): void {
  const u = p.undo, hi = u.pop()!, lo = u.pop()!;
  p.half = u.pop()!; p.ep = u.pop()!; p.castle = u.pop()!;
  const taken = u.pop()!, m = u.pop()!, s = from(m), t = to(m), k = kind(m), me: Side = p.turn ? 0 : 8, b = p.board;
  p.turn = me;
  if (me) p.full--;
  b[s] = promo(m) ? PAWN + me : b[t];
  b[t] = 0;
  if (k === 1) b[t + (me ? 16 : -16)] = taken; else b[t] = taken;
  if (k === 2) { const [r, q] = t > s ? [s + 3, s + 1] : [s - 4, s - 1]; b[r] = b[q]; b[q] = 0; }
  if ((b[s] & 7) === KING) p.kings[me >> 3] = s;
  p.lo = lo; p.hi = hi;
}
/** Skip a turn (for the search only). */
export function makeNull(p: Position) { p.undo.push(p.ep, p.lo, p.hi); flipState(p); p.ep = -1; flipState(p); p.turn = p.turn ? 0 : 8; p.lo ^= Z[0].turn; p.hi ^= Z[1].turn; }
export function unmakeNull(p: Position) { p.hi = p.undo.pop()!; p.lo = p.undo.pop()!; p.ep = p.undo.pop()!; p.turn = p.turn ? 0 : 8; }

export const legalMoves = (p: Position): Move[] => pseudoMoves(p).filter(m => { if (!make(p, m)) return false; unmake(p); return true; });
export function perft(p: Position, depth: number): number {
  let n = 0;
  for (const m of pseudoMoves(p)) if (make(p, m)) { n += depth > 1 ? perft(p, depth - 1) : 1; unmake(p); }
  return n;
}

// ---------------------------------------------------------------- text
export const moveToUci = (m: Move) => squareName(from(m)) + squareName(to(m)) + (promo(m) ? LETTERS[promo(m)] : '');
export const uciToMove = (p: Position, u: string): Move | null => legalMoves(p).find(m => moveToUci(m) === u) ?? null;
export function applyUci(p: Position, u: string): boolean { const m = uciToMove(p, u); return m !== null && make(p, m); }

export function san(p: Position, m: Move): string {
  const s = from(m), t = to(m), k = p.board[s] & 7;
  let out: string;
  if (kind(m) === 2) out = t > s ? 'O-O' : 'O-O-O';
  else {
    const takes = p.board[t] || kind(m) === 1 ? 'x' : '';
    if (k === PAWN) out = (takes ? squareName(s)[0] + takes : '') + squareName(t) + (promo(m) ? `=${LETTERS[promo(m)].toUpperCase()}` : '');
    else {
      const twins = legalMoves(p).filter(x => to(x) === t && from(x) !== s && p.board[from(x)] === p.board[s]).map(from);
      const who = !twins.length ? '' : twins.every(x => (x & 15) !== (s & 15)) ? squareName(s)[0] : twins.every(x => x >> 4 !== s >> 4) ? squareName(s)[1] : squareName(s);
      out = LETTERS[k].toUpperCase() + who + takes + squareName(t);
    }
  }
  make(p, m);
  if (inCheck(p)) out += legalMoves(p).length ? '+' : '#';
  unmake(p);
  return out;
}
export function pgn(sans: string[], result: string, { date }: { date: string }): string {
  const tags = [['Event', '?'], ['Site', '?'], ['Date', date], ['Round', '?'], ['White', '?'], ['Black', '?'], ['Result', result]].map(([k, v]) => `[${k} "${v}"]`).join('\n');
  const words = [...sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}. ${s}`)), result].join(' ');
  return `${tags}\n\n${words.replace(/(.{1,79})(\s|$)/g, '$1\n')}`;
}

// ---------------------------------------------------------------- game
export type End = 'mate' | 'stalemate' | 'material' | 'repetition' | 'fifty';
/** No series of moves can give mate: bare kings, one minor piece, or bishops all on one colour. */
function deadPosition(p: Position): boolean {
  let knights = 0; const colours = new Set<number>();
  for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
    const k = p.board[s] & 7;
    if (k === PAWN || k === ROOK || k === QUEEN) return false;
    if (k === KNIGHT) knights++;
    if (k === BISHOP) colours.add(((s >> 4) + s) & 1);
  }
  return knights ? knights === 1 && !colours.size : colours.size < 2;
}
/** `keys` holds the position keys so far, the current one included. */
export function outcome(p: Position, keys: string[]): { winner: 'w' | 'b' | null; reason: End } | null {
  if (!legalMoves(p).length) return inCheck(p) ? { winner: p.turn ? 'w' : 'b', reason: 'mate' } : { winner: null, reason: 'stalemate' };
  if (deadPosition(p)) return { winner: null, reason: 'material' };
  if (keys.length && keys.filter(k => k === keys[keys.length - 1]).length >= 3) return { winner: null, reason: 'repetition' };
  return p.half >= 100 ? { winner: null, reason: 'fifty' } : null;
}
/** Play a list of moves from a position; null when one of them is not legal. */
export function replay(fen: string, moves: string[]): { pos: Position; keys: string[]; sans: string[] } | null {
  const pos = fromFen(fen);
  if (!pos) return null;
  const keys = [positionKey(pos)], sans: string[] = [];
  for (const u of moves) { const m = uciToMove(pos, u); if (m === null) return null; sans.push(san(pos, m)); make(pos, m); keys.push(positionKey(pos)); }
  return { pos, keys, sans };
}
