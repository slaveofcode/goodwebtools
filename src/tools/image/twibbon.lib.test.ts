import { describe, it, expect } from 'vitest';
import {
  outputSize, coverScale, clampZoom, wheelZoom, pinch, dragBy, transparentRatio, photoPlacement,
  SAMPLE_FRAMES, sampleFrameSvg, captionFor, DEFAULT_STATE, normalizeAngle,
} from './twibbon.lib';

describe('outputSize', () => {
  it('is 1080×1080 by default or without a frame', () => {
    expect(outputSize('square', null)).toEqual({ w: 1080, h: 1080 });
    expect(outputSize('frame', null)).toEqual({ w: 1080, h: 1080 });
  });
  it('can follow the frame’s own size, capped at 2160 px', () => {
    expect(outputSize('frame', { w: 1200, h: 1500 })).toEqual({ w: 1200, h: 1500 });
    expect(outputSize('frame', { w: 4000, h: 2000 })).toEqual({ w: 2160, h: 1080 });
  });
});

describe('photo placement', () => {
  it('covers the output at zoom 1', () => {
    expect(coverScale(2000, 1000, 1080, 1080)).toBeCloseTo(1.08);
    const p = photoPlacement(DEFAULT_STATE, { w: 2000, h: 1000 }, { w: 1080, h: 1080 });
    expect(p.cx).toBe(540);
    expect(p.cy).toBe(540);
    expect(p.drawW).toBeCloseTo(2160);
    expect(p.drawH).toBeCloseTo(1080);
    expect(p.flip).toBe(1);
  });
  it('applies offset, zoom, rotation and flip', () => {
    const p = photoPlacement({ x: 100, y: -50, zoom: 2, rotation: 90, flip: true }, { w: 1000, h: 1000 }, { w: 1080, h: 1080 });
    expect(p.cx).toBe(640);
    expect(p.cy).toBe(490);
    expect(p.drawW).toBeCloseTo(2160);
    expect(p.radians).toBeCloseTo(Math.PI / 2);
    expect(p.flip).toBe(-1);
  });
});

describe('gestures', () => {
  it('keeps the zoom in range', () => {
    expect(clampZoom(0.01)).toBe(0.2);
    expect(clampZoom(50)).toBe(8);
    expect(wheelZoom(1, -100)).toBeGreaterThan(1);
    expect(wheelZoom(1, 100)).toBeLessThan(1);
  });
  it('drags in output pixels, whatever the on-screen size', () => {
    // The 1080 px canvas is shown 360 px wide: a 10 px drag moves 30 output px.
    expect(dragBy(DEFAULT_STATE, 10, -5, 360, 1080)).toMatchObject({ x: 30, y: -15 });
  });
  it('pinch zooms by the finger distance ratio and rotates by the angle change', () => {
    const start = { a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
    const now = { a: { x: 0, y: 0 }, b: { x: 0, y: 200 } };
    const s = pinch({ ...DEFAULT_STATE, zoom: 1, rotation: 10 }, start, now);
    expect(s.zoom).toBeCloseTo(2);
    expect(s.rotation).toBeCloseTo(100);
  });
  it('normalizes angles into -180..180', () => {
    expect(normalizeAngle(190)).toBe(-170);
    expect(normalizeAngle(-190)).toBe(170);
    expect(normalizeAngle(45)).toBe(45);
  });
});

describe('frames', () => {
  it('measures how much of a frame is transparent', () => {
    const px = new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 10, 0, 0, 0, 255]);
    expect(transparentRatio(px)).toBe(0.5);
  });
  it('ships original sample frames as SVG with the user’s text', () => {
    expect(SAMPLE_FRAMES.length).toBeGreaterThanOrEqual(2);
    for (const f of SAMPLE_FRAMES) {
      const svg = sampleFrameSvg(f.id, 'Hari Guru <2027> & Co');
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg).toContain('width="1080" height="1080"');
      expect(svg).toContain('Hari Guru &lt;2027&gt; &amp; Co');
    }
  });
});

describe('captionFor', () => {
  it('fills the event name into the caption', () => {
    expect(captionFor('id', 'Hari Guru 2027')).toContain('Hari Guru 2027');
    expect(captionFor('en', 'Earth Day')).toContain('Earth Day');
    expect(captionFor('id', '')).not.toContain('undefined');
  });
});
