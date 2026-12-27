import { describe, it, expect } from 'vitest';
import { drawLayers, hitLayer, layerBox, layerRanges, moveTo, newText, type Layer } from './video-text.lib';
import type { Ctx2D } from './video-overlay.lib';

const fake = () => {
  const log: { op: string; alpha: number; args: unknown[] }[] = [];
  const ctx = {
    globalAlpha: 1, font: '', measureText: (s: string) => ({ width: s.length * 20 }),
    fillText(this: { globalAlpha: number }, ...args: unknown[]) { log.push({ op: 'text', alpha: this.globalAlpha, args }); }, strokeText() {}, fillRect() {},
    drawImage(this: { globalAlpha: number }, ...args: unknown[]) { log.push({ op: 'image', alpha: this.globalAlpha, args: args.slice(1) }); },
  } as unknown as Ctx2D;
  return { ctx, log };
};
const text = (p: Partial<Layer> = {}): Layer => ({ ...newText('Hi'), ...p }) as Layer;
const logo = (p: Partial<Layer> = {}): Layer => ({ id: 'L', kind: 'image', x: 1, y: 0, size: 20, opacity: 50, start: 0, end: null, image: { source: {} as CanvasImageSource, w: 200, h: 100 }, ...p }) as Layer;

describe('layerBox', () => {
  it('puts a logo in the top right corner inside the margin, keeping its shape', () => {
    const b = layerBox(fake().ctx, logo(), 1000, 500);
    expect(b).toMatchObject({ w: 200, h: 100 });
    expect(b.x).toBe(1000 - 200 - 15);
    expect(b.y).toBe(15);
  });
  it('never leaves the picture, whatever the position', () => {
    for (const [x, y] of [[0, 0], [1, 1], [0.5, 0.5], [7, -3]]) {
      const b = layerBox(fake().ctx, text({ x, y }), 640, 360);
      expect(b.x).toBeGreaterThanOrEqual(0); expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(640); expect(b.y + b.h).toBeLessThanOrEqual(360);
    }
  });
  it('centres something wider than the picture', () => {
    const b = layerBox(fake().ctx, logo({ size: 100 }), 1000, 200);
    expect(b.x + b.w / 2).toBeCloseTo(500);
  });
});

describe('moveTo', () => {
  it('is the inverse of layerBox', () => {
    const l = logo({ x: 0.3, y: 0.7 });
    const b = layerBox(fake().ctx, l, 1000, 500);
    const p = moveTo(fake().ctx, l, b.x, b.y, 1000, 500);
    expect(p.x).toBeCloseTo(0.3); expect(p.y).toBeCloseTo(0.7);
    expect(moveTo(fake().ctx, l, -999, 9999, 1000, 500)).toEqual({ x: 0, y: 1 });
  });
});

describe('drawLayers', () => {
  it('shows each layer only in its time range, with its opacity', () => {
    const { ctx, log } = fake();
    const layers = [text({ start: 2, end: 4 }), logo()];
    drawLayers(ctx, layers, 640, 360, 1);
    expect(log.map(l => l.op)).toEqual(['image']);
    expect(log[0].alpha).toBe(0.5);
    log.length = 0;
    drawLayers(ctx, layers, 640, 360, 3);
    expect(log.map(l => l.op)).toEqual(['text', 'image']);
    log.length = 0;
    drawLayers(ctx, layers, 640, 360, 4);
    expect(log.map(l => l.op)).toEqual(['image']);
  });
});

it('hitLayer finds the top layer under the pointer at that moment', () => {
  const a = logo({ id: 'a', x: 0, y: 0 }), b = logo({ id: 'b', x: 0, y: 0, start: 5 });
  expect(hitLayer(fake().ctx, [a, b], 50, 50, 1000, 500, 0)?.id).toBe('a');
  expect(hitLayer(fake().ctx, [a, b], 50, 50, 1000, 500, 6)?.id).toBe('b');
  expect(hitLayer(fake().ctx, [a, b], 900, 450, 1000, 500, 6)).toBeNull();
});

it('layerRanges turns "until the end" into an endless range', () => {
  expect(layerRanges([text({ start: 1, end: null }), logo({ end: 3 })])).toEqual([{ start: 1, end: Infinity }, { start: 0, end: 3 }]);
});
