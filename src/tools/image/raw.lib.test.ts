import { describe, it, expect } from 'vitest';
import { dcrawArgs, decodePpm, rawOutName, isRawName, parseIdentifySize, ppmSize, chooseHalf, exceedsPixelBudget, megapixels, developRaw, RawTooLargeError } from './raw.lib';

const ascii = (s: string) => [...new TextEncoder().encode(s)];

describe('dcrawArgs', () => {
  it('uses camera white balance and names the PPM after the input', () => {
    expect(dcrawArgs('a.dng', { wb: 'camera' })).toEqual({ args: ['-w', 'a.dng'], outName: 'a.dng.ppm' });
  });
  it('supports auto white balance and half size', () => {
    expect(dcrawArgs('a.dng', { half: true, wb: 'auto' }).args).toEqual(['-a', '-h', 'a.dng']);
  });
});

describe('decodePpm', () => {
  it('decodes a binary P6 into RGBA with opaque alpha', () => {
    const img = decodePpm(new Uint8Array([...ascii('P6\n2 1\n255\n'), 1, 2, 3, 4, 5, 6]));
    expect(img.width).toBe(2);
    expect(img.height).toBe(1);
    expect([...img.data]).toEqual([1, 2, 3, 255, 4, 5, 6, 255]);
  });
  it('skips header comments', () => {
    const img = decodePpm(new Uint8Array([...ascii('P6\n# made by dcraw\n1 1\n255\n'), 9, 8, 7]));
    expect([...img.data]).toEqual([9, 8, 7, 255]);
  });
  it('throws on a P3 header', () => {
    expect(() => decodePpm(new Uint8Array(ascii('P3\n1 1\n255\n1 2 3')))).toThrow('Not a PPM image');
  });
  it('throws when the pixel data is truncated', () => {
    expect(() => decodePpm(new Uint8Array([...ascii('P6\n2 2\n255\n'), 1, 2, 3]))).toThrow(/truncated/i);
  });
});

describe('names', () => {
  it('recognises RAW names and swaps the extension', () => {
    expect(isRawName('IMG_0001.CR2')).toBe(true);
    expect(isRawName('photo.jpg')).toBe(false);
    expect(rawOutName('IMG_0001.CR2', 'jpg')).toBe('IMG_0001.jpg');
    expect(rawOutName('a.dng', 'png')).toBe('a.png');
  });
});

describe('RAW pixel budget', () => {
  const ppm = (w: number, h: number) => new Uint8Array([...ascii(`P6\n${w} ${h}\n255\n`), ...new Array(w * h * 3).fill(7)]);
  const header = (w: number, h: number) => new Uint8Array(ascii(`P6\n${w} ${h}\n255\n`));

  it('reads raw-identify -s output', () => {
    expect(parseIdentifySize('b.dng\tGoodWebTools\tFixture\t64\t48\n')).toEqual({ width: 64, height: 48 });
    expect(parseIdentifySize('Cannot decode x.dng: Input/output error')).toBeNull();
    expect(parseIdentifySize('')).toBeNull();
  });

  it('reads the PPM header without decoding', () => {
    expect(ppmSize(header(8000, 6000))).toEqual({ width: 8000, height: 6000 });
    expect(ppmSize(new Uint8Array(ascii('nope')))).toBeNull();
  });

  it('switches phones to half size above 24 MP only', () => {
    const big = { width: 8160, height: 6120 }; // 50 MP
    const ok = { width: 6000, height: 4000 }; // 24 MP
    expect(chooseHalf(big, true, false)).toEqual({ half: true, auto: true });
    expect(chooseHalf(ok, true, false)).toEqual({ half: false, auto: false });
    expect(chooseHalf(big, false, false)).toEqual({ half: false, auto: false });
    expect(chooseHalf(big, true, true)).toEqual({ half: true, auto: false });
    expect(chooseHalf(null, true, false)).toEqual({ half: false, auto: false });
    expect(exceedsPixelBudget(big, true)).toBe(true);
    expect(exceedsPixelBudget(ok, true)).toBe(false);
    expect(exceedsPixelBudget(big, false)).toBe(false);
    expect(megapixels(big)).toBe(49.9);
  });

  it('develops a large photo at half size on a phone', async () => {
    const calls: string[][] = [];
    const run = async (cmd: string, args: string[]) => {
      calls.push([cmd, ...args]);
      const files: Record<string, Uint8Array> = cmd === 'raw-identify' ? {} : { 'a.dng.ppm': ppm(2, 2) };
      return { stdout: cmd === 'raw-identify' ? 'a.dng\tX\tY\t8160\t6120\n' : '', stderr: '', exitCode: 0, files };
    };
    const r = await developRaw(run, 'a.dng', new Uint8Array(1), { half: false, wb: 'camera', mobile: true });
    expect(calls).toEqual([['raw-identify', '-s', 'a.dng'], ['dcraw_emu', '-w', '-h', 'a.dng']]);
    expect(r.image?.width).toBe(2);
    expect('autoHalf' in r && r.autoHalf).toBe(49.9);
  });

  it('skips identify on desktop and when half size is chosen', async () => {
    const calls: string[] = [];
    const run = async (cmd: string) => { calls.push(cmd); return { stdout: '', stderr: '', exitCode: 0, files: { 'a.dng.ppm': ppm(1, 1) } }; };
    await developRaw(run, 'a.dng', new Uint8Array(1), { half: false, wb: 'camera', mobile: false });
    await developRaw(run, 'a.dng', new Uint8Array(1), { half: true, wb: 'camera', mobile: true });
    expect(calls).toEqual(['dcraw_emu', 'dcraw_emu']);
  });

  it('refuses a PPM over the budget on a phone before decoding it', async () => {
    const run = async (cmd: string) => {
      if (cmd === 'raw-identify') throw new Error('Cannot decode');
      return { stdout: '', stderr: '', exitCode: 0, files: { 'a.dng.ppm': header(8000, 6000) } as Record<string, Uint8Array> };
    };
    await expect(developRaw(run, 'a.dng', new Uint8Array(1), { half: false, wb: 'camera', mobile: true }))
      .rejects.toBeInstanceOf(RawTooLargeError);
  });

  it('returns stderr when no image was written', async () => {
    const run = async () => ({ stdout: '', stderr: 'boom', exitCode: 0, files: {} });
    expect(await developRaw(run, 'a.dng', new Uint8Array(1), { half: false, wb: 'auto', mobile: false })).toEqual({ image: null, stderr: 'boom' });
  });
});
