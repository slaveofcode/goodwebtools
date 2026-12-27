/**
 * Areas, perimeters, volumes and surfaces of common shapes, land units, and simple
 * material estimates (paint, tiles, concrete). Lengths go in and come out in one unit. Pure.
 */
import type { Lang } from '@/i18n/config';

type Text = Record<Lang, string>;
export interface ShapeField { key: string; label: Text; start: number; kind?: 'angle' | 'count' }
export interface Measures { area?: number; perimeter?: number; arc?: number; volume?: number; surface?: number; lateral?: number; slant?: number }
export type ShapeError = 'positive' | 'triangle' | 'inner' | 'angle' | 'sides' | 'large';
export interface Shape { id: string; dim: 2 | 3; name: Text; fields: ShapeField[]; formulas: Text[]; calc: (v: Record<string, number>) => Measures | ShapeError }

const PI = Math.PI, { sqrt, hypot } = Math;
const F = (key: string, en: string, id: string, start: number, kind?: ShapeField['kind']): ShapeField => ({ key, label: { en, id }, start, kind });
const T = (en: string, id: string): Text => ({ en, id });
/** Heron's formula; null when the three sides cannot close. */
const heron = (a: number, b: number, c: number): number | null => { const s = (a + b + c) / 2, q = s * (s - a) * (s - b) * (s - c); return q > 0 && a + b > c && a + c > b && b + c > a ? sqrt(q) : null; };

