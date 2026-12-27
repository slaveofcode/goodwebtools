import { describe, it, expect } from 'vitest';
import { parseSvgSize, prepareForRaster, rasterSize } from './svg.lib';

describe('parseSvgSize', () => {
  it('reads explicit width/height', () => {
    expect(parseSvgSize('<svg width="120" height="80"></svg>')).toMatchObject({ width: 120, height: 80 });
  });
  it('strips units like px', () => {
    expect(parseSvgSize('<svg width="120px" height="80px"></svg>')).toMatchObject({ width: 120, height: 80 });
  });
  it('derives size from viewBox when width/height absent', () => {
    const r = parseSvgSize('<svg viewBox="0 0 300 150"></svg>');
    expect(r).toMatchObject({ width: 300, height: 150, viewBox: [0, 0, 300, 150] });
  });
  it('falls back to 300x150 when nothing is specified', () => {
    expect(parseSvgSize('<svg></svg>')).toMatchObject({ width: 300, height: 150 });
  });
});

describe('sizes that people run into', () => {
  it('reads only the outer tag, not the shapes inside', () => {
    expect(parseSvgSize('<svg viewBox="0 0 24 24"><rect width="5" height="6"/></svg>')).toMatchObject({ width: 24, height: 24 });
    expect(parseSvgSize('<svg stroke-width="2" viewBox="0 0 24 12"/>')).toMatchObject({ width: 24, height: 12 });
  });
  it('understands units and ignores percentages', () => {
    expect(parseSvgSize('<svg width="25.4mm" height="1in"/>')).toMatchObject({ width: 96, height: 96 });
    expect(parseSvgSize('<svg width="100%" height="100%" viewBox="0 0 640 480"/>')).toMatchObject({ width: 640, height: 480 });
  });
  it('works out the missing side from the viewBox', () => {
    expect(parseSvgSize('<svg width="100" viewBox="0 0 40 20"/>')).toMatchObject({ width: 100, height: 50 });
  });
  it('adds a viewBox so a drawing without one grows with its frame', () => {
    const out = prepareForRaster('<?xml version="1.0"?><svg width="10" height="20"><path d="$&"/></svg>', 40, 80);
    expect(out).toContain('viewBox="0 0 10 20"'); expect(out).toContain('width="40" height="80"'); expect(out).toContain('d="$&"'); expect(out).not.toContain('width="10"');
    expect(prepareForRaster('<svg viewBox="0 0 1 1" xmlns="http://www.w3.org/2000/svg"/>', 5, 5)).toBe('<svg viewBox="0 0 1 1" xmlns="http://www.w3.org/2000/svg" width="5" height="5"/>');
  });
  it('raster size by scale, width or height, with a limit', () => {
    const s = { width: 100, height: 50 };
    expect(rasterSize(s, { scale: 2.5 })).toEqual({ width: 250, height: 125, capped: false });
    expect(rasterSize(s, { width: 1024 })).toEqual({ width: 1024, height: 512, capped: false });
    expect(rasterSize(s, { height: 10 })).toEqual({ width: 20, height: 10, capped: false });
    expect(rasterSize(s, { scale: 1000 })).toEqual({ width: 8192, height: 4096, capped: true });
  });
});
