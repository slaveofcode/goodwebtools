import { describe, expect, it } from 'vitest';
import { TWK_BANK } from './cpns-twk.data';
import { TKP_BANK } from './cpns-tkp.data';
import { ANALOGIES, COMPARE, TIU_TOPICS, TOO_CLOSE, makeTiu, parseFigure, type Formula, type Statement, type TiuQuestion } from './cpns-tiu.lib';
import { BANK_VERSION, SKD, TRACKS, buildExam, clock, judge, minutesFor, pointsFor, readSaved, rng, scoreExam, secondsLeft, type Saved } from './cpns.lib';

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

describe('question banks', () => {
  const all = [...TWK_BANK, ...TKP_BANK];
  it('has at least 60 TWK and 90 TKP questions', () => {
    expect(TWK_BANK.length).toBeGreaterThanOrEqual(60);
    expect(TKP_BANK.length).toBeGreaterThanOrEqual(90);
  });
  it('has unique ids and texts', () => {
    expect(new Set(all.map((q) => q.id)).size).toBe(all.length);
    expect(new Set(all.map((q) => norm(q.text))).size).toBe(all.length);
  });
  it('has five different options and an explanation each', () => {
    for (const q of all) {
      expect(q.options, q.id).toHaveLength(5);
      expect(q.scores, q.id).toHaveLength(5);
      // Case matters in the capital-letter question, so compare the exact text.
      expect(new Set(q.options.map((o) => o.trim())).size, q.id).toBe(5);
      expect(q.explain.length, q.id).toBeGreaterThan(20);
      expect(q.text, q.id).toMatch(/….?$/);
    }
  });
  it('has exactly one right TWK option and a source', () => {
    for (const q of TWK_BANK) {
      expect(q.scores.filter((s) => s === 5), q.id).toHaveLength(1);
      expect(q.scores.filter((s) => s === 0), q.id).toHaveLength(4);
      expect(q.source, q.id).toBeTruthy();
    }
  });
  it('scores TKP options with each of 1 to 5 once', () => {
    for (const q of TKP_BANK) expect([...q.scores].sort(), q.id).toEqual([1, 2, 3, 4, 5]);
  });
  it('does not give the answer away by length', () => {
    const share = (bank: typeof all) => bank.filter((q) => {
      const best = q.options[q.scores.indexOf(5)].length;
      return q.options.every((o, i) => q.scores[i] === 5 || o.length < best);
    }).length / bank.length;
    expect(share(TWK_BANK)).toBeLessThan(0.4);
    expect(share(TKP_BANK)).toBeLessThan(0.45);
  });
});

/* Every generated answer is worked out again here from the question itself. */

const toNumber = (s: string) => Number(s.replace(/Rp|%/g, '').replace(/\.(?=\d{3})/g, '').replace('−', '-').replace(',', '.'));
const evaluate = (s: string) => Number(new Function(`return ${s.replace(/(\d),(\d)/g, '$1.$2').replace(/%/g, '/100').replace(/×/g, '*').replace(/:/g, '/').replace(/−/g, '-')}`)());

const nextTerm: Record<string, (t: number[]) => number> = {
  tambah: (t) => 2 * t[4] - t[3],
  kali: (t) => (t[4] * t[4]) / t[3],
  'beda-naik': (t) => 3 * t[4] - 3 * t[3] + t[2],
  'dua-larik': (t) => 2 * t[4] - t[2],
  'selang-seling': (t) => (t[5] - t[4] === t[1] - t[0] && t[4] === 2 * t[3] ? 2 * t[5] : NaN),
  'jumlah-dua': (t) => t[4] + t[5],
};

const stories: Record<string, (n: number[]) => number> = {
  jarak: ([v, h, w]) => Array.from({ length: h }, () => v).concat(w, w).reduce((a, b) => a + b),
  susul: ([v, w, head]) => { let t = 0; while (Math.abs(v * (t + head) - w * t) > 1e-6 && t < 1e4) t += 1 / 4; return t; },
  bersama: ([a, b]) => 1 / (1 / a + 1 / b),
  pekerja: ([w, d, more]) => (w * d) / more,
  'rata-rata': ([k, before, after]) => after * (k + 1) - before * k,
  diskon: ([p, d, e]) => p * (1 - d / 100) * (1 - e / 100),
  rasio: ([a, b, gap]) => { let k = 1; while ((b - a) * k < gap) k++; return a * k + b * k; },
  untung: ([buy, sell]) => (sell / buy - 1) * 100,
};

