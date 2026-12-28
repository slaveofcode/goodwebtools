/** Our own chess pieces, drawn as plain shapes on a 100 × 100 square. */
const BASE = 'M22 90h56v-9H22z';
const SHAPES: Record<number, { body: string[]; lines?: string }> = {
  1: { body: [BASE, 'M34 81c0-12 6-18 8-28h16c2 10 8 16 8 28z', 'M50 24a15 15 0 1 1 0 30 15 15 0 0 1 0-30z'] },
  2: { body: [BASE, 'M30 81c0-16 6-22 14-30-6 1-10 5-15 9-3 2-7 0-9-3-2-4 0-7 2-10l14-20 2-14 10 7c18 0 26 16 26 34 0 12-3 19-3 27z'], lines: 'M43 33h.1M58 40c4 8 4 18 2 26' },
  3: { body: [BASE, 'M36 81l4-14h20l4 14z', 'M50 20c12 10 19 20 19 31 0 9-6 16-19 16s-19-7-19-16c0-11 7-21 19-31z', 'M50 8a7 7 0 1 1 0 14 7 7 0 0 1 0-14z'], lines: 'M50 34v20M41 44h18' },
  4: { body: [BASE, 'M32 81l3-40h30l3 40z', 'M26 18h11v9h8v-9h10v9h8v-9h11v18l-8 7H34l-8-7z'], lines: 'M36 52h28' },
  5: { body: [BASE, 'M28 81l4-16h36l4 16z', 'M16 30l16 35h36l16-35-17 14-3-24-14 21-14-21-3 24z', 'M14 21a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM36 9a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM64 9a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM86 21a7 7 0 1 1 0 14 7 7 0 0 1 0-14z'] },
  6: { body: [BASE, 'M30 81l3-15h34l3 15z', 'M50 37c6-10 16-12 24-7 9 6 8 18 1 26l-8 10H33l-8-10c-7-8-8-20 1-26 8-5 18-3 24 7z', 'M45 6h10v8h8v9h-8v14H45V23h-8v-9h8z'], lines: 'M50 42v16' },
};
/** `piece` as in chess.lib: 1 pawn to 6 king, +8 for black. */
export function Piece({ piece, className }: { piece: number; className?: string }) {
  const black = piece > 8, s = SHAPES[piece & 7];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {/* A pale edge keeps black pieces clear of dark squares. */}
      {black && <g fill="none" stroke="#fff" strokeWidth={9} strokeLinejoin="round" opacity={0.75}>{s.body.map(d => <path key={d} d={d} />)}</g>}
      <g fill={black ? '#262626' : '#fff'} stroke="#111" strokeWidth={5} strokeLinejoin="round">{s.body.map(d => <path key={d} d={d} />)}</g>
      {s.lines && <path d={s.lines} fill="none" stroke={black ? '#fff' : '#111'} strokeWidth={5} strokeLinecap="round" />}
    </svg>
  );
}
