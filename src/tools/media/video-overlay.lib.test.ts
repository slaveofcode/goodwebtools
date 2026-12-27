import { describe, it, expect } from 'vitest';
import { concatList, ffmpegOverlayArgs, overlaySegments, wrapText, parseClock, clockText } from './video-overlay.lib';

describe('overlaySegments', () => {
  it('cuts the timeline where something appears or goes away', () => {
    expect(overlaySegments([{ start: 1, end: 3 }, { start: 2, end: 4 }])).toEqual([
      { start: 0, end: 1, active: [] }, { start: 1, end: 2, active: [0] }, { start: 2, end: 3, active: [0, 1] },
      { start: 3, end: 4, active: [1] }, { start: 4, end: Infinity, active: [] },
    ]);
  });
  it('is one endless segment for something always on screen', () => {
    expect(overlaySegments([{ start: 0, end: Infinity }])).toEqual([{ start: 0, end: Infinity, active: [0] }]);
  });
  it('joins cues that touch and skips empty ones', () => {
    expect(overlaySegments([{ start: 0, end: 1 }, { start: 1, end: 2 }, { start: 5, end: 5 }]).map(s => [s.start, s.end, s.active])).toEqual([[0, 1, [0]], [1, 2, [1]], [2, Infinity, []]]);
    expect(overlaySegments([])).toEqual([{ start: 0, end: Infinity, active: [] }]);
  });
});

describe('concatList', () => {
  it('lists each picture with how long it stays; the last one just stays', () => {
    expect(concatList([{ start: 0, end: 1.5, active: [] }, { start: 1.5, end: Infinity, active: [0] }], ['blank.png', 's1.png'])).toBe(
      'ffconcat version 1.0\nfile blank.png\nduration 1.5\nfile s1.png\n');
  });
});

it('overlays one picture stream and keeps the last picture on', () => {
  const a = ffmpegOverlayArgs();
  expect(a.join(' ')).toContain('-f concat -safe 0 -i list.txt');
  expect(a[a.indexOf('-filter_complex') + 1]).toContain('overlay=0:0:eof_action=repeat');
  expect(a).toContain('0:a?');
});

describe('wrapText', () => {
  const measure = (s: string) => [...s].length; // one unit per letter
  it('wraps on words and keeps typed line breaks', () => {
    expect(wrapText('the quick brown fox\njumps', 10, measure)).toEqual(['the quick', 'brown fox', 'jumps']);
  });
  it('splits a word that is wider than the line', () => {
    expect(wrapText('abcdefghij', 4, measure)).toEqual(['abcd', 'efgh', 'ij']);
    expect(wrapText('こんにちは世界', 4, measure)).toEqual(['こんにち', 'は世界']);
  });
  it('gives nothing for blank text', () => { expect(wrapText('  \n ', 10, measure)).toEqual([]); });
});

describe('clock text', () => {
  it('reads what people type, with a comma or a dot', () => {
    expect(parseClock('1:02,5')).toBeCloseTo(62.5);
    expect(parseClock('62.5')).toBeCloseTo(62.5);
    expect(parseClock('1:00:01')).toBe(3601);
    expect(parseClock('abc')).toBeNull();
    expect(parseClock('-3')).toBeNull();
    expect(parseClock('')).toBeNull();
  });
  it('writes a time that reads back the same', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(62.5)).toBe('1:02.5');
    expect(clockText(59.996)).toBe('1:00');
    expect(clockText(3661.25)).toBe('1:01:01.25');
    expect(clockText(NaN)).toBe('0:00');
  });
});
