import { describe, it, expect } from 'vitest';
import { stderrTail, checkInputSize, safeName, uniqueNames } from './engine.lib';

describe('stderrTail', () => {
  it('keeps short input unchanged', () => {
    expect(stderrTail('boom')).toBe('boom');
  });
  it('truncates to max with a leading ellipsis', () => {
    const t = stderrTail('x'.repeat(700));
    expect(t.length).toBe(600);
    expect(t.startsWith('…')).toBe(true);
  });
});

describe('checkInputSize', () => {
  it('limits mobile to 150 MB', () => {
    expect(checkInputSize(151e6, true)).toContain('150 MB');
    expect(checkInputSize(149e6, true)).toBeNull();
  });
  it('limits desktop to 500 MB', () => {
    expect(checkInputSize(151e6, false)).toBeNull();
    expect(checkInputSize(501e6, false)).toContain('500 MB');
  });
});

describe('safeName', () => {
  it('takes the basename and replaces unsafe characters', () => {
    expect(safeName('../a b?.pdf')).toBe('a_b_.pdf');
    expect(safeName('C:\\x\\y z.txt')).toBe('y_z.txt');
  });
  it('falls back for empty names', () => {
    expect(safeName('')).toBe('file');
  });
  it('makes names unique within a call', () => {
    expect(uniqueNames(['a.pdf', 'a.pdf', 'a.pdf', 'b.pdf'])).toEqual(['a.pdf', 'a-2.pdf', 'a-3.pdf', 'b.pdf']);
  });
});
