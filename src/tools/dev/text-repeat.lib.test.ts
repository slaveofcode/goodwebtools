import { describe, it, expect } from 'vitest';
import { repeatText, repeatLength, findInvisible, INVISIBLE, MAX_CHARS } from './text-repeat.lib';

describe('repeatText', () => {
  it('repeats with a separator between, not after', () => {
    expect(repeatText('ha', 3, '')).toBe('hahaha');
    expect(repeatText('ha', 3, '\n')).toBe('ha\nha\nha');
    expect(repeatText('ha', 1, ', ')).toBe('ha');
  });
  it('numbers the copies when asked', () => {
    expect(repeatText('maaf', 3, '\n', true)).toBe('1. maaf\n2. maaf\n3. maaf');
  });
  it('gives nothing for empty text or a bad count, and never builds more than the limit', () => {
    expect(repeatText('', 5, '-')).toBe('');
    expect(repeatText('a', 0, '-')).toBe('');
    expect(repeatText('a', NaN, '-')).toBe('');
    expect(repeatText('a', 2.9, '')).toBe('aa');
    expect(repeatText('a'.repeat(1000), 1e9, '')).toBeNull();
  });
  it('works out the length without building it', () => {
    expect(repeatLength('maaf', 12, '\n', true)).toBe(repeatText('maaf', 12, '\n', true)!.length);
    expect(repeatLength('ab', 5, ', ')).toBe(repeatText('ab', 5, ', ')!.length);
    expect(repeatText('a', MAX_CHARS, '')!.length).toBe(MAX_CHARS);
  });
});

describe('invisible characters', () => {
  it('lists real blank characters, each once', () => {
    expect(INVISIBLE.map(c => c.code)).toContain('U+3164');
    expect(new Set(INVISIBLE.map(c => c.char)).size).toBe(INVISIBLE.length);
    for (const c of INVISIBLE) expect(c.char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0'), c.code).toBe(c.code.slice(2));
  });
  it('finds hidden characters in pasted text', () => {
    expect(findInvisible('a\u200Bb\u200Bc\u00A0')).toEqual([{ code: 'U+200B', count: 2 }, { code: 'U+00A0', count: 1 }]);
    expect(findInvisible('plain text\n')).toEqual([]);
    expect(findInvisible('\u{E0041}')).toEqual([{ code: 'U+E0041', count: 1 }]); // a tag character
  });
});
