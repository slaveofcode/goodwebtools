import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { crc32, paperDpi, pixelsFor, printSize, readDpi, setDpi } from './dpi.lib';

const bytes = (...a: (number | string | number[])[]) => Uint8Array.from(a.flatMap(x => (typeof x === 'string' ? [...x].map(c => c.charCodeAt(0)) : x)));
const SOF = [0xff, 0xc0, 0, 11, 8, 0, 200, 1, 44, 1, 1, 0x11, 0]; // 300 x 200
const SCAN = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 1, 2, 3, 0xff, 0, 9, 0xff, 0xd9];
const JFIF = (unit: number, x: number, y = x) => [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, unit, x >> 8, x & 255, y >> 8, y & 255, 0, 0];
/** Little-endian Exif with Orientation, and X/Y resolution when given. */
function exif(res?: [number, number, number]) {
  const n = res ? 4 : 1, head = 8 + 2 + n * 12 + 4, t = new Uint8Array(head + (res ? 16 : 0)), v = new DataView(t.buffer);
  t.set([0x49, 0x49, 42, 0, 8, 0, 0, 0]); v.setUint16(8, n, true);
  const put = (i: number, tag: number, type: number, value: number) => { const p = 10 + i * 12; v.setUint16(p, tag, true); v.setUint16(p + 2, type, true); v.setUint32(p + 4, 1, true); if (type === 3) v.setUint16(p + 8, value, true); else v.setUint32(p + 8, value, true); };
  put(0, 0x112, 3, 6);
  if (res) { put(1, 0x11a, 5, head); put(2, 0x11b, 5, head + 8); put(3, 0x128, 3, res[2]); [0, 8].forEach(o => { v.setUint32(head + o, res[0], true); v.setUint32(head + o + 4, res[1], true); }); }
  return [0xff, 0xe1, 0, t.length + 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...t];
}
const chunk = (type: string, data: number[]) => { const body = bytes(type, data), c = crc32(body); return [0, 0, data.length >> 8, data.length & 255, ...body, c >>> 24, (c >> 16) & 255, (c >> 8) & 255, c & 255]; };
const PNG = (...extra: number[][]) => bytes([137, 80, 78, 71, 13, 10, 26, 10], chunk('IHDR', [0, 0, 1, 44, 0, 0, 0, 200, 8, 2, 0, 0, 0]), ...extra, chunk('IDAT', [1, 2, 3]), chunk('IEND', []));

describe('crc32', () => it('gives the known check value', () => expect(crc32(bytes('123456789'))).toBe(0xcbf43926)));

describe('JPEG', () => {
  it('reads DPI from JFIF, in dots per inch or per cm', () => {
    expect(readDpi(bytes([0xff, 0xd8], JFIF(1, 72), SOF, SCAN))).toEqual({ type: 'jpeg', width: 300, height: 200, x: 72, y: 72 });
    expect(readDpi(bytes([0xff, 0xd8], JFIF(2, 118), SOF, SCAN))).toMatchObject({ x: 299.72, y: 299.72 });
    expect(readDpi(bytes([0xff, 0xd8], JFIF(0, 1), SOF, SCAN))).toMatchObject({ x: null, y: null });
  });
  it('changes only the density and leaves every picture byte as it is', () => {
    const a = bytes([0xff, 0xd8], JFIF(1, 72), SOF, SCAN), b = setDpi(a, 300);
    expect(b).toEqual(bytes([0xff, 0xd8], JFIF(1, 300), SOF, SCAN)); expect(a[14]).toBe(0);
  });
  it('adds the marker when it is missing, before Exif, and keeps the rotation', () => {
    const b = setDpi(bytes([0xff, 0xd8], exif(), SOF, SCAN), 150);
    expect([...b.slice(0, 20)]).toEqual([0xff, 0xd8, ...JFIF(1, 150)]);
    expect([...b.slice(20)]).toEqual([...exif(), ...SOF, ...SCAN]);
    expect(readDpi(b)).toMatchObject({ x: 150, y: 150 });
  });
  it('changes Exif resolution too, so programs do not disagree', () => {
    const b = setDpi(bytes([0xff, 0xd8], JFIF(1, 72), exif([72, 1, 2]), SOF, SCAN), 300);
    expect(b).toEqual(bytes([0xff, 0xd8], JFIF(1, 300), exif([300, 1, 2]), SOF, SCAN));
    // centimetres become inches
    expect(readDpi(setDpi(bytes([0xff, 0xd8], exif([118, 1, 3]), SOF, SCAN), 200))).toMatchObject({ x: 200 });
    expect(readDpi(bytes([0xff, 0xd8], exif([118, 1, 3]), SOF, SCAN))).toMatchObject({ x: 299.72 });
  });
});

describe('PNG', () => {
  it('adds pHYs with the right number of dots per metre and a right checksum', () => {
    const b = setDpi(PNG(), 300);
    // 300 / 0.0254 = 11811.02
    expect(b).toEqual(PNG(chunk('pHYs', [0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1])));
    expect(readDpi(b)).toEqual({ type: 'png', width: 300, height: 200, x: 300, y: 300 });
  });
  it('replaces one that is there', () => {
    const b = setDpi(setDpi(PNG(), 300), 72);
    expect(b).toEqual(PNG(chunk('pHYs', [0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1]))); // 2835, what design programs write for 72
    expect(readDpi(b)).toMatchObject({ x: 72 });
  });
  it('reads none from a PNG without it', () => expect(readDpi(PNG())).toMatchObject({ x: null }));
});

describe('other files', () => {
  it('are refused', () => {
    for (const f of [new Uint8Array(0), bytes('RIFF'), bytes([0xff, 0xd8, 0xff]), new Uint8Array(readFileSync('e2e/fixtures/a.pdf'))]) { expect(readDpi(f)).toBeNull(); expect(() => setDpi(f, 300)).toThrow(); }
  });
});

describe('print size', () => {
  it('pixels and DPI to paper and back', () => {
    expect(printSize(3000, 300, 'in')).toBe(10); expect(printSize(3000, 300, 'cm')).toBeCloseTo(25.4, 9);
    expect(pixelsFor(21, 300, 'cm')).toBe(2480); expect(pixelsFor(29.7, 300, 'cm')).toBe(3508); // A4
    expect(pixelsFor(4, 300, 'cm')).toBe(472); expect(pixelsFor(6, 300, 'cm')).toBe(709); // 4 x 6 cm photo
    expect(printSize(100, 0, 'cm')).toBeNull(); expect(pixelsFor(-1, 300, 'cm')).toBeNull(); expect(pixelsFor(NaN, 300, 'in')).toBeNull();
  });
});

describe('paperDpi', () => {
  it('is the DPI when the picture fills the paper, either way round', () => {
    // 3000x2000 on 10x15 cm: 3000/(15/2.54) = 508
    expect(paperDpi(3000, 2000, 10, 15)).toBe(508); expect(paperDpi(2000, 3000, 10, 15)).toBe(508);
    // square on A4: the long side decides (edges are cut)
    expect(paperDpi(1000, 1000, 21, 29.7)).toBe(86);
  });
});