export const SHAPES: Shape[] = [
  { id: 'square', dim: 2, name: T('Square', 'Persegi'), fields: [F('s', 'Side s', 'Sisi s', 5)], formulas: [T('Area = s × s', 'Luas = s × s'), T('Perimeter = 4 × s', 'Keliling = 4 × s')], calc: ({ s }) => ({ area: s * s, perimeter: 4 * s }) },
  { id: 'rectangle', dim: 2, name: T('Rectangle', 'Persegi panjang'), fields: [F('l', 'Length l', 'Panjang p', 8), F('w', 'Width w', 'Lebar l', 5)], formulas: [T('Area = l × w', 'Luas = p × l'), T('Perimeter = 2 × (l + w)', 'Keliling = 2 × (p + l)')], calc: ({ l, w }) => ({ area: l * w, perimeter: 2 * (l + w) }) },
  { id: 'triangle', dim: 2, name: T('Triangle (base and height)', 'Segitiga (alas dan tinggi)'), fields: [F('b', 'Base b', 'Alas a', 6), F('h', 'Height h', 'Tinggi t', 4)], formulas: [T('Area = ½ × b × h', 'Luas = ½ × a × t')], calc: ({ b, h }) => ({ area: (b * h) / 2 }) },
  { id: 'triangle3', dim: 2, name: T('Triangle (three sides)', 'Segitiga (tiga sisi)'), fields: [F('a', 'Side a', 'Sisi a', 3), F('b', 'Side b', 'Sisi b', 4), F('c', 'Side c', 'Sisi c', 5)], formulas: [T('s = (a + b + c) ÷ 2', 's = (a + b + c) ÷ 2'), T('Area = √(s(s − a)(s − b)(s − c))', 'Luas = √(s(s − a)(s − b)(s − c))'), T('Perimeter = a + b + c', 'Keliling = a + b + c')], calc: ({ a, b, c }) => { const area = heron(a, b, c); return area === null ? 'triangle' : { area, perimeter: a + b + c }; } },
  { id: 'circle', dim: 2, name: T('Circle', 'Lingkaran'), fields: [F('r', 'Radius r', 'Jari-jari r', 7)], formulas: [T('Area = π × r²', 'Luas = π × r²'), T('Circumference = 2 × π × r', 'Keliling = 2 × π × r')], calc: ({ r }) => ({ area: PI * r * r, perimeter: 2 * PI * r }) },
  { id: 'trapezoid', dim: 2, name: T('Trapezoid', 'Trapesium'), fields: [F('a', 'Parallel side a', 'Sisi sejajar a', 10), F('b', 'Parallel side b', 'Sisi sejajar b', 6), F('h', 'Height h', 'Tinggi t', 4)], formulas: [T('Area = ½ × (a + b) × h', 'Luas = ½ × (a + b) × t')], calc: ({ a, b, h }) => ({ area: ((a + b) * h) / 2 }) },
  { id: 'parallelogram', dim: 2, name: T('Parallelogram', 'Jajar genjang'), fields: [F('b', 'Base b', 'Alas a', 9), F('h', 'Height h', 'Tinggi t', 5)], formulas: [T('Area = b × h', 'Luas = a × t')], calc: ({ b, h }) => ({ area: b * h }) },
  { id: 'rhombus', dim: 2, name: T('Rhombus', 'Belah ketupat'), fields: [F('d1', 'Diagonal d₁', 'Diagonal d₁', 6), F('d2', 'Diagonal d₂', 'Diagonal d₂', 8)], formulas: [T('Area = ½ × d₁ × d₂', 'Luas = ½ × d₁ × d₂'), T('Perimeter = 2 × √(d₁² + d₂²)', 'Keliling = 2 × √(d₁² + d₂²)')], calc: ({ d1, d2 }) => ({ area: (d1 * d2) / 2, perimeter: 2 * hypot(d1, d2) }) },
  { id: 'kite', dim: 2, name: T('Kite', 'Layang-layang'), fields: [F('d1', 'Diagonal d₁', 'Diagonal d₁', 6), F('d2', 'Diagonal d₂', 'Diagonal d₂', 10)], formulas: [T('Area = ½ × d₁ × d₂', 'Luas = ½ × d₁ × d₂')], calc: ({ d1, d2 }) => ({ area: (d1 * d2) / 2 }) },
  { id: 'ellipse', dim: 2, name: T('Ellipse', 'Elips'), fields: [F('a', 'Half the long axis a', 'Setengah sumbu panjang a', 6), F('b', 'Half the short axis b', 'Setengah sumbu pendek b', 4)], formulas: [T('Area = π × a × b', 'Luas = π × a × b'), T('Perimeter ≈ π(3(a + b) − √((3a + b)(a + 3b)))', 'Keliling ≈ π(3(a + b) − √((3a + b)(a + 3b)))')], calc: ({ a, b }) => ({ area: PI * a * b, perimeter: PI * (3 * (a + b) - sqrt((3 * a + b) * (a + 3 * b))) }) },
  { id: 'sector', dim: 2, name: T('Circle sector', 'Juring lingkaran'), fields: [F('r', 'Radius r', 'Jari-jari r', 6), F('angle', 'Angle α (degrees)', 'Sudut α (derajat)', 60, 'angle')], formulas: [T('Area = α ÷ 360 × π × r²', 'Luas = α ÷ 360 × π × r²'), T('Arc = α ÷ 360 × 2 × π × r', 'Busur = α ÷ 360 × 2 × π × r')], calc: ({ r, angle }) => { const arc = (angle / 180) * PI * r; return { area: (arc * r) / 2, arc, perimeter: arc + 2 * r }; } },
  { id: 'polygon', dim: 2, name: T('Regular polygon', 'Segi-n beraturan'), fields: [F('n', 'Number of sides n', 'Banyak sisi n', 6, 'count'), F('s', 'Side s', 'Panjang sisi s', 4)], formulas: [T('Area = n × s² ÷ (4 × tan(180° ÷ n))', 'Luas = n × s² ÷ (4 × tan(180° ÷ n))'), T('Perimeter = n × s', 'Keliling = n × s')], calc: ({ n, s }) => ({ area: (n * s * s) / (4 * Math.tan(PI / n)), perimeter: n * s }) },
  { id: 'ring', dim: 2, name: T('Ring', 'Cincin (lingkaran berlubang)'), fields: [F('R', 'Outer radius R', 'Jari-jari luar R', 5), F('r', 'Inner radius r', 'Jari-jari dalam r', 3)], formulas: [T('Area = π × (R² − r²)', 'Luas = π × (R² − r²)')], calc: ({ R, r }) => ({ area: PI * (R - r) * (R + r) }) },
  { id: 'land', dim: 2, name: T('Plot of land with 4 sides', 'Tanah 4 sisi tidak beraturan'), fields: [F('a', 'Side a', 'Sisi a', 20), F('b', 'Side b', 'Sisi b', 12), F('c', 'Side c', 'Sisi c', 18), F('d', 'Side d', 'Sisi d', 14), F('e', 'Diagonal e, between a–b and c–d', 'Diagonal e, memisahkan a–b dan c–d', 24)], formulas: [T('Area = triangle (a, b, e) + triangle (c, d, e)', 'Luas = segitiga (a, b, e) + segitiga (c, d, e)'), T('Each triangle with s = half its perimeter: √(s(s − a)(s − b)(s − e))', 'Tiap segitiga dengan s = setengah kelilingnya: √(s(s − a)(s − b)(s − e))')], calc: ({ a, b, c, d, e }) => { const p = heron(a, b, e), q = heron(c, d, e); return p === null || q === null ? 'triangle' : { area: p + q, perimeter: a + b + c + d }; } },

  { id: 'cube', dim: 3, name: T('Cube', 'Kubus'), fields: [F('s', 'Edge s', 'Rusuk s', 5)], formulas: [T('Volume = s³', 'Volume = s³'), T('Surface = 6 × s²', 'Luas permukaan = 6 × s²')], calc: ({ s }) => ({ volume: s ** 3, surface: 6 * s * s }) },
  { id: 'cuboid', dim: 3, name: T('Box (cuboid)', 'Balok'), fields: [F('l', 'Length l', 'Panjang p', 6), F('w', 'Width w', 'Lebar l', 4), F('h', 'Height h', 'Tinggi t', 3)], formulas: [T('Volume = l × w × h', 'Volume = p × l × t'), T('Surface = 2 × (lw + lh + wh)', 'Luas permukaan = 2 × (pl + pt + lt)')], calc: ({ l, w, h }) => ({ volume: l * w * h, surface: 2 * (l * w + l * h + w * h) }) },
  { id: 'cylinder', dim: 3, name: T('Cylinder', 'Tabung'), fields: [F('r', 'Radius r', 'Jari-jari r', 3), F('h', 'Height h', 'Tinggi t', 10)], formulas: [T('Volume = π × r² × h', 'Volume = π × r² × t'), T('Surface = 2 × π × r × (r + h)', 'Luas permukaan = 2 × π × r × (r + t)')], calc: ({ r, h }) => ({ volume: PI * r * r * h, lateral: 2 * PI * r * h, surface: 2 * PI * r * (r + h) }) },
  { id: 'cone', dim: 3, name: T('Cone', 'Kerucut'), fields: [F('r', 'Radius r', 'Jari-jari r', 3), F('h', 'Height h', 'Tinggi t', 4)], formulas: [T('Volume = ⅓ × π × r² × h', 'Volume = ⅓ × π × r² × t'), T('Surface = π × r × (r + m), with slant m = √(r² + h²)', 'Luas permukaan = π × r × (r + m), dengan garis pelukis m = √(r² + t²)')], calc: ({ r, h }) => { const slant = hypot(r, h); return { volume: (PI * r * r * h) / 3, lateral: PI * r * slant, surface: PI * r * (r + slant), slant }; } },
  { id: 'sphere', dim: 3, name: T('Sphere', 'Bola'), fields: [F('r', 'Radius r', 'Jari-jari r', 3)], formulas: [T('Volume = 4⁄3 × π × r³', 'Volume = 4⁄3 × π × r³'), T('Surface = 4 × π × r²', 'Luas permukaan = 4 × π × r²')], calc: ({ r }) => ({ volume: (4 / 3) * PI * r ** 3, surface: 4 * PI * r * r }) },
  { id: 'hemisphere', dim: 3, name: T('Half sphere', 'Setengah bola'), fields: [F('r', 'Radius r', 'Jari-jari r', 3)], formulas: [T('Volume = 2⁄3 × π × r³', 'Volume = 2⁄3 × π × r³'), T('Surface with the flat side = 3 × π × r²', 'Luas permukaan dengan alas = 3 × π × r²')], calc: ({ r }) => ({ volume: (2 / 3) * PI * r ** 3, lateral: 2 * PI * r * r, surface: 3 * PI * r * r }) },
  { id: 'pyramid', dim: 3, name: T('Pyramid (rectangular base)', 'Limas segi empat'), fields: [F('l', 'Base length l', 'Panjang alas p', 6), F('w', 'Base width w', 'Lebar alas l', 6), F('h', 'Height h', 'Tinggi t', 4)], formulas: [T('Volume = ⅓ × l × w × h', 'Volume = ⅓ × p × l × t'), T('Surface = l × w + l × √((w ÷ 2)² + h²) + w × √((l ÷ 2)² + h²)', 'Luas permukaan = p × l + p × √((l ÷ 2)² + t²) + l × √((p ÷ 2)² + t²)')], calc: ({ l, w, h }) => { const lateral = l * hypot(w / 2, h) + w * hypot(l / 2, h); return { volume: (l * w * h) / 3, lateral, surface: l * w + lateral }; } },
  { id: 'prism', dim: 3, name: T('Triangular prism', 'Prisma segitiga'), fields: [F('a', 'Triangle side a', 'Sisi segitiga a', 3), F('b', 'Triangle side b', 'Sisi segitiga b', 4), F('c', 'Triangle side c', 'Sisi segitiga c', 5), F('h', 'Prism length h', 'Tinggi prisma t', 10)], formulas: [T('Volume = triangle area × h', 'Volume = luas segitiga × t'), T('Surface = 2 × triangle area + (a + b + c) × h', 'Luas permukaan = 2 × luas segitiga + (a + b + c) × t')], calc: ({ a, b, c, h }) => { const base = heron(a, b, c); if (base === null) return 'triangle'; const lateral = (a + b + c) * h; return { volume: base * h, lateral, surface: 2 * base + lateral }; } },
  { id: 'frustum', dim: 3, name: T('Bucket shape (frustum of a cone)', 'Ember (kerucut terpancung)'), fields: [F('R', 'Large radius R', 'Jari-jari besar R', 15), F('r', 'Small radius r', 'Jari-jari kecil r', 10), F('h', 'Height h', 'Tinggi t', 30)], formulas: [T('Volume = ⅓ × π × h × (R² + R × r + r²)', 'Volume = ⅓ × π × t × (R² + R × r + r²)'), T('Surface = π × (R + r) × √((R − r)² + h²) + π × (R² + r²)', 'Luas permukaan = π × (R + r) × √((R − r)² + t²) + π × (R² + r²)')], calc: ({ R, r, h }) => { const slant = hypot(R - r, h), lateral = PI * (R + r) * slant; return { volume: (PI * h * (R * R + R * r + r * r)) / 3, lateral, surface: lateral + PI * (R * R + r * r), slant }; } },
  { id: 'pipe', dim: 3, name: T('Pipe (hollow cylinder)', 'Pipa (tabung berongga)'), fields: [F('R', 'Outer radius R', 'Jari-jari luar R', 5), F('r', 'Inner radius r', 'Jari-jari dalam r', 4), F('h', 'Length h', 'Panjang t', 10)], formulas: [T('Volume of the material = π × (R² − r²) × h', 'Volume bahannya = π × (R² − r²) × t'), T('Surface = 2 × π × (R + r) × (h + R − r)', 'Luas permukaan = 2 × π × (R + r) × (t + R − r)')], calc: ({ R, r, h }) => ({ volume: PI * (R - r) * (R + r) * h, surface: 2 * PI * (R + r) * (h + R - r) }) },
];

