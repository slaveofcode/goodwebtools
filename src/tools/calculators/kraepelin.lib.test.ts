import { describe, it, expect } from 'vitest';
import {
  digitAt, columnDigits, lastDigit, startSession, answer, tick, currentPair, results, interpret,
  remainingMs, KRAEPELIN_PRESETS, PAULI_PRESETS, type SessionConfig,
} from './kraepelin.lib';

const krae = (over: Partial<SessionConfig> = {}): SessionConfig => ({ mode: 'kraepelin', seed: 42, columns: 3, columnSeconds: 15, length: 60, minutes: 0, markerMinutes: 3, ...over });
const pauli = (over: Partial<SessionConfig> = {}): SessionConfig => ({ mode: 'pauli', seed: 7, columns: 0, columnSeconds: 0, length: 0, minutes: 6, markerMinutes: 3, ...over });

describe('digits', () => {
  it('are single digits 0–9, the same for the same seed and different for another', () => {
    const a = Array.from({ length: 500 }, (_, i) => digitAt(1, i));
    expect(a.every(d => Number.isInteger(d) && d >= 0 && d <= 9)).toBe(true);
    expect(Array.from({ length: 500 }, (_, i) => digitAt(1, i))).toEqual(a);
    expect(Array.from({ length: 500 }, (_, i) => digitAt(2, i))).not.toEqual(a);
    expect(new Set(a).size).toBe(10);
  });
  it('gives each column its own digits', () => {
    expect(columnDigits(5, 0, 60)).toHaveLength(60);
    expect(columnDigits(5, 0, 60)).not.toEqual(columnDigits(5, 1, 60));
  });
  it('the answer is the last digit of the sum', () => {
    expect(lastDigit(7, 8)).toBe(5);
    expect(lastDigit(3, 4)).toBe(7);
    expect(lastDigit(0, 0)).toBe(0);
    expect(lastDigit(9, 1)).toBe(0);
  });
});

describe('presets', () => {
  it('has the practice and full Kraepelin, and the Pauli lengths', () => {
    expect(KRAEPELIN_PRESETS.map(p => p.columns)).toEqual([10, 50]);
    expect(KRAEPELIN_PRESETS.every(p => p.columnSeconds === 15)).toBe(true);
    expect(PAULI_PRESETS).toEqual([6, 15, 30, 60]);
  });
});

describe('a Kraepelin session', () => {
  it('scores right and wrong answers in the current column', () => {
    let s = startSession(krae(), 0);
    const [a, b] = currentPair(s);
    s = answer(s, lastDigit(a, b), 1000);
    const [c, d] = currentPair(s);
    s = answer(s, (lastDigit(c, d) + 1) % 10, 2000);
    expect(s.buckets[0]).toEqual({ answered: 2, correct: 1, wrong: 1 });
    expect(s.pos).toBe(2);
  });
  it('moves to the next column when its time is up, and starts at its first pair', () => {
    let s = startSession(krae(), 0);
    s = answer(s, 0, 1000);
    s = tick(s, 15_000);
    expect(s.column).toBe(1);
    expect(s.pos).toBe(0);
    expect(currentPair(s)).toEqual(columnDigits(42, 1, 60).slice(0, 2));
    s = answer(s, 0, 16_000);
    expect(s.buckets.map(b => b.answered)).toEqual([1, 1, 0]);
  });
  it('skips several columns at once if the tab was away, and finishes after the last one', () => {
    let s = startSession(krae(), 0);
    s = tick(s, 31_000);
    expect(s.column).toBe(2);
    expect(remainingMs(s, 31_000)).toBe(14_000);
    s = tick(s, 45_000);
    expect(s.finished).toBe(true);
    const before = s;
    expect(answer(s, 1, 46_000)).toBe(before);
  });
  it('stops at the top of a column instead of running past it', () => {
    let s = startSession(krae({ length: 3 }), 0);
    s = answer(s, 0, 100);
    s = answer(s, 0, 200);
    s = answer(s, 0, 300);
    expect(s.buckets[0].answered).toBe(2);
  });
});

describe('a Pauli session', () => {
  it('runs on one long sheet and counts answers per 3-minute interval', () => {
    let s = startSession(pauli(), 0);
    expect(s.buckets).toHaveLength(2);
    s = answer(s, 0, 60_000);
    s = answer(s, 0, 179_000);
    s = answer(s, 0, 181_000);
    expect(s.buckets.map(b => b.answered)).toEqual([2, 1]);
    expect(s.pos).toBe(3);
    expect(currentPair(s)).toEqual([digitAt(7, 3), digitAt(7, 4)]);
    expect(s.column).toBe(1);
    s = tick(s, 360_000);
    expect(s.finished).toBe(true);
  });
});

describe('results', () => {
  const buckets = (counts: number[], wrong = 0) => counts.map((n, i) => ({ answered: n, correct: n - (i === 0 ? wrong : 0), wrong: i === 0 ? wrong : 0 }));
  it('totals, accuracy and the four indicators', () => {
    const r = results(buckets([10, 12, 14, 16], 2));
    expect(r.answered).toBe(52);
    expect(r.wrong).toBe(2);
    expect(r.correct).toBe(50);
    expect(r.accuracy).toBeCloseTo(96.15, 1);
    expect(r.panker).toBe(13); // average per column
    expect(r.tianker).toBe(2); // errors
    expect(r.janker).toBe(6); // highest − lowest column
    expect(r.hanker).toBe(4); // second-half average − first-half average
  });
  it('is all zeros when nothing was answered', () => {
    const r = results(buckets([0, 0]));
    expect(r.accuracy).toBe(0);
    expect(r.panker).toBe(0);
    expect(r.hanker).toBe(0);
  });
  it('puts the indicators into plain words', () => {
    expect(interpret(results(buckets([10, 10, 11, 11]))).stability).toBe('steady');
    expect(interpret(results(buckets([5, 20, 8, 22]))).stability).toBe('uneven');
    expect(interpret(results(buckets([20, 20, 10, 10]))).endurance).toBe('slowing');
    expect(interpret(results(buckets([10, 10, 20, 20]))).endurance).toBe('improving');
    expect(interpret(results(buckets([10, 10, 10, 10], 8))).accuracy).toBe('low');
    expect(interpret(results(buckets([10, 10, 10, 10]))).accuracy).toBe('high');
  });
});
