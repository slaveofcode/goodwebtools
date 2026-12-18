import { describe, it, expect, beforeAll } from 'vitest';
import { unzipSync } from 'fflate';

let F;
beforeAll(async () => {
  await import('./frames-core.js');
  F = globalThis.gwtFrames;
});

describe('frames-core', () => {
  it('picks the largest visible video, preferring one that plays', () => {
    const a = { el: 'small-playing', width: 640, height: 360, visibleArea: 1000, playing: true };
    const b = { el: 'big-paused', width: 1920, height: 1080, visibleArea: 9000, playing: false };
    const c = { el: 'hidden', width: 1920, height: 1080, visibleArea: 0, playing: true };
    const d = { el: 'no-picture', width: 0, height: 0, visibleArea: 9999, playing: true };
    expect(F.pickVideo([b, a, c, d])).toBe('small-playing');
    expect(F.pickVideo([b, { ...a, playing: false }])).toBe('big-paused');
    expect(F.pickVideo([c, d])).toBeNull();
  });

  it('labels times for the counter and for file names', () => {
    expect(F.timeLabel(62.25)).toBe('1:02');
    expect(F.timeLabel(3723.5)).toBe('1:02:03');
    expect(F.timeLabel(62.25, true)).toBe('1-02.250');
    expect(F.timeLabel(3723.5, true)).toBe('1-02-03.500');
  });

  it('names frames after the page title without the YouTube suffix or unsafe characters', () => {
    expect(F.frameFileName('(3) Cats: the movie / part 1 - YouTube', 5, 'png')).toBe('Cats the movie part 1 0-05.000.png');
    expect(F.frameFileName('', 0, 'jpg')).toBe('video 0-00.000.jpg');
  });

  it('decides when the next frame is due', () => {
    expect(F.dueForCapture(0, null, 2)).toBe(true);
    expect(F.dueForCapture(1.5, 0, 2)).toBe(false);
    expect(F.dueForCapture(1.99, 0, 2)).toBe(true);
    expect(F.dueForCapture(4.1, 2, 2)).toBe(true);
    expect(F.dueForCapture(1, 10, 2)).toBe(true); // seeked back
  });

  it('computes CRC-32', () => {
    expect(F.crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes a valid stored zip with unique names', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const parts = F.zipStore([{ name: 'f.png', bytes: a }, { name: 'f.png', bytes: b }]);
    const total = parts.reduce((n, p) => n + p.length, 0);
    const buf = new Uint8Array(total);
    let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    const out = unzipSync(buf);
    expect(Object.keys(out)).toEqual(['f.png', 'f (2).png']);
    expect([...out['f.png']]).toEqual([1, 2, 3]);
    expect([...out['f (2).png']]).toEqual([4, 5]);
  });
});