export function measure(id: string, v: Record<string, number>): Measures | ShapeError {
  const shape = SHAPES.find(s => s.id === id)!;
  for (const f of shape.fields) {
    const x = v[f.key];
    if (!(x > 0)) return 'positive';
    if (x > 1e12) return 'large';
    if (f.kind === 'angle' && x > 360) return 'angle';
    if (f.kind === 'count' && !(Number.isInteger(x) && x >= 3 && x <= 1000)) return 'sides';
  }
  if ((id === 'ring' || id === 'pipe') && v.r >= v.R) return 'inner';
  return shape.calc(v);
}

/** Metres in one unit. */
export const LENGTH_UNITS = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144 } as const;
export type LengthUnit = keyof typeof LENGTH_UNITS;
/** 3.75 m × 3.75 m, the size usually given for one ubin (also called ru, tumbak or bata). Local custom differs. */
export const UBIN_M2 = 14.0625;

export const areaIn = (m2: number, ubin: number) => [
  { id: 'cm2', symbol: 'cm²', value: m2 * 1e4 }, { id: 'm2', symbol: 'm²', value: m2 }, { id: 'are', symbol: 'are', value: m2 / 100 }, { id: 'ha', symbol: 'ha', value: m2 / 1e4 },
  { id: 'ubin', symbol: 'ubin / bata / tumbak', value: ubin > 0 ? m2 / ubin : NaN }, { id: 'ft2', symbol: 'ft²', value: m2 / 0.09290304 }, { id: 'acre', symbol: 'acre', value: m2 / 4046.8564224 },
];
export const volumeIn = (m3: number) => [
  { id: 'cm3', symbol: 'cm³ (ml)', value: m3 * 1e6 }, { id: 'l', symbol: 'L (dm³)', value: m3 * 1000 }, { id: 'm3', symbol: 'm³', value: m3 }, { id: 'ft3', symbol: 'ft³', value: m3 / 0.028316846592 }, { id: 'gal', symbol: 'gal (US)', value: m3 / 0.003785411784 },
];

