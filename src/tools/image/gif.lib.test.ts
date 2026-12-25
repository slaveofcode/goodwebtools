import { describe, it, expect } from 'vitest';
import { composite, decodeGif, dropFrames, editGif, encodeGif, retime, resizeRgba, type EditOptions, type RgbaFrame } from './gif.lib';

const R = [255, 0, 0, 255], G = [0, 255, 0, 255], B = [0, 0, 255, 255], _ = [0, 0, 0, 0];
const px = (...c: number[][]) => Uint8ClampedArray.from(c.flat());
const shown = (bytes: Uint8Array) => [...composite(decodeGif(bytes))].map(f => f.data);
const DEFAULTS: EditOptions = { start: 0, end: Infinity, keepEvery: 1, speed: 1, reverse: false, plays: 0, colors: 256, lossy: 0 };

describe('encode and decode', () => {
  it('round-trips pixels, delays and the number of plays', () => {
    const frames: RgbaFrame[] = [{ data: px(R, G, B, R), delay: 10 }, { data: px(R, R, B, R), delay: 25 }];
    for (const plays of [0, 1, 4]) {
      const gif = encodeGif(frames, { width: 2, height: 2, plays, colors: 256, lossy: 0 });
      const d = decodeGif(gif);
      expect([d.width, d.height, d.plays]).toEqual([2, 2, plays]);
      expect(d.frames.map(f => f.delay)).toEqual([10, 25]);
      expect(shown(gif)).toEqual(frames.map(f => f.data));
    }
  });
  it('stores only the changed part of a frame', () => {
    const a = new Uint8ClampedArray(20 * 20 * 4).fill(255), b = a.slice();
    b.set(R, (5 * 20 + 7) * 4); b.set(R, (6 * 20 + 9) * 4);
    const d = decodeGif(encodeGif([{ data: a, delay: 10 }, { data: b, delay: 10 }], { width: 20, height: 20, plays: 0, colors: 256, lossy: 0 }));
    expect(d.frames[1]).toMatchObject({ x: 7, y: 5, w: 3, h: 2 });
  });
  it('clears pixels that become transparent', () => {
    const frames = [px(R, _, _, _), px(_, G, _, _), px(_, G, B, _), px(_, _, _, _), px(R, R, R, R)].map(data => ({ data, delay: 10 }));
    expect(shown(encodeGif(frames, { width: 2, height: 2, plays: 0, colors: 256, lossy: 0 }))).toEqual(frames.map(f => f.data));
  });
  it('survives long noisy frames (dictionary resets) with a full palette', () => {
    let s = 1;
    const data = new Uint8ClampedArray(120 * 90 * 4);
    for (let i = 0; i < data.length; i += 4) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      data.set([(s >> 16) & 0xe0, (s >> 8) & 0xe0, (s >> 20) & 0xc0, 255], i);
    }
    const out = shown(encodeGif([{ data, delay: 5 }], { width: 120, height: 90, plays: 0, colors: 256, lossy: 0 }))[0];
    let worst = 0;
    for (let i = 0; i < data.length; i++) worst = Math.max(worst, Math.abs(out[i] - data[i]));
    expect(worst).toBeLessThan(80); // 256 colours max, one slot kept for "unchanged"
    // decoded all the way to the last pixel
    expect(out[out.length - 1]).toBe(255);
  });
  it('lossy makes a grainy picture smaller and stays close to it', () => {
    let s = 7;
    const w = 100, data = new Uint8ClampedArray(w * w * 4);
    for (let i = 0; i < data.length; i += 4) { s = (s * 16807) % 2147483647; const v = 120 + (s % 12); data.set([v, v, v, 255], i); }
    const size = (lossy: number) => encodeGif([{ data, delay: 5 }], { width: w, height: w, plays: 0, colors: 64, lossy });
    const small = size(60);
    expect(small.length).toBeLessThan(size(0).length * 0.7);
    const out = shown(small)[0];
    expect(Math.max(...out.map((v, i) => Math.abs(v - data[i])))).toBeLessThan(40);
  });
});

describe('composite', () => {
  it('honours the disposal methods', () => {
    const f = (idx: number[], x: number, disposal: number) => ({ x, y: 0, w: idx.length, h: 1, delay: 10, disposal, transparent: 3, palette: [255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0], pixels: Uint8Array.from(idx) });
    const gif = { width: 3, height: 1, plays: 0, frames: [f([0, 0, 0], 0, 1), f([1], 1, 3), f([2], 0, 2), f([1], 2, 0)] };
    expect([...composite(gif)].map(x => x.data)).toEqual([px(R, R, R), px(R, G, R), px(B, R, R), px(_, R, G)]);
  });
});

