import { describe, it, expect } from 'vitest';
import { generateRows, toCsv, toJson, toSql, seededRng, FIELD_TYPES, PRESETS, MAX_ROWS, type Column } from './fake-data.lib';
import { parseNik } from './nik.lib';
import { NAMES } from './names.data';

const NOW = new Date(2027, 0, 15);
const make = (columns: Column[], rows = 50, lang: 'id' | 'en' = 'id', seed = 'a') => generateRows({ columns, rows, lang, now: NOW }, seededRng(seed));
const luhn = (s: string) => Array.from(s.replace(/\D/g, '')).reverse().reduce((sum, d, i) => { let n = +d; if (i % 2) { n *= 2; if (n > 9) n -= 9; } return sum + n; }, 0) % 10 === 0;

describe('generateRows', () => {
  it('the same seed gives the same data, another seed other data', () => {
    const cols: Column[] = [{ name: 'n', type: 'fullName' }, { name: 'u', type: 'uuid' }];
    expect(make(cols)).toEqual(make(cols));
    expect(make(cols, 50, 'id', 'b')).not.toEqual(make(cols));
  });
  it('person columns of one row belong together', () => {
    const rows = make([{ name: 'first', type: 'firstName' }, { name: 'last', type: 'lastName' }, { name: 'full', type: 'fullName' }, { name: 'g', type: 'gender' }, { name: 'mail', type: 'email' }], 100);
    for (const [first, last, full, g, mail] of rows as string[][]) {
      expect(full).toBe(`${first} ${last}`);
      expect((g === 'L' ? NAMES.id.male : NAMES.id.female) as readonly string[]).toContain(first);
      expect(mail).toMatch(/^[a-z0-9.]+@example\.com$/);
      expect(mail.startsWith(`${first.toLowerCase()}.${last.toLowerCase()}`)).toBe(true);
    }
  });
  it('emails and ids never repeat', () => {
    const rows = make([{ name: 'id', type: 'rowNumber' }, { name: 'mail', type: 'email' }, { name: 'u', type: 'username' }], 5000);
    for (const c of [0, 1, 2]) expect(new Set(rows.map(r => r[c])).size).toBe(5000);
    expect(rows[4999][0]).toBe(5000);
  });
  it('NIK and card numbers can never be real', () => {
    for (const [nik, card, phone] of make([{ name: 'a', type: 'nik' }, { name: 'b', type: 'card' }, { name: 'c', type: 'phone' }], 300) as string[][]) {
      expect(nik).toMatch(/^00\d{14}$/);
      expect(parseNik(nik, 2027).valid).toBe(false);
      expect(card).toMatch(/^0000( \d{4}){3}$/);
      expect(luhn(card)).toBe(false);
      expect(phone).toMatch(/^0000-\d{4}-\d{4}$/);
    }
    for (const [phone] of make([{ name: 'c', type: 'phone' }], 50, 'en') as string[][]) expect(phone).toMatch(/^\(\d{3}\) 555-01\d\d$/); // reserved for fiction
  });
  it('network values come from the documentation ranges', () => {
    for (const [ip, url] of make([{ name: 'a', type: 'ip' }, { name: 'b', type: 'url' }], 50) as string[][]) {
      expect(ip).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/);
      expect(new URL(url).hostname).toBe('example.com');
    }
  });
  it('numbers, decimals and dates stay in their range, also when it is upside down', () => {
    for (const [n, d, day] of make([{ name: 'n', type: 'integer', min: 9, max: 5 }, { name: 'd', type: 'decimal', min: 0, max: 1 }, { name: 'x', type: 'date', min: 2020, max: 2020 }], 200) as [number, number, string][]) {
      expect(Number.isInteger(n) && n >= 5 && n <= 9).toBe(true);
      expect(d >= 0 && d <= 1 && Math.abs(d * 100 - Math.round(d * 100)) < 1e-9).toBe(true);
      expect(day).toMatch(/^2020-\d\d-\d\d$/);
      expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10)).toBe(day);
    }
    expect(make([{ name: 'n', type: 'integer', min: NaN, max: Infinity }], 3).flat().every(Number.isFinite)).toBe(true);
    // Without a year range, dates end today.
    for (const [day] of make([{ name: 'x', type: 'date' }], 200) as string[][]) expect(day <= '2027-01-15').toBe(true);
  });
  it('your own list, and blanks', () => {
    for (const [v] of make([{ name: 'a', type: 'custom', list: 'S, M,  L ,' }], 50)) expect(['S', 'M', 'L']).toContain(v);
    expect(make([{ name: 'a', type: 'custom', list: '' }], 2)).toEqual([[''], ['']]);
    const blanks = make([{ name: 'a', type: 'city', blank: 50 }], 1000).filter(r => r[0] === null).length;
    expect(blanks).toBeGreaterThan(400); expect(blanks).toBeLessThan(600);
  });
  it('keeps the row count in bounds and supports every type in both languages', () => {
    expect(make([{ name: 'a', type: 'city' }], 1e9)).toHaveLength(MAX_ROWS);
    expect(make([{ name: 'a', type: 'city' }], -1)).toHaveLength(0);
    for (const lang of ['id', 'en'] as const) for (const type of FIELD_TYPES) for (const v of make([{ name: 'a', type }], 20, lang).flat()) expect(String(v), type).not.toMatch(/undefined|NaN/);
    for (const p of PRESETS) expect(new Set(p.columns.map(c => c.name)).size).toBe(p.columns.length);
  });
});

describe('writing', () => {
  const cols: Column[] = [{ name: 'id', type: 'rowNumber' }, { name: 'Full Name', type: 'custom' }, { name: 'ok', type: 'boolean' }];
  const rows = [[1, "Nur'aini, \"N\"", true], [2, null, false]];
  it('CSV', () => { expect(toCsv(cols, rows)).toBe('id,Full Name,ok\r\n1,"Nur\'aini, ""N""",true\r\n2,,false\r\n'); });
  it('JSON', () => { expect(JSON.parse(toJson(cols, rows))).toEqual([{ id: 1, 'Full Name': "Nur'aini, \"N\"", ok: true }, { id: 2, 'Full Name': null, ok: false }]); });
  it('SQL for PostgreSQL / SQLite and MySQL', () => {
    expect(toSql(cols, rows, { table: 'users', dialect: 'standard', create: true })).toBe(`CREATE TABLE users (
  id INTEGER,
  "Full Name" VARCHAR(255),
  ok BOOLEAN
);

INSERT INTO users (id, "Full Name", ok) VALUES
  (1, 'Nur''aini, "N"', TRUE),
  (2, NULL, FALSE);
`);
    expect(toSql([{ name: 'a b', type: 'custom' }], [['x\\y']], { table: 'my table', dialect: 'mysql', create: false })).toBe("INSERT INTO `my table` (`a b`) VALUES\n  ('x\\\\y');\n");
  });
  it('splits long inserts and quotes reserved words', () => {
    const many = Array.from({ length: 1001 }, (_, i) => [i]);
    const sql = toSql([{ name: 'order', type: 'rowNumber' }], many, { table: 't', dialect: 'standard', create: false });
    expect(sql.match(/INSERT INTO/g)).toHaveLength(3);
    expect(sql).toContain('("order")');
  });
});
