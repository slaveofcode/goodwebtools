import { describe, it, expect } from 'vitest';
import { CENTER, frameOf, moved, outputSize, radiusOf } from './image-round.lib';

describe('frameOf', () => {
  it('a circle takes the biggest centred square', () => {
    expect(frameOf(400, 200, 'circle', CENTER)).toEqual({ x: 100, y: 0, w: 200, h: 200 });
    expect(frameOf(200, 400, 'square', CENTER)).toEqual({ x: 0, y: 100, w: 200, h: 200 });
  });
  it('rounded and oval keep the whole picture', () => {
    expect(frameOf(400, 200, 'rounded', CENTER)).toEqual({ x: 0, y: 0, w: 400, h: 200 });
    expect(frameOf(400, 200, 'oval', { ...CENTER, zoom: 2 })).toEqual({ x: 100, y: 50, w: 200, h: 100 });
  });
  it('stays inside the picture at every position', () => {
    expect(frameOf(400, 200, 'circle', { zoom: 2, x: 1, y: 0 })).toEqual({ x: 300, y: 0, w: 100, h: 100 });
    expect(frameOf(400, 200, 'circle', { zoom: 0.2, x: 5, y: -5 })).toEqual({ x: 200, y: 0, w: 200, h: 200 });
  });
});
describe('moved', () => {
  it('dragging the picture right shows more of its left side', () => {
    const p = moved(400, 200, 'circle', CENTER, 50, 0);
    expect(frameOf(400, 200, 'circle', p).x).toBe(50);
  });
  it('stops at the edge, and does nothing without room', () => {
    expect(frameOf(400, 200, 'circle', moved(400, 200, 'circle', CENTER, 999, 40))).toEqual({ x: 0, y: 0, w: 200, h: 200 });
  });
});
describe('sizes', () => {
  it('radius: 100% makes a pill or circle', () => {
    expect(radiusOf('rounded', 400, 200, 100)).toBe(100); expect(radiusOf('rounded', 400, 200, 20)).toBe(20); expect(radiusOf('circle', 200, 200, 5)).toBe(100);
  });
  it('output: original pixels or a wanted longest side', () => {
    expect(outputSize({ x: 0, y: 0, w: 400, h: 200 }, 0)).toEqual({ width: 400, height: 200 });
    expect(outputSize({ x: 0, y: 0, w: 400, h: 200 }, 512)).toEqual({ width: 512, height: 256 });
    expect(outputSize({ x: 0, y: 0, w: 5000, h: 2 }, 100)).toEqual({ width: 100, height: 1 });
  });
});