/** Which of the eight regions of a three-circle diagram are occupied. */
function holds([q, a, b]: Statement, model: number, strong = false): boolean {
  const bit = { A: 1, B: 2, C: 4 };
  const regions = Array.from({ length: 8 }, (_, i) => i).filter((i) => model & (1 << i));
  const both = regions.some((i) => i & bit[a] && i & bit[b]);
  const only = regions.some((i) => i & bit[a] && !(i & bit[b]));
  if (q === 'all') return !only;
  if (q === 'no') return !both;
  if (strong) return both && only;
  return q === 'some' ? both : only;
}
const inhabited = (m: number) => [1, 2, 4].every((bit) => Array.from({ length: 8 }, (_, i) => i).some((i) => m & (1 << i) && i & bit));
function truth(f: Formula, row: Record<string, boolean>): boolean {
  const lit = (l: string) => (l.startsWith('-') ? !row[l.slice(1)] : row[l]);
  if (f[0] === 'is') return lit(f[1]);
  if (f[0] === 'if') return !lit(f[1]) || lit(f[2]);
  return lit(f[1]) || lit(f[2]);
}
const permutations = <T,>(l: T[]): T[][] => (l.length < 2 ? [l] : l.flatMap((x, i) => permutations([...l.slice(0, i), ...l.slice(i + 1)]).map((p) => [x, ...p])));

function verify(q: TiuQuestion) {
  const c = q.check;
  const right = q.options[0];
  if (c.kind === 'series') {
    const terms = q.text.split('\n')[1].replace(', …', '').split(', ').map(toNumber);
    const want = nextTerm[c.rule](terms);
    expect(toNumber(right), q.text).toBe(want);
  } else if (c.kind === 'sum') {
    expect(toNumber(right), q.text).toBeCloseTo(evaluate(q.text.match(/dari (.*) adalah/)![1]), 6);
  } else if (c.kind === 'story') {
    expect(toNumber(right), q.text).toBeCloseTo(stories[c.story](c.n), 6);
    for (const n of c.n) expect(q.text.replace(/\./g, ''), q.text).toContain(String(n));
  } else if (c.kind === 'compare') {
    const values = (line: string): number[] => {
      const v = line.trim();
      if (v.includes('²')) { const s = Math.sqrt(Number(v.split('= ')[1])); return [s, -s]; }
      const range = v.match(/^(\d+) < . < (\d+)$/);
      if (range) { const [a, b] = [Number(range[1]), Number(range[2])]; return Array.from({ length: (b - a) * 4 - 1 }, (_, i) => a + (i + 1) / 4); }
      return [evaluate(v.split('= ')[1])];
    };
    const [, xs, ys] = q.text.split('\n');
    const seen = new Set<string>();
    for (const x of values(xs)) for (const y of values(ys)) seen.add(Math.abs(x - y) < 1e-9 ? COMPARE[2] : x > y ? COMPARE[0] : COMPARE[1]);
    expect(right, q.text).toBe(seen.size > 1 ? COMPARE[4] : [...seen][0]);
  } else if (c.kind === 'order') {
    const clues = q.text.split('\n')[0].split('. ').map((s) => s.replace(/\.$/, '').match(/^(\w+) .*(tua|tinggi|awal|muda|pendek|akhir) daripada (\w+)$/)!);
    const fits = permutations(q.options).filter((p) => clues.every(([, a, w, b]) => (['tua', 'tinggi', 'awal'].includes(w) ? p.indexOf(a) < p.indexOf(b) : p.indexOf(a) > p.indexOf(b))));
    expect(fits, q.text).toHaveLength(1);
    const ask = q.text.split('\n')[1];
    const at = ask.includes('tengah') ? 2 : /paling (tua|tinggi|awal)/.test(ask) ? 0 : 4;
    expect(right, q.text).toBe(fits[0][at]);
  } else if (c.kind === 'terms') {
    // Both readings of "sebagian": at least one, and some but not all.
    for (const strong of [false, true]) {
      const models = Array.from({ length: 256 }, (_, m) => m).filter((m) => inhabited(m) && c.premises.every((p) => holds(p, m, strong)));
      expect(models.length).toBeGreaterThan(0);
      expect(models.every((m) => holds(c.options[0], m)), q.text).toBe(true);
      for (const o of c.options.slice(1)) expect(models.every((m) => holds(o, m)), `${q.text} ${o}`).toBe(false);
    }
  } else if (c.kind === 'logic') {
    const rows = Array.from({ length: 8 }, (_, i) => ({ P: !!(i & 1), Q: !!(i & 2), R: !!(i & 4) })).filter((row) => c.premises.every((p) => truth(p, row)));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => truth(c.options[0], row)), q.text).toBe(true);
    for (const o of c.options.slice(1)) expect(rows.every((row) => truth(o, row)), `${q.text} ${o}`).toBe(false);
  } else if (c.kind === 'analogy') {
    const find = (a: string, b: string) => Object.entries(ANALOGIES).find(([, g]) => g.pairs.some((p) => norm(p[0]) === norm(a) && norm(p[1]) === norm(b)))?.[0];
    const [a, b] = q.text.split('\n')[0].split(' : ');
    const key = find(a, b);
    expect(key).toBeTruthy();
    const keys = q.options.map((o) => find(...(o.split(' : ') as [string, string])));
    expect(keys[0]).toBe(key);
    keys.slice(1).forEach((k) => {
      expect(k).not.toBe(key);
      for (const pair of TOO_CLOSE) expect(pair.includes(k ?? '') && pair.includes(key!)).toBe(false);
    });
  } else {
    const figs = (q.figures ?? []).filter((f) => f !== '?').map(parseFigure);
    const o = q.options.map(parseFigure);
    const turn = (a: number, b: number) => (((b - a) % 360) + 360) % 360;
    if (c.rule === 'putar' || c.rule === 'putar-warna') {
      const step = turn(figs[0].turn, figs[1].turn);
      expect(turn(figs[1].turn, figs[2].turn)).toBe(step);
      expect(turn(figs[2].turn, figs[3].turn)).toBe(step);
      expect(turn(figs[3].turn, o[0].turn)).toBe(step);
      expect(o[0].solid).toBe(figs[2].solid);
      expect(figs[1].solid).toBe(figs[3].solid);
    } else if (c.rule === 'sisi-titik') {
      const sides = (s: string) => Number(s.replace('poly', ''));
      expect(sides(o[0].shape)).toBe(2 * sides(figs[3].shape) - sides(figs[2].shape));
      expect(o[0].dots).toBe(2 * figs[3].dots - figs[2].dots);
    } else if (c.rule === 'analogi') {
      const [a, b, d] = figs;
      expect(turn(d.turn, o[0].turn)).toBe(turn(a.turn, b.turn));
      expect(o[0].dots - d.dots).toBe(b.dots - a.dots);
      expect(o[0].solid !== d.solid).toBe(a.solid !== b.solid);
      expect(o[0].shape).toBe(d.shape);
    } else {
      expect(new Set(o.slice(1).map((f) => f.mirror)).size).toBe(1);
      expect(o[0].mirror).not.toBe(o[1].mirror);
      expect(new Set(o.map((f) => `${f.shape}${f.solid}${f.dots}`)).size).toBe(1);
    }
  }
}

