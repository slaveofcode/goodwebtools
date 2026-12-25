import { describe, it, expect } from 'vitest';
import { averages, parseScore, parsePaste, quota, rankCheck, trend, type Subject } from './snbp.lib';

const s = (name: string, ...scores: (number | null)[]): Subject => ({ name, scores });

describe('averages', () => {
  it('averages every filled cell, per semester and per subject', () => {
    const r = averages([s('Matematika', 80, 82, 84, 86, 88), s('Biologi', 90, 90, 90, 90, 90)], 5);
    expect(r.semesters).toEqual([85, 86, 87, 88, 89]);
    expect(r.subjects).toEqual([84, 90]);
    expect(r.overall).toBe(87);
    expect(r.filled).toBe(10);
    expect(r.empty).toBe(0);
  });
  it('blank cells are left out, not counted as zero', () => {
    const r = averages([s('Informatika', 80, 90, null, null, null), s('Fisika', null, null, 85, 85, 85)], 5);
    expect(r.semesters).toEqual([80, 90, 85, 85, 85]);
    expect(r.overall).toBe(85);
    expect(r.empty).toBe(5);
  });
  it('ignores semesters past the chosen length', () => {
    expect(averages([s('X', 80, 80, 80, 80, 80, 0, 0)], 5).overall).toBe(80);
  });
  it('nothing filled gives nulls', () => {
    expect(averages([s('X', null)], 5)).toMatchObject({ overall: null, subjects: [null], semesters: [null, null, null, null, null] });
  });
});

describe('trend', () => {
  it('first to last filled semester', () => {
    expect(trend([80, 82, 84, 86, 88])).toEqual({ from: 1, to: 5, change: 8, dir: 'up' });
    expect(trend([88, null, 85, null, null])).toEqual({ from: 1, to: 3, change: -3, dir: 'down' });
    expect(trend([85, 90, 85.2])!.dir).toBe('flat');
    expect(trend([85, null])).toBeNull();
  });
});

describe('parseScore', () => {
  it('reads 0–100 with either decimal mark', () => {
    expect(parseScore('85,5')).toBe(85.5);
    expect(parseScore('85.5')).toBe(85.5);
    expect(parseScore('')).toBeNull();
    expect(parseScore('-')).toBeNull();
    expect(parseScore('101')).toBeNaN();
    expect(parseScore('-3')).toBeNaN();
    expect(parseScore('B+')).toBeNaN();
  });
});

describe('parsePaste', () => {
  it('reads tab-separated rows with a header and a number column', () => {
    const r = parsePaste('No\tMata Pelajaran\tSmt 1\tSmt 2\n1\tMatematika\t85,5\t86\n2\tBahasa Indonesia\t90\t\n', 5);
    expect(r.subjects).toEqual([s('Matematika', 85.5, 86, null, null, null), s('Bahasa Indonesia', 90, null, null, null, null)]);
    expect(r.skipped).toEqual([]);
  });
  it('a header that only numbers the semesters is not a subject', () => {
    expect(parsePaste('Mapel\t1\t2\t3\nKimia\t80\t81\t82', 5).subjects.map(x => x.name)).toEqual(['Kimia']);
  });
  it('reads semicolons, CSV and plain spaces', () => {
    expect(parsePaste('Kimia;80,5;81', 5).subjects).toEqual([s('Kimia', 80.5, 81, null, null, null)]);
    expect(parsePaste('Kimia,80.5,81', 5).subjects).toEqual([s('Kimia', 80.5, 81, null, null, null)]);
    expect(parsePaste('Bahasa Inggris 80 81,5 82', 5).subjects).toEqual([s('Bahasa Inggris', 80, 81.5, 82, null, null)]);
    expect(parsePaste('1. Seni Budaya 80 81', 5).subjects[0].name).toBe('Seni Budaya');
  });
  it('drops columns past the last semester and bad cells, and says so', () => {
    const r = parsePaste('Kimia\t80\tA\t82\t83\t84\t85', 5);
    expect(r.subjects).toEqual([s('Kimia', 80, null, 82, 83, 84)]);
    expect(r.badCells).toBe(1);
    expect(r.extraCells).toBe(1);
  });
  it('keeps lines it cannot read apart', () => {
    expect(parsePaste('Nilai rapor saya\nKimia\t80', 5)).toMatchObject({ skipped: ['Nilai rapor saya'], subjects: [{ name: 'Kimia' }] });
    expect(parsePaste('', 5).subjects).toEqual([]);
  });
});

describe('quota (snpmb.id: A 40%, B 30%, C and others 20%, +5 points with a complete e-Rapor)', () => {
  it('counts slots and rounds down', () => {
    expect(quota(200, 'A', false)).toEqual({ percent: 40, exact: 80, slots: 80 });
    expect(quota(200, 'A', true).slots).toBe(90);
    expect(quota(200, 'B', false).slots).toBe(60);
    expect(quota(200, 'B', true).slots).toBe(70);
    expect(quota(200, 'C', false).slots).toBe(40);
    expect(quota(200, 'C', true).slots).toBe(50);
    expect(quota(123, 'A', false)).toEqual({ percent: 40, exact: 49.2, slots: 49 });
  });
  it('never loses a whole slot to floating point', () => {
    for (let n = 0; n <= 2000; n++) for (const a of ['A', 'B', 'C'] as const) for (const e of [false, true]) {
      const p = { A: 40, B: 30, C: 20 }[a] + (e ? 5 : 0);
      expect(quota(n, a, e).slots).toBe((n * p - ((n * p) % 100)) / 100);
    }
  });
});

describe('rankCheck', () => {
  it('inside, outside and impossible ranks', () => {
    expect(rankCheck(80, 200, 80)).toEqual({ status: 'inside', gap: 0 });
    expect(rankCheck(81, 200, 80)).toEqual({ status: 'outside', gap: 1 });
    expect(rankCheck(10, 200, 80)).toEqual({ status: 'inside', gap: 70 });
    expect(rankCheck(201, 200, 80).status).toBe('invalid');
    expect(rankCheck(0, 200, 80).status).toBe('invalid');
    expect(rankCheck(1.5, 200, 80).status).toBe('invalid');
  });
});
