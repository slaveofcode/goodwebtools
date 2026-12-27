import { describe, it, expect } from 'vitest';
import { activeText, cleanCueText, decodeSubtitleBytes, drawSubtitles, usableCues, DEFAULT_SUB_STYLE } from './video-subtitle.lib';
import type { Ctx2D } from './video-overlay.lib';

describe('cleanCueText', () => {
  it('drops tags, ASS codes and entities', () => {
    expect(cleanCueText('<i>Halo</i> <font color="#fff">dunia</font>')).toBe('Halo dunia');
    expect(cleanCueText('{\\an8}Top\\Nline')).toBe('Top\nline');
    expect(cleanCueText('Tom &amp; Jerry &lt;3')).toBe('Tom & Jerry <3');
    expect(cleanCueText('1 < 2 and 3 > 2')).toBe('1 < 2 and 3 > 2');
  });
});

describe('activeText', () => {
  const cues = [{ start: 1, end: 3, text: 'one' }, { start: 2, end: 4, text: 'two' }];
  it('shows a line from its start up to, not including, its end', () => {
    expect(activeText(cues, 0.99)).toBe('');
    expect(activeText(cues, 1)).toBe('one');
    expect(activeText(cues, 2.5)).toBe('one\ntwo');
    expect(activeText(cues, 3)).toBe('two');
    expect(activeText(cues, 4)).toBe('');
  });
});

it('usableCues sorts, and leaves out empty or backwards lines', () => {
  expect(usableCues([{ start: 5, end: 6, text: 'b' }, { start: 1, end: 2, text: 'a' }, { start: 3, end: 3, text: 'x' }, { start: 7, end: 8, text: ' <i></i> ' }]).map(c => c.text)).toEqual(['a', 'b']);
});

describe('decodeSubtitleBytes', () => {
  it('reads UTF-8, UTF-16 and old Windows files', () => {
    expect(decodeSubtitleBytes(new TextEncoder().encode('é ñ'))).toBe('é ñ');
    expect(decodeSubtitleBytes(new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0xe9, 0x00]))).toBe('Aé');
    expect(decodeSubtitleBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café');
  });
});

describe('drawSubtitles', () => {
  const record = () => {
    const calls: [string, number, number][] = [];
    const ctx = { font: '', measureText: (s: string) => ({ width: s.length * 10 }), fillText: (s: string, x: number, y: number) => calls.push([s, x, y]), strokeText: () => {}, fillRect: () => {} } as unknown as Ctx2D;
    return { ctx, calls };
  };
  it('centres the line near the bottom, or at the top when asked', () => {
    const a = record(), b = record();
    drawSubtitles(a.ctx, 1920, 1080, 'Hello', DEFAULT_SUB_STYLE);
    drawSubtitles(b.ctx, 1920, 1080, 'Hello', { ...DEFAULT_SUB_STYLE, position: 0 });
    expect(a.calls[0][1]).toBe(960);
    expect(a.calls[0][2]).toBeGreaterThan(900);
    expect(a.calls[0][2]).toBeLessThan(1080);
    expect(b.calls[0][2]).toBeLessThan(120);
  });
  it('draws nothing without text', () => {
    const { ctx, calls } = record();
    drawSubtitles(ctx, 1920, 1080, '', DEFAULT_SUB_STYLE);
    expect(calls).toEqual([]);
  });
});