describe('TIU generators', () => {
  it('gives answers that hold when worked out another way, over 600 tests', () => {
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 600; seed++) {
      const qs = makeTiu(rng(seed));
      expect(qs).toHaveLength(SKD.count.tiu);
      for (const q of qs) {
        expect(new Set(q.options).size, `${q.text} ${q.options}`).toBe(5);
        expect(q.scores).toEqual([5, 0, 0, 0, 0]);
        expect(q.text + q.options.join() + q.explain).not.toMatch(/NaN|undefined|Infinity|\d\.\d{4,}/);
        verify(q);
        kinds.add('rule' in q.check ? q.check.rule : 'story' in q.check ? q.check.story : q.check.kind);
      }
    }
    expect(kinds.size).toBe(6 + 5 + 8 + 6);
  });
  it('does not repeat a word pair in two relations', () => {
    const firsts = Object.values(ANALOGIES).flatMap((g) => g.pairs.flat());
    expect(new Set(firsts).size).toBe(firsts.length);
  });
  it('adds up to 35, or 10 for a short practice', () => {
    const topics = Object.values(TIU_TOPICS);
    expect(topics.reduce((n, t) => n + t.count, 0)).toBe(35);
    expect(topics.reduce((n, t) => n + t.few, 0)).toBe(10);
  });
});

describe('buildExam', () => {
  it('builds 30, 35 and 45 questions in order, all different', () => {
    const exam = buildExam(42);
    expect(exam.map((q) => q.section)).toEqual([...Array(30).fill('twk'), ...Array(35).fill('tiu'), ...Array(45).fill('tkp')]);
    expect(new Set(exam.map((q) => q.id)).size).toBe(110);
  });
  it('covers every topic of the banks', () => {
    const exam = buildExam(7);
    for (const bank of [TWK_BANK, TKP_BANK]) for (const t of new Set(bank.map((q) => q.topic))) expect(exam.filter((q) => q.topic === t).length).toBeGreaterThanOrEqual(5);
  });
  it('is the same for the same seed and different for another', () => {
    expect(buildExam(5)).toEqual(buildExam(5));
    expect(buildExam(5)).not.toEqual(buildExam(6));
  });
  it('spreads the right answer over all five letters', () => {
    const at = [0, 0, 0, 0, 0];
    for (let s = 0; s < 40; s++) buildExam(s).forEach((q) => { at[q.scores.indexOf(5)]++; });
    for (const n of at) expect(n / (40 * 110)).toBeCloseTo(0.2, 1);
  });
  it('makes a ten-question practice of one section', () => {
    for (const s of ['twk', 'tiu', 'tkp'] as const) {
      const exam = buildExam(3, s);
      expect(exam).toHaveLength(10);
      expect(exam.every((q) => q.section === s)).toBe(true);
    }
  });
});

