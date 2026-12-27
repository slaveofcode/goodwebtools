import { describe, it, expect } from 'vitest';
import { innerSize, normalize, plan, setAngle, totalAngle, turnBy, flip, isUntouched, START, type Turn } from './image-rotate.lib';

/** Where a source pixel ends up in the output. */
const at = (m: number[], x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]].map(v => Math.round(v * 1000) / 1000 + 0);

describe('turning', () => {
  it('counts whole turns clockwise and wraps around', () => {
    let t: Turn = START;
    for (const want of [90, 180, 270, 0]) { t = turnBy(t, 90); expect(totalAngle(t)).toBe(want); }
    expect(totalAngle(turnBy(START, -90))).toBe(270);
  });
  it('splits any angle into whole turns and a tilt of at most 45°', () => {
    expect(setAngle(START, 100)).toEqual({ turns: 90, tilt: 10, mirror: false });
    expect(setAngle(START, -30)).toEqual({ turns: 0, tilt: -30, mirror: false });
    expect(setAngle(START, 180)).toEqual({ turns: 180, tilt: 0, mirror: false });
    expect(setAngle(START, 725)).toEqual({ turns: 0, tilt: 5, mirror: false });
    expect(setAngle(START, NaN)).toEqual(START);
  });
  it('normalize keeps degrees in -180…180', () => {
    expect(normalize(270)).toBe(-90); expect(normalize(-190)).toBe(170); expect(normalize(180)).toBe(180);
  });
  it('knows when nothing was changed', () => {
    expect(isUntouched(START)).toBe(true);
    expect(isUntouched(flip(flip(START, 'h'), 'h'))).toBe(true);
    expect(isUntouched(flip(START, 'v'))).toBe(false);
  });
});

describe('plan', () => {
  // A 40×20 picture: its top-left corner is (0,0), its top-right (40,0).
  it('90° right: the top-left corner goes to the top right', () => {
    const p = plan(40, 20, turnBy(START, 90), false);
    expect([p.width, p.height]).toEqual([20, 40]);
    expect(at(p.matrix, 0, 0)).toEqual([20, 0]);
    expect(at(p.matrix, 40, 0)).toEqual([20, 40]);
  });
  it('mirrors left-right and top-bottom', () => {
    expect(at(plan(40, 20, flip(START, 'h'), false).matrix, 0, 0)).toEqual([40, 0]);
    expect(at(plan(40, 20, flip(START, 'v'), false).matrix, 0, 0)).toEqual([0, 20]);
  });
  it('flips what is on screen, also after a turn', () => {
    // Turned right, the top-left corner is at the top right; mirrored left-right it is at the top left.
    const p = plan(40, 20, flip(turnBy(START, 90), 'h'), false);
    expect(at(p.matrix, 0, 0)).toEqual([0, 0]);
    expect(at(p.matrix, 40, 0)).toEqual([0, 40]);
    // ... and flipped top-bottom instead, at the bottom right.
    expect(at(plan(40, 20, flip(turnBy(START, 90), 'v'), false).matrix, 0, 0)).toEqual([20, 40]);
  });
  it('turning after a flip still goes clockwise on screen', () => {
    const p = plan(40, 20, turnBy(flip(START, 'h'), 90), false);
    expect(at(p.matrix, 40, 0)).toEqual([20, 0]); // it was top left on screen, now top right
  });
  it('grows to hold the whole tilted picture', () => {
    const p = plan(100, 100, setAngle(START, 45), false);
    expect([p.width, p.height]).toEqual([142, 142]); // 100·√2 = 141.4, rounded up
  });
  it('cutting the corners leaves a rectangle that lies inside the picture', () => {
    for (const [w, h, deg] of [[400, 300, 7], [300, 400, -20], [1000, 100, 30], [200, 200, 45], [640, 480, 100]]) {
      const p = plan(w, h, setAngle(START, deg), true);
      const [a, b, c, d, e, f] = p.matrix, det = a * d - b * c;
      for (const [x, y] of [[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]]) {
        const sx = (d * (x - e) - c * (y - f)) / det, sy = (a * (y - f) - b * (x - e)) / det;
        expect(sx).toBeGreaterThan(-1); expect(sx).toBeLessThan(w + 1);
        expect(sy).toBeGreaterThan(-1); expect(sy).toBeLessThan(h + 1);
      }
      expect(p.width).toBeGreaterThan(0);
    }
  });
  it('cutting the corners of a square at 45° leaves half its area', () => {
    const { w, h } = innerSize(200, 200, 45);
    expect(w).toBeCloseTo(141.42, 1); expect(h).toBeCloseTo(141.42, 1);
  });
  it('does not cut anything at 90°', () => {
    expect(innerSize(400, 300, 90)).toEqual({ w: 300, h: 400 });
  });
});
