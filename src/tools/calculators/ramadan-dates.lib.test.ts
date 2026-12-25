import { describe, it, expect } from 'vitest';
import { crescentAt, hijriMonthStart, ramadanAt, ramadanOf } from './ramadan-dates.lib';

// Government decisions (sidang isbat) since Indonesia adopted the 3° / 6.4° criterion.
const DECIDED: [number, string, string][] = [
  [1443, '2022-04-03', '2022-05-02'],
  [1444, '2023-03-23', '2023-04-22'],
  [1445, '2024-03-12', '2024-04-10'],
  [1446, '2025-03-01', '2025-03-31'],
  [1447, '2026-02-19', '2026-03-21'],
];

describe('hijriMonthStart', () => {
  it.each(DECIDED)('%i H matches the sidang isbat', (y, ramadan, syawal) => {
    expect(hijriMonthStart(y, 9)).toBe(ramadan);
    expect(hijriMonthStart(y, 10)).toBe(syawal);
  });
  it('gives the 2027 dates of the Kemenag calendar', () => {
    expect(hijriMonthStart(1448, 9)).toBe('2027-02-08');
    expect(hijriMonthStart(1448, 10)).toBe('2027-03-10');
  });
  it('agrees with the published moon data of 28 February 2025 in Aceh', () => {
    // Kemenag: altitude 4°40.96', elongation 6°24.14' (the closest call so far).
    const c = crescentAt('2025-02-28', 5.55, 95.32);
    expect(c.elongation).toBeCloseTo(6.4, 1);
    expect(Math.abs(c.altitude - 4.68)).toBeLessThan(0.35);
  });
  it('months always have 29 or 30 days and follow on, for decades', () => {
    for (let y = 1448; y < 1500; y++) {
      const r = ramadanOf(y), next = ramadanOf(y + 1);
      expect([29, 30], String(y)).toContain(r.length);
      const gap = (Date.parse(next.start) - Date.parse(r.start)) / 86_400_000;
      expect(gap, String(y)).toBeGreaterThanOrEqual(353);
      expect(gap, String(y)).toBeLessThanOrEqual(356);
    }
  });
});

describe('ramadanAt: which Ramadan the page shows', () => {
  const year = (iso: string) => ramadanAt(Date.parse(iso)).year;
  it('stays on this Ramadan through Idulfitri week, then moves on by itself', () => {
    expect(year('2026-12-25T05:00:00Z')).toBe(1448);
    expect(year('2027-03-10T05:00:00Z')).toBe(1448);
    expect(year('2027-03-16T05:00:00Z')).toBe(1448);
    expect(year('2027-03-17T05:00:00Z')).toBe(1449);
    expect(year('2028-02-01T05:00:00Z')).toBe(1449);
    expect(year('2028-06-01T05:00:00Z')).toBe(1450);
  });
  it('handles 2030, which has two Ramadans', () => {
    expect(ramadanAt(Date.parse('2030-01-10T05:00:00Z'))).toMatchObject({ year: 1451, label: '2030' });
    expect(ramadanAt(Date.parse('2030-06-01T05:00:00Z'))).toMatchObject({ year: 1452, label: '2030–2031' });
  });
  it('offers the days around the expected start, never those of another year', () => {
    expect(ramadanOf(1448).options).toEqual(['2027-02-08', '2027-02-09']);
    const r = ramadanOf(1449);
    expect(r.options).toHaveLength(3);
    expect(r.options[1]).toBe(r.start);
  });
  it('marks only checked years as confirmed by the published calendars', () => {
    expect(ramadanOf(1448).published).toBe(true);
    expect(ramadanOf(1449).published).toBe(false);
  });
});