describe('scoring', () => {
  const exam = buildExam(11);
  const answerWith = (points: (q: (typeof exam)[number]) => number) => exam.map((q) => q.scores.indexOf(points(q)));
  it('gives 150, 175 and 225 for a perfect test', () => {
    const r = scoreExam(exam, answerWith(() => 5));
    expect(r.score).toEqual(SKD.max);
    expect(r.total).toBe(SKD.maxTotal);
    expect(r.best).toEqual(SKD.count);
  });
  it('gives 0 for a blank test, and at least 1 per answered TKP question', () => {
    expect(scoreExam(exam, []).total).toBe(0);
    const low = scoreExam(exam, answerWith((q) => (q.section === 'tkp' ? 1 : 0)));
    expect(low.score).toEqual({ twk: 0, tiu: 0, tkp: 45 });
    expect(low.answered).toEqual(SKD.count);
  });
  it('treats null as blank', () => expect(pointsFor(exam[0], null)).toBe(0));
});

describe('judge', () => {
  it('needs every section on the general track', () => {
    expect(judge({ twk: 65, tiu: 80, tkp: 166 }, 'umum').pass).toBe(true);
    expect(judge({ twk: 60, tiu: 175, tkp: 225 }, 'umum').pass).toBe(false);
    expect(judge({ twk: 150, tiu: 75, tkp: 225 }, 'umum').pass).toBe(false);
    expect(judge({ twk: 150, tiu: 175, tkp: 165 }, 'umum').pass).toBe(false);
  });
  it('needs 311 with TIU 85 for cum laude and diaspora', () => {
    expect(judge({ twk: 60, tiu: 85, tkp: 166 }, 'cumlaude').pass).toBe(true);
    expect(judge({ twk: 60, tiu: 85, tkp: 165 }, 'cumlaude').pass).toBe(false);
    expect(judge({ twk: 150, tiu: 80, tkp: 225 }, 'cumlaude').pass).toBe(false);
  });
  it.each(['disabilitas', 'papua'] as const)('needs 286 with TIU 60 for %s', (t) => {
    expect(judge({ twk: 50, tiu: 60, tkp: 176 }, t).pass).toBe(true);
    expect(judge({ twk: 50, tiu: 60, tkp: 175 }, t).pass).toBe(false);
    expect(judge({ twk: 150, tiu: 55, tkp: 225 }, t).pass).toBe(false);
  });
  it('lists what was checked', () => {
    expect(judge({ twk: 0, tiu: 0, tkp: 0 }, 'cumlaude').checks.map((c) => c.part)).toEqual(['total', 'tiu']);
    expect(Object.keys(TRACKS)).toHaveLength(4);
  });
});

describe('time and saving', () => {
  it('gives 130 minutes only to blind applicants on the disability track', () => {
    expect(minutesFor('umum', true)).toBe(100);
    expect(minutesFor('disabilitas', false)).toBe(100);
    expect(minutesFor('disabilitas', true)).toBe(130);
  });
  it('counts down from the deadline', () => {
    expect(secondsLeft(10_000, 4_500)).toBe(6);
    expect(secondsLeft(10_000, 20_000)).toBe(0);
    expect(clock(6000)).toBe('01:40:00');
    expect(clock(59)).toBe('00:00:59');
  });
  const full: Saved = { v: BANK_VERSION, seed: 9, track: 'umum', blind: false, deadline: 5, answers: Array(110).fill(null), flags: [], at: 3, done: false };
  it('reads back a saved test', () => expect(readSaved(JSON.stringify(full))).toEqual(full));
  it.each([null, '', '{', '[]', 'null', JSON.stringify({ ...full, v: 0 }), JSON.stringify({ ...full, answers: [1] }), JSON.stringify({ ...full, track: 'x' }), JSON.stringify({ ...full, deadline: null }), JSON.stringify({ ...full, answers: Array(110).fill(9) })])('ignores a damaged save: %s', (raw) => expect(readSaved(raw)).toBeNull());
});
