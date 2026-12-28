/** Clicks per second from the moments of the clicks. Pure. */

export interface ClickSummary { clicks: number; cps: number; perSecond: number[]; /** Most clicks within any one second. */ peak: number; medianGap: number | null }

/** `times` are milliseconds since the first click, in order; `seconds` is the length of the test. */
export function clickSummary(times: number[], seconds: number): ClickSummary {
  const hits = times.filter(t => t >= 0 && t < seconds * 1000);
  const perSecond = Array.from({ length: seconds }, () => 0);
  for (const t of hits) perSecond[Math.floor(t / 1000)]++;
  let peak = 0;
  for (let i = 0, j = 0; i < hits.length; i++) {
    while (hits[i] - hits[j] >= 1000) j++;
    peak = Math.max(peak, i - j + 1);
  }
  const gaps = hits.slice(1).map((t, i) => t - hits[i]).sort((a, b) => a - b);
  const mid = gaps.length >> 1;
  return { clicks: hits.length, cps: hits.length / seconds, perSecond, peak, medianGap: gaps.length ? (gaps.length % 2 ? gaps[mid] : (gaps[mid - 1] + gaps[mid]) / 2) : null };
}

/** 0 relaxed, 1 usual, 2 fast, 3 very fast, 4 beyond normal clicking. A rough guide, not a standard. */
export const level = (cps: number): 0 | 1 | 2 | 3 | 4 => (cps < 4 ? 0 : cps < 6 ? 1 : cps < 9 ? 2 : cps < 13 ? 3 : 4);
