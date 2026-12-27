/**
 * Made-up test data: people, places, numbers and dates as CSV, JSON or SQL. Pure.
 * Anything that could reach or identify someone is made unusable on purpose:
 * example.com addresses, documentation IPs, 555-01xx or 0000 phone numbers, and
 * NIK and card numbers that no checker accepts.
 */
import { randomInt, type Rng } from '@/tools/calculators/random.lib';
import { NAMES, NOUNS, PLACES } from './names.data';

export const FIELD_TYPES = [
  'rowNumber', 'uuid', 'fullName', 'firstName', 'lastName', 'gender', 'email', 'username', 'phone', 'street', 'city', 'province', 'postcode', 'company', 'job',
  'product', 'price', 'integer', 'decimal', 'boolean', 'date', 'datetime', 'word', 'sentence', 'url', 'ip', 'color', 'nik', 'card', 'custom',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export interface Column {
  name: string;
  type: FieldType;
  /** Range for integer, decimal and price; first and last year for dates. */
  min?: number;
  max?: number;
  /** Values for `custom`, split by commas or lines. */
  list?: string;
  /** Percentage of empty values. */
  blank?: number;
}
export type Cell = string | number | boolean | null;

export const MAX_ROWS = 10_000;

/** A repeatable random source from any text (FNV-1a into mulberry32). */
export function seededRng(seed: string): Rng {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

const JOBS = {
  id: ['Admin', 'Akuntan', 'Analis Data', 'Apoteker', 'Barista', 'Desainer Grafis', 'Guru', 'Kasir', 'Koki', 'Kurir', 'Manajer Toko', 'Perawat', 'Programmer', 'Sales', 'Staf Gudang', 'Teknisi'],
  en: ['Accountant', 'Barista', 'Cashier', 'Chef', 'Courier', 'Data Analyst', 'Designer', 'Electrician', 'Engineer', 'Nurse', 'Office Manager', 'Pharmacist', 'Sales Assistant', 'Store Manager', 'Teacher', 'Technician'],
};
const PRODUCTS = {
  id: ['Kopi Bubuk 200 g', 'Teh Celup 25 pcs', 'Kaus Polos', 'Kemeja Batik', 'Sandal Kulit', 'Botol Minum 750 ml', 'Buku Tulis', 'Pulpen Hitam', 'Tas Kanvas', 'Lampu Meja', 'Payung Lipat', 'Sambal Botol', 'Keripik Singkong', 'Sabun Cair', 'Topi Rajut', 'Kabel USB-C'],
  en: ['Ground Coffee 250 g', 'Green Tea 25 bags', 'Plain T-Shirt', 'Denim Jacket', 'Leather Belt', 'Water Bottle 750 ml', 'Notebook', 'Black Pen', 'Canvas Bag', 'Desk Lamp', 'Umbrella', 'Hot Sauce', 'Potato Chips', 'Hand Soap', 'Wool Hat', 'USB-C Cable'],
};
const WORDS = {
  id: 'pagi hujan warung jalan rumah kopi teman pasar buku kota sawah pantai kerja lagu angin cerita taman sepeda malam bulan laut gunung sekolah makan duduk'.split(' '),
  en: 'morning river market window coffee friend paper street garden music story bridge winter summer table quiet light travel letter forest kitchen ocean school road'.split(' '),
};

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const orElse = (n: number | undefined, d: number) => (n !== undefined && Number.isFinite(n) ? n : d);

function luhnDigit(body: string): number {
  let sum = 0;
  for (let i = 0; i < body.length; i++) { let n = +body[body.length - 1 - i]; if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } sum += n; }
  return (10 - (sum % 10)) % 10;
}

export interface GenerateOptions { columns: Column[]; rows: number; lang: 'id' | 'en'; now: Date }

export function generateRows({ columns, rows, lang, now }: GenerateOptions, rng: Rng): Cell[][] {
  const int = (min: number, max: number) => randomInt(min, max, rng);
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)];
  const digits = (n: number) => Array.from({ length: n }, () => int(0, 9)).join('');
  const hex = (n: number) => Array.from({ length: n }, () => int(0, 15).toString(16)).join('');
  const people = NAMES[lang];
  const cities: readonly (readonly [string, string, string])[] = PLACES[lang].cities;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const lists = new Map(columns.filter(c => c.type === 'custom').map(c => [c, (c.list ?? '').split(/[,\n]/).map(s => s.trim()).filter(Boolean)]));
  const seen = new Map<string, number>();
  const n = Math.max(0, Math.min(MAX_ROWS, Math.floor(rows) || 0));

  const range = (c: Column, lo: number, hi: number): [number, number] => {
    const a = orElse(c.min, lo), b = orElse(c.max, Math.max(hi, orElse(c.min, lo)));
    return a <= b ? [a, b] : [b, a];
  };
  const whole = (c: Column, lo: number, hi: number) => {
    const [a, b] = range(c, lo, hi).map(v => Math.max(-1e9, Math.min(1e9, v)));
    return int(Math.ceil(a), Math.max(Math.ceil(a), Math.floor(b)));
  };
  const moment = (c: Column) => {
    const year = now.getFullYear();
    const [a, b] = range(c, year - 3, year).map(y => Math.max(1900, Math.min(2100, Math.round(y))));
    const from = Date.UTC(a, 0, 1), to = Date.UTC(b, 11, 31);
    // Nothing in the future unless a year was asked for.
    return from + int(0, Math.max(0, Math.floor(((c.max === undefined ? Math.min(to, today) : to) - from) / DAY))) * DAY;
  };

  return Array.from({ length: n }, (_, row) => {
    const male = int(0, 1) === 1;
    const first = pick<string>(male ? people.male : people.female), last = pick<string>(people.last);
    const [city, province, zone] = pick(cities);
    const handle = `${first}.${last}`.toLowerCase();
    const times = seen.get(handle) ?? 0;
    seen.set(handle, times + 1);
    const unique = `${handle}${times || ''}`;

    const value = (c: Column): Cell => {
      switch (c.type) {
        case 'rowNumber': return row + 1;
        case 'uuid': return `${hex(8)}-${hex(4)}-4${hex(3)}-${pick(['8', '9', 'a', 'b'])}${hex(3)}-${hex(12)}`;
        case 'fullName': return `${first} ${last}`;
        case 'firstName': return first;
        case 'lastName': return last;
        case 'gender': return lang === 'id' ? (male ? 'L' : 'P') : male ? 'male' : 'female';
        case 'email': return `${unique}@example.com`;
        case 'username': return unique.replace('.', '_');
        case 'phone': return lang === 'id' ? `0000-${digits(4)}-${digits(4)}` : `(${int(2, 9)}${digits(2)}) 555-01${digits(2)}`;
        case 'street': return lang === 'id' ? `Jl. ${pick<string>(PLACES.id.streets)} No. ${int(1, 150)}, RT ${String(int(1, 12)).padStart(2, '0')}/RW ${String(int(1, 10)).padStart(2, '0')}` : `${int(1, 9999)} ${pick<string>(PLACES.en.streets)}`;
        case 'city': return city;
        case 'province': return province;
        case 'postcode': return `${zone}${digits(3)}`;
        case 'company': { const w = pick<string>(NOUNS[lang]); const name = w[0].toUpperCase() + w.slice(1); return lang === 'id' ? `${pick(['PT', 'CV'])} Contoh ${name}` : `Example ${name} ${pick(['Ltd', 'Inc', 'LLC'])}`; }
        case 'job': return pick(JOBS[lang]);
        case 'product': return pick(PRODUCTS[lang]);
        case 'price': return lang === 'id' ? Math.round(whole(c, 5000, 500_000) / 500) * 500 : whole({ ...c, min: orElse(c.min, 1) * 100, max: orElse(c.max, 200) * 100 }, 100, 20_000) / 100;
        case 'integer': return whole(c, 1, 100);
        case 'decimal': { const [a, b] = range(c, 0, 100); return whole({ ...c, min: Math.max(-1e7, a) * 100, max: Math.min(1e7, b) * 100 }, 0, 10_000) / 100; }
        case 'boolean': return int(0, 1) === 1;
        case 'date': return isoDay(moment(c));
        case 'datetime': return `${isoDay(moment(c))} ${[int(0, 23), int(0, 59), int(0, 59)].map(x => String(x).padStart(2, '0')).join(':')}`;
        case 'word': return pick(WORDS[lang]);
        case 'sentence': { const s = Array.from({ length: int(5, 10) }, () => pick(WORDS[lang])).join(' '); return `${s[0].toUpperCase()}${s.slice(1)}.`; }
        case 'url': return `https://example.com/${pick(WORDS[lang])}-${int(1, 999)}`;
        case 'ip': return `${pick(['192.0.2', '198.51.100', '203.0.113'])}.${int(1, 254)}`;
        case 'color': return `#${hex(6)}`;
        case 'nik': return `00${digits(14)}`; // no province has code 00
        case 'card': { const body = `0000${digits(11)}`; return `${body}${(luhnDigit(body) + int(1, 9)) % 10}`.replace(/(\d{4})(?=\d)/g, '$1 '); } // wrong check digit, unknown network
        case 'custom': return lists.get(c)!.length ? pick(lists.get(c)!) : '';
      }
    };
    return columns.map(c => (c.blank && int(1, 100) <= c.blank ? null : value(c)));
  });
}