/** Round up, ignoring the tiny excess that binary fractions leave behind. */
const up = (n: number) => Math.ceil(n - 1e-9);
const ok = (...v: number[]) => v.every(x => Number.isFinite(x) && x > 0 && x < 1e12);

export function paint(p: { area: number; openings: number; coats: number; coverage: number; waste: number; can: number }) {
  const net = p.area - p.openings;
  if (!ok(net, p.coats, p.coverage, p.can) || p.waste < 0 || p.openings < 0) return null;
  const litres = ((net * p.coats) / p.coverage) * (1 + p.waste / 100);
  return { net, litres, cans: up(litres / p.can) };
}

/** Tile sizes in cm, area in m². */
export function tiles(p: { area: number; tileW: number; tileH: number; waste: number; perBox: number }) {
  if (!ok(p.area, p.tileW, p.tileH, p.perBox) || p.waste < 0) return null;
  const one = (p.tileW * p.tileH) / 1e4, exact = Number((p.area / one).toPrecision(12)), count = up(exact * (1 + p.waste / 100)), boxes = up(count / p.perBox);
  return { exact, count, boxes, coverage: Number((boxes * p.perBox * one).toPrecision(12)) };
}

/** Materials for 1 m³, SNI 7394:2008 sections 6.5–6.10: cement, sand, gravel in kg and water in litres. */
export const CONCRETE_MIX = {
  K175: [326, 760, 1029, 215], K200: [352, 731, 1031, 215], K225: [371, 698, 1047, 215], K250: [384, 692, 1039, 215], K275: [406, 684, 1026, 215], K300: [413, 681, 1021, 215],
} as const;
export type Grade = keyof typeof CONCRETE_MIX;
export function concrete(p: { volume: number; grade: Grade; waste: number; sack: number }) {
  if (!ok(p.volume, p.sack) || p.waste < 0) return null;
  const volume = p.volume * (1 + p.waste / 100), [cement, sand, gravel, water] = CONCRETE_MIX[p.grade].map(k => k * volume);
  // Bulk densities from the same standard: sand 1,400 and gravel 1,350 kg/m³.
  return { volume, cement, sand, gravel, water, sacks: up(cement / p.sack), sandM3: sand / 1400, gravelM3: gravel / 1350 };
}