it('reads interlaced frames and tolerates a cut-off file', () => {
  // 1×5 interlaced: rows are stored as 0, 4, 2, 1, 3
  const head = [...'GIF89a'].map(c => c.charCodeAt(0));
  const gif = Uint8Array.from([...head, 1, 0, 5, 0, 0x81, 0, 0, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0x2c, 0, 0, 0, 0, 1, 0, 5, 0, 0x40, 2,
    // clear(4) after every two pixels keeps all codes at 3 bits; 5 is the end
    4, ...pack([4, 0, 1, 4, 2, 3, 4, 0, 5], 3), 0, 0x3b]);
  expect([...decodeGif(gif).frames[0].pixels]).toEqual([0, 3, 2, 0, 1]);
  const whole = encodeGif([{ data: px(R, G, B, R), delay: 10 }, { data: px(G, G, G, G), delay: 10 }], { width: 2, height: 2, plays: 0, colors: 256, lossy: 0 });
  expect(decodeGif(whole.slice(0, whole.length - 6)).frames.length).toBeGreaterThanOrEqual(1);
  expect(() => decodeGif(Uint8Array.from([1, 2, 3]))).toThrow('not a GIF');
});
function pack(codes: number[], bits: number) {
  const out: number[] = []; let acc = 0, n = 0;
  for (const c of codes) { acc |= c << n; n += bits; while (n >= 8) { out.push(acc & 255); acc >>= 8; n -= 8; } }
  if (n) out.push(acc);
  return out;
}

describe('timing', () => {
  it('keeps the total time when frames are dropped', () => {
    expect(dropFrames([0, 1, 2, 3, 4].map(i => ({ i, delay: 10 })), 2)).toEqual([{ i: 0, delay: 20 }, { i: 2, delay: 20 }, { i: 4, delay: 10 }]);
  });
  it('speeds up, and skips frames instead of going under 2/100 s', () => {
    expect(retime([10, 10], 2)).toEqual([5, 5]);
    expect(retime([10, 10], 0.5)).toEqual([20, 20]);
    const fast = retime(Array(40).fill(4), 4); // wants 1/100 s each
    expect(fast.reduce((a, b) => a + b, 0)).toBe(40);
    expect(fast.every(d => d === 0 || d >= 2)).toBe(true);
  });
  it('treats 0 and 1 as browsers do: a tenth of a second', () => {
    const gif = encodeGif([{ data: px(R), delay: 0 }, { data: px(G), delay: 3 }], { width: 1, height: 1, plays: 0, colors: 4, lossy: 0 });
    expect(decodeGif(gif).frames.map(f => f.delay)).toEqual([10, 3]);
  });
});

describe('resizeRgba', () => {
  it('averages when shrinking and ignores the colour of transparent pixels', () => {
    expect([...resizeRgba(px([0, 0, 0, 255], [200, 200, 200, 255]), 2, 1, 1, 1)]).toEqual([100, 100, 100, 255]);
    expect([...resizeRgba(px(R, _), 2, 1, 1, 1)].slice(0, 3)).toEqual([255, 0, 0]);
  });
  it('enlarges to the asked size', () => {
    const out = resizeRgba(px(R, B), 2, 1, 4, 2);
    expect(out.length).toBe(4 * 2 * 4);
    expect([...out.slice(0, 4)]).toEqual(R);
    expect([...out.slice(-4)]).toEqual(B);
  });
});

describe('editGif', () => {
  const src = encodeGif([R, G, B, R].map((c, i) => ({ data: px(c, c, c, i % 2 ? _ : c), delay: 10 })), { width: 2, height: 2, plays: 0, colors: 256, lossy: 0 });
  it('trims, reverses, crops and sets the plays', () => {
    const out = editGif(src, { ...DEFAULTS, start: 0, end: 2, reverse: true, plays: 3, crop: { x: 1, y: 0, w: 1, h: 2 } });
    const d = decodeGif(out.bytes);
    expect([d.width, d.height, d.plays, d.frames.length]).toEqual([1, 2, 3, 3]);
    expect(shown(out.bytes)).toEqual([px(B, B), px(G, _), px(R, R)]);
    expect(out).toMatchObject({ width: 1, height: 2, frames: 3, duration: 30 });
  });
  it('resizes and drops frames', () => {
    const out = editGif(src, { ...DEFAULTS, width: 4, height: 4, keepEvery: 2 });
    expect(out).toMatchObject({ width: 4, height: 4, frames: 2, duration: 40 });
  });
  it('changes nothing visible with the default options', () => {
    expect(shown(editGif(src, DEFAULTS).bytes)).toEqual(shown(src));
  });
});
