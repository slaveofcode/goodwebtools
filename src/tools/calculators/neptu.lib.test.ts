import { describe, it, expect } from 'vitest';
import { wetonOf, match, nextWetons, selamatan, addDays } from './neptu.lib';

describe('neptu', () => {
  it('knows documented dates', () => {
    expect(wetonOf('1945-08-17')).toMatchObject({ label: 'Jumat Legi', total: 11 });
    expect(wetonOf('2027-01-01')).toMatchObject({ weekday: 5 });
    expect(wetonOf('2025-02-30')).toBeNull();
    expect(wetonOf('')).toBeNull();
  });
  it('groups a combined neptu both ways people do it', () => {
    // Remainder after 8: detik table (18 = ratu, 24 = pesthi, 25 = pegat).
    expect([17, 18, 19, 20, 21, 22, 23, 24, 25, 36].map(n => match(n).by8)).toEqual(['pegat', 'ratu', 'jodoh', 'topo', 'tinari', 'padu', 'sujanan', 'pesthi', 'pegat', 'topo']);
    // The other table: 18, 19, 27, 28, 36 = pegat; 20 = ratu; 26 = pesthi.
    expect([18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 36].map(n => match(n).by9)).toEqual(['pegat', 'pegat', 'ratu', 'jodoh', 'topo', 'tinari', 'padu', 'sujanan', 'pesthi', 'pegat', 'pegat', 'pegat']);
  });
  it('a weton comes back every 35 days', () => {
    const d = nextWetons('1945-08-17', '1945-08-18', 3);
    expect(d).toEqual(['1945-09-21', '1945-10-26', '1945-11-30']);
    expect(d.every(x => wetonOf(x)!.label === 'Jumat Legi')).toBe(true);
    expect(nextWetons('1945-08-17', '1945-08-17', 1)).toEqual(['1945-08-17']);
    expect(nextWetons('2030-01-01', '2027-01-01', 1)).toEqual(['2030-01-01']);
  });
  it('counts the day of death as day one', () => {
    const s = selamatan('2026-12-01', false);
    expect(s.map(x => [x.day, x.date])).toEqual([[1, '2026-12-01'], [3, '2026-12-03'], [7, '2026-12-07'], [40, '2027-01-09'], [100, '2027-03-10'], [1000, '2029-08-26']]);
  });
  it('a death on Jumat Kliwon has its 1000th day on Rabu Wage', () => {
    let d = '2026-11-20'; while (wetonOf(d)!.label !== 'Jumat Kliwon') d = addDays(d, 1);
    expect(wetonOf(selamatan(d, false)[5].date)!.label).toBe('Rabu Wage');
  });
  it('after sunset the next day starts', () => {
    expect(selamatan('2026-12-01', true)[1].date).toBe('2026-12-04');
    expect(selamatan('bad', true)).toEqual([]);
  });
});
