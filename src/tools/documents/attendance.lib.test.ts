import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { loadMeasure } from './art.lib';
import { defaultMonthly, defaultSignIn, monthDays, monthlyPages, monthlySheet, parseDays, parseLegend, signInPages, signInSheet, splitNames } from './attendance.lib';
import { xlsxBytes } from './xlsx-lite.lib';

const off = (m: ReturnType<typeof monthDays>) => m.filter(d => d.off).map(d => d.day);

describe('month days', () => {
  it('marks weekends and Indonesian holidays (August 2027)', () => {
    // 1 Aug 2027 is a Sunday; 15 Aug = Maulid Nabi (a Sunday), 17 Aug = Independence Day (a Tuesday).
    const d = monthDays('2027-08', { weekend: 'satsun', holidays: true, leave: true, extra: '' }, 'id');
    expect(d).toHaveLength(31);
    expect(d[0].initial).toBe('Mg');
    expect(off(d)).toEqual([1, 7, 8, 14, 15, 17, 21, 22, 28, 29]);
    expect(d[16].reason).toBe('Proklamasi Kemerdekaan');
  });
  it('can leave Saturday as a working day and skip holidays', () => {
    expect(off(monthDays('2027-08', { weekend: 'sun', holidays: false, leave: false, extra: '' }, 'en'))).toEqual([1, 8, 15, 22, 29]);
  });
  it('treats collective leave separately', () => {
    // 9, 12 and 15 March 2027 are cuti bersama; 8, 10, 11, 26, 28 are holidays.
    const opt = { weekend: 'none' as const, holidays: true, extra: '' };
    expect(off(monthDays('2027-03', { ...opt, leave: false }, 'id'))).toEqual([8, 10, 11, 26, 28]);
    expect(off(monthDays('2027-03', { ...opt, leave: true }, 'id'))).toEqual([8, 9, 10, 11, 12, 15, 25, 26, 28]);
  });
  it('knows leap years and rejects bad months', () => {
    expect(monthDays('2028-02', { weekend: 'none', holidays: false, leave: false, extra: '29-40, 3' }, 'en').filter(d => d.off).map(d => d.day)).toEqual([3, 29]);
    expect(monthDays('', { weekend: 'none', holidays: false, leave: false, extra: '' }, 'en')).toEqual([]);
    expect(monthDays('2027-13', { weekend: 'none', holidays: false, leave: false, extra: '' }, 'en')).toEqual([]);
  });
});

it('reads day lists', () => {
  expect([...parseDays('3, 5-7;10 – 9, x, 99999-1, 0')].sort((a, b) => a - b)).toEqual([3, 5, 6, 7, 9, 10]);
});
it('reads the legend', () => {
  expect(parseLegend('H = Hadir, S=Sakit; I = Izin, A : Alpa, , kosong')).toEqual([['H', 'Hadir'], ['S', 'Sakit'], ['I', 'Izin'], ['A', 'Alpa']]);
});
it('cleans pasted name lists', () => {
  expect(splitNames('1. Ani\n2) Budi\n\n3\tCitra\n  Dodi, S.Pd. ')).toEqual(['Ani', 'Budi', 'Citra', 'Dodi, S.Pd.']);
});

describe('monthly sheet', () => {
  it('puts every name on a page, repeating the header', async () => {
    const m = await loadMeasure();
    const names = Array.from({ length: 70 }, (_, i) => `Siswa ${i + 1}`);
    const pages = monthlyPages({ ...defaultMonthly('id', '2027-08'), names }, m, 'id');
    expect(pages.length).toBeGreaterThan(1);
    const texts = pages.map(p => p.ops.flatMap(o => (o.kind === 'text' ? [o.text] : [])));
    for (const n of names) expect(texts.flat().filter(t => t === n)).toHaveLength(1);
    for (const t of texts) expect(t).toContain('31');
    for (const p of pages) for (const o of p.ops) if (o.kind === 'text') { expect(o.y).toBeLessThan(p.h - 5); expect(o.x).toBeLessThan(p.w); }
    expect(texts.at(-1)!.some(t => t.includes('17: Proklamasi Kemerdekaan'))).toBe(true);
  });
  it('gives blank rows when there are no names', async () => {
    const m = await loadMeasure();
    const [p] = monthlyPages({ ...defaultMonthly('en', '2027-02'), names: [], blank: 5 }, m, 'en');
    expect(p.ops.flatMap(o => (o.kind === 'text' ? [o.text] : []))).toContain('5');
  });
  it('counts codes with formulas in Excel', () => {
    const wb = XLSX.read(xlsxBytes([monthlySheet({ ...defaultMonthly('id', '2027-08'), names: ['Ani', 'Budi'] }, 'id')]), { cellFormula: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const f = Object.entries(ws).filter(([k, c]) => !k.startsWith('!') && (c as XLSX.CellObject).f).map(([, c]) => (c as XLSX.CellObject).f);
    expect(f).toHaveLength(8); // 2 names × H, S, I, A
    expect(f[0]).toMatch(/^COUNTIF\(\$C(\d+):\$AG\1,"H"\)$/);
  });
});

describe('event sign-in sheet', () => {
  it('lists the guests, then empty numbered rows', async () => {
    const m = await loadMeasure();
    const s = { ...defaultSignIn('id'), names: ['Tamu Satu', 'Tamu Dua'], rows: 60 };
    const pages = signInPages(s, m, 'id');
    const all = pages.flatMap(p => p.ops.flatMap(o => (o.kind === 'text' ? [o.text] : [])));
    expect(all).toContain('Tamu Satu');
    expect(all).toContain('60');
    expect(all.filter(t => t === 'Tanda tangan')).toHaveLength(pages.length);
    const wb = XLSX.read(xlsxBytes([signInSheet(s, 'id')]));
    expect(JSON.stringify(wb.Sheets[wb.SheetNames[0]])).toContain('Tamu Dua');
  });
});
