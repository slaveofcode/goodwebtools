/** Rules and sums of the reaction test. Pure. */

export const ROUNDS = 5;

/** Unpredictable pause before the signal; `r` is a random number from 0 up to 1. */
export const delayMs = (r: number): number => Math.round(1500 + r * 3500);

export function median(list: number[]): number | null {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Nobody reacts within 100 ms, the limit athletics uses for false starts too. */
export const judge = (ms: number): 'early' | 'ok' | 'late' => (ms < 100 ? 'early' : ms >= 3000 ? 'late' : 'ok');

/** The median ignores one bad round; `spread` is the median distance from it. */
export function reactionStats(times: number[]) {
  const mid = median(times);
  if (mid === null) return null;
  return { median: mid, best: Math.min(...times), worst: Math.max(...times), spread: median(times.map(t => Math.abs(t - mid)))! };
}
