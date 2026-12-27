import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import { colName, xlsxBytes } from './xlsx-lite.lib';

describe('xlsx writer', () => {
  it('names columns', () => {
    expect([0, 25, 26, 51, 52, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA', 'ZZ', 'AAA']);
  });
  it('writes a workbook another reader understands', () => {
    const bytes = xlsxBytes([{
      name: 'Daftar: Hadir/1', widths: [5, 20], landscape: true, freeze: { col: 2, row: 1 }, titleRows: 1, merges: ['A3:B3'],
      rows: [[{ v: 'No', s: 'head' }, { v: 'Nama <&>', s: 'head' }], [{ v: 1 }, { v: ' Contoh "Satu"' }, { f: 'COUNTIF(A2:B2,"S")', s: 'center' }], [{ v: 'Akhir' }]],
    }]);
    const wb = XLSX.read(bytes, { cellFormula: true });
    expect(wb.SheetNames).toEqual(['Daftar Hadir 1']);
    const ws = wb.Sheets[wb.SheetNames[0]];
    expect(ws.B1.v).toBe('Nama <&>');
    expect(ws.A2.v).toBe(1);
    expect(ws.B2.v).toBe(' Contoh "Satu"');
    expect(ws.C2.f).toBe('COUNTIF(A2:B2,"S")');
    expect(ws['!merges']).toHaveLength(1);
  });
});
