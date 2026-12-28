import { describe, it, expect } from 'vitest';
import { headingOf, upVector, levelOf, turnTo, smoothAngle, pointName } from './orientation.lib';

const ev = (o: Record<string, unknown>) => ({ alpha: null, beta: null, gamma: null, absolute: false, ...o }) as unknown as DeviceOrientationEvent;

describe('headingOf', () => {
  it('iOS gives the heading itself, others count the other way round', () => {
    expect(headingOf(ev({ webkitCompassHeading: 90 }))).toBe(90);
    expect(headingOf(ev({ alpha: 90, absolute: true }))).toBe(270);
    expect(headingOf(ev({ alpha: 0, absolute: true }))).toBe(0);
  });
  it('a direction that is not tied to north is no compass', () => {
    expect(headingOf(ev({ alpha: 90 }))).toBeNull();
    expect(headingOf(ev({}))).toBeNull();
  });
  it('turns with the screen', () => {
    expect(headingOf(ev({ webkitCompassHeading: 300 }), 90)).toBe(30);
  });
});

describe('level', () => {
  it('points up from the glass, the top or the left side', () => {
    const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
    near(upVector(0, 0), [0, 0, 1]);
    near(upVector(90, 0), [0, 1, 0]);
    near(upVector(0, 90), [-1, 0, 0]);
  });
  it('flat: two angles and the total', () => {
    expect(levelOf(0, 0)).toMatchObject({ mode: 'flat', x: 0, y: 0, total: 0 });
    const r = levelOf(3, 0);
    expect(r).toMatchObject({ mode: 'flat' });
    expect(r.y).toBeCloseTo(3); expect(r.x).toBeCloseTo(0); expect(r.total).toBeCloseTo(3);
    expect(levelOf(0, 4).x).toBeCloseTo(-4); // right side down, so the bubble goes left
  });
  it('standing: the turn away from the nearest straight edge', () => {
    expect(levelOf(90, 0)).toMatchObject({ mode: 'edge' });
    expect(levelOf(90, 0).total).toBeCloseTo(0);
    expect(levelOf(0, 88).mode).toBe('edge');
    expect(levelOf(0, 90).total).toBeCloseTo(0);
    // Standing on its short side and turned: up = (sin 10°, cos 10°, 0).
    const turned = levelOf(80, -90);
    expect(turned.mode).toBe('edge');
    expect(Math.abs(turned.x)).toBeCloseTo(10);
  });
});

describe('needle', () => {
  it('takes the short way round', () => {
    expect(turnTo(350, 10)).toBe(370);
    expect(turnTo(370, 350)).toBe(350);
    expect(turnTo(-10, 180)).toBe(-180);
    expect(turnTo(0, 90)).toBe(90);
  });
  it('smooths across north', () => {
    expect(smoothAngle(359, 1, 0.5)).toBeCloseTo(0);
    expect(smoothAngle(10, 20, 0.5)).toBeCloseTo(15);
  });
  it('names eight directions', () => {
    expect([0, 44, 46, 90, 200, 337, 338, 359].map(d => pointName(d, 'en'))).toEqual(['N', 'NE', 'NE', 'E', 'S', 'NW', 'N', 'N']);
    expect([0, 45, 90, 135, 180, 225, 270, 315].map(d => pointName(d, 'id'))).toEqual(['U', 'TL', 'T', 'TG', 'S', 'BD', 'B', 'BL']);
  });
});
