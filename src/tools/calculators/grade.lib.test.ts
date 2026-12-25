import { describe, it, expect } from 'vitest';
import { analyse, neededFor, letterFor, parseNum, scaleWeights, validateScale, LETTER_SCALES, COMPONENT_PRESETS, type Component } from './grade.lib';

const c = (name: string, weight: number, score: number | null, max = 100): Component => ({ name, weight, score, max });

describe('parseNum', () => {
  it('reads comma and dot decimals, blank is null, junk is NaN', () => {
    expect(parseNum('87,5')).toBe(87.5);
    expect(parseNum(' 87.5 ')).toBe(87.5);
    expect(parseNum('')).toBeNull();
    expect(parseNum('abc')).toBeNaN();
    expect(parseNum('1,2,3')).toBeNaN();
  });
});

describe('analyse', () => {
  it('current grade covers only what is graded; the final waits for everything', () => {
    const r = analyse([c('Tugas', 30, 80), c('UTS', 30, 70), c('UAS', 40, null)]);
    expect(r.current).toBeCloseTo(75, 10);
    expect(r.final).toBeNull();
    expect(r.totalWeight).toBe(100);
    expect(r.remainingWeight).toBe(40);
    expect(r.best).toBeCloseTo(85, 10); // 24 + 21 + 40
    expect(r.worst).toBeCloseTo(45, 10);
  });
  it('final grade once everything is graded, with other maximums', () => {
    const r = analyse([c('Quiz', 20, 8, 10), c('Midterm', 30, 45, 60), c('Final', 50, 90)]);
    expect(r.final).toBeCloseTo(16 + 22.5 + 45, 10);
  });
  it('weights that do not total 100 are scaled by their total', () => {
    const r = analyse([c('A', 40, 80), c('B', 40, 60)]);
    expect(r.totalWeight).toBe(80);
    expect(r.weightsOk).toBe(false);
    expect(r.final).toBeCloseTo(70, 10);
  });
  it('accepts weights that only miss 100 by floating point', () => {
    expect(analyse([c('A', 33.3, 1), c('B', 33.3, 1), c('C', 33.4, 1)]).weightsOk).toBe(true);
  });
  it('leaves broken rows out and names them', () => {
    const r = analyse([c('ok', 50, 80), c('bad max', 50, 80, 0), c('bad weight', -5, 80), c('nan', 10, NaN)]);
    expect(r.invalid).toEqual([1, 2, 3]);
    expect(r.final).toBeCloseTo(80, 10);
  });
  it('nothing usable gives nulls, not NaN', () => {
    const r = analyse([]);
    expect([r.current, r.final, r.best, r.worst]).toEqual([null, null, null, null]);
  });
});

describe('neededFor', () => {
  const rows = [c('Tugas', 30, 80), c('UTS', 30, 70), c('UAS', 40, null)];
  it('what the final exam must score', () => {
    const n = neededFor(rows, 80); // 45 earned → 35 of 40
    expect(n.status).toBe('possible');
    expect(n.percent).toBeCloseTo(87.5, 10);
  });
  it('impossible above 100, secured at or below 0', () => {
    expect(neededFor(rows, 90).status).toBe('impossible');
    expect(neededFor(rows, 85).status).toBe('possible'); // exactly 100 needed
    expect(neededFor(rows, 45).status).toBe('secured');
    expect(neededFor(rows, 46).status).toBe('possible');
  });
  it('done when there is nothing left to grade', () => {
    const all = [c('A', 100, 70)];
    expect(neededFor(all, 70).status).toBe('reached');
    expect(neededFor(all, 71).status).toBe('missed');
    expect(neededFor([], 71).status).toBe('empty');
  });
  it('scoring exactly the needed (rounded up) percentage reaches the target', () => {
    for (let t = 46; t <= 85; t++) {
      const n = neededFor(rows, t);
      const pct = n.rounded!;
      expect(pct - n.percent!).toBeLessThan(0.0101);
      expect(analyse([rows[0], rows[1], c('UAS', 40, pct)]).final!).toBeGreaterThanOrEqual(t - 1e-9);
    }
  });
  it('works with weights that do not total 100', () => {
    const n = neededFor([c('A', 40, 80), c('B', 40, null)], 85);
    expect(n.percent).toBeCloseTo(90, 10);
  });
});

describe('letters', () => {
  it('picks the highest band reached, after rounding to two decimals', () => {
    const s = LETTER_SCALES.find(x => x.id === 'id-ab')!.bands;
    expect(letterFor(80, s)).toBe('A');
    expect(letterFor(79.994, s)).toBe('AB');
    expect(letterFor(79.996, s)).toBe('A');
    expect(letterFor(0, s)).toBe('E');
  });
  it('every preset is valid and covers 0', () => {
    for (const s of LETTER_SCALES) {
      expect(validateScale(s.bands), s.id).toBeNull();
      expect(letterFor(0, s.bands)).not.toBeNull();
    }
  });
  it('spots duplicate letters, duplicate cut-offs and out-of-range values', () => {
    expect(validateScale([{ letter: 'A', min: 80 }, { letter: 'A', min: 0 }])).toBe('duplicate');
    expect(validateScale([{ letter: 'A', min: 80 }, { letter: 'B', min: 80 }])).toBe('duplicate');
    expect(validateScale([{ letter: 'A', min: 120 }])).toBe('range');
    expect(validateScale([{ letter: '', min: 10 }])).toBe('blank');
    expect(validateScale([])).toBe('blank');
  });
});

describe('weights', () => {
  it('scales weights to exactly 100', () => {
    const w = scaleWeights([30, 30, 30]);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 10);
    expect(w).toEqual([33.34, 33.33, 33.33]);
    expect(scaleWeights([0, 0])).toEqual([0, 0]);
  });
  it('component presets total 100', () => {
    for (const p of COMPONENT_PRESETS) expect(p.rows.reduce((a, r) => a + r.weight, 0), p.id).toBe(100);
  });
});
