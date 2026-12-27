import { describe, it, expect } from 'vitest';
import { delayMs, median, judge, reactionStats, ROUNDS } from './reaction.lib';

describe('reaction', () => {
  it('waits 1.5 to 5 seconds', () => {
    expect(delayMs(0)).toBe(1500);
    expect(delayMs(0.5)).toBe(3250);
    expect(delayMs(0.999999)).toBeLessThanOrEqual(5000);
  });
  it('median of odd, even and empty lists', () => {
    expect(median([300, 200, 250])).toBe(250);
    expect(median([1, 2, 3, 10])).toBe(2.5);
    expect(median([])).toBeNull();
  });
  it('rejects guesses and naps', () => {
    expect([-5, 0, 79, 99].map(judge)).toEqual(['early', 'early', 'early', 'early']);
    expect([100, 215, 2999].map(judge)).toEqual(['ok', 'ok', 'ok']);
    expect(judge(3000)).toBe('late');
  });
  it('sums up five rounds', () => {
    expect(ROUNDS).toBe(5);
    expect(reactionStats([210, 260, 230, 900, 240])).toEqual({ median: 240, best: 210, worst: 900, spread: 20 });
    expect(reactionStats([])).toBeNull();
  });
});