export function toCsv(columns: Column[], rows: Cell[][]): string {
  const cell = (v: Cell) => { const s = v === null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return `${[columns.map(c => c.name), ...rows].map(r => r.map(cell).join(',')).join('\r\n')}\r\n`;
}

export const toJson = (columns: Column[], rows: Cell[][]): string => `[\n${rows.map(r => `  {${columns.map((c, i) => `${JSON.stringify(c.name)}: ${JSON.stringify(r[i])}`).join(', ')}}`).join(',\n')}\n]\n`;

export interface SqlOptions { table: string; dialect: 'standard' | 'mysql'; create: boolean }
const RESERVED = new Set('all and as asc between by case check column create cross current date default delete desc distinct drop else end exists for foreign from full group having in index inner insert int integer into is join key left like limit not null number on or order outer primary references right row select set table then time timestamp to union unique update user using value values view when where with'.split(' '));

export function toSql(columns: Column[], rows: Cell[][], { table, dialect, create }: SqlOptions): string {
  const q = dialect === 'mysql' ? '`' : '"';
  const name = (s: string) => (/^[a-z_][a-z0-9_]*$/.test(s) && !RESERVED.has(s) ? s : `${q}${s.replaceAll(q, q + q)}${q}`);
  const cell = (v: Cell) => (v === null ? 'NULL' : typeof v === 'string' ? `'${(dialect === 'mysql' ? v.replace(/\\/g, '\\\\') : v).replace(/'/g, "''")}'` : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v));
  const kind = (t: FieldType) => (t === 'rowNumber' || t === 'integer' ? 'INTEGER' : t === 'price' || t === 'decimal' ? 'DECIMAL(12, 2)' : t === 'boolean' ? 'BOOLEAN' : t === 'date' ? 'DATE' : t === 'datetime' ? 'TIMESTAMP' : 'VARCHAR(255)');
  const out: string[] = [];
  if (create) out.push(`CREATE TABLE ${name(table)} (\n${columns.map(c => `  ${name(c.name)} ${kind(c.type)}`).join(',\n')}\n);`);
  for (let i = 0; i < rows.length; i += 500) {
    out.push(`INSERT INTO ${name(table)} (${columns.map(c => name(c.name)).join(', ')}) VALUES\n${rows.slice(i, i + 500).map(r => `  (${r.map(cell).join(', ')})`).join(',\n')};`);
  }
  return `${out.join('\n\n')}\n`;
}

export const PRESETS: { id: 'users' | 'orders' | 'staff'; columns: Column[] }[] = [
  { id: 'users', columns: [{ name: 'id', type: 'rowNumber' }, { name: 'name', type: 'fullName' }, { name: 'email', type: 'email' }, { name: 'phone', type: 'phone' }, { name: 'city', type: 'city' }, { name: 'created_at', type: 'datetime' }] },
  { id: 'orders', columns: [{ name: 'order_id', type: 'uuid' }, { name: 'customer', type: 'fullName' }, { name: 'product', type: 'product' }, { name: 'quantity', type: 'integer', min: 1, max: 5 }, { name: 'price', type: 'price' }, { name: 'status', type: 'custom', list: 'new, paid, sent, done' }, { name: 'ordered_on', type: 'date' }] },
  { id: 'staff', columns: [{ name: 'id', type: 'rowNumber' }, { name: 'full_name', type: 'fullName' }, { name: 'gender', type: 'gender' }, { name: 'job', type: 'job' }, { name: 'company', type: 'company' }, { name: 'address', type: 'street' }, { name: 'city', type: 'city' }, { name: 'postcode', type: 'postcode' }, { name: 'active', type: 'boolean' }] },
];
