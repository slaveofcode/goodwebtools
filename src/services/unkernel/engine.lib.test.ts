import { describe, it, expect } from 'vitest';
import { stderrTail, checkInputSize, safeName, uniqueNames, walkFiles } from './engine.lib';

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
  it('strips leading dashes so a name is never parsed as an option', () => {
    expect(safeName('-x.pdf')).toBe('x.pdf');
    expect(safeName('--help')).toBe('help');
    expect(safeName('-')).toBe('file');
    expect(safeName('a-b.pdf')).toBe('a-b.pdf');
    expect(uniqueNames(['-a.pdf', 'a.pdf'])).toEqual(['a.pdf', 'a-2.pdf']);
  });
  it('falls back for empty names', () => {
    expect(safeName('')).toBe('file');
  });
  it('makes names unique within a call', () => {
    expect(uniqueNames(['a.pdf', 'a.pdf', 'a.pdf', 'b.pdf'])).toEqual(['a.pdf', 'a-2.pdf', 'a-3.pdf', 'b.pdf']);
  });
});

describe('walkFiles', () => {
  // A path -> type table standing in for MemoryFs.
  const tree: Record<string, 'file' | 'dir' | 'symlink'> = {
    '/b.txt': 'file', '/out': 'dir', '/out/x.bin': 'file', '/out/deep': 'dir', '/out/deep/y': 'file', '/link': 'symlink', '/a.txt': 'file',
  };
  const fs = {
    list: (p: string) => Object.keys(tree)
      .filter(k => k.slice(0, k.lastIndexOf('/')) === (p === '/' ? '' : p))
      .map(k => k.slice(k.lastIndexOf('/') + 1)),
    stat: (p: string) => (tree[p] ? { type: tree[p] } : undefined),
  };
  it('lists regular files recursively, sorted, relative to the root, without links', () => {
    expect(walkFiles(fs)).toEqual(['a.txt', 'b.txt', 'out/deep/y', 'out/x.bin']);
  });
  it('returns nothing for an empty share', () => {
    expect(walkFiles({ list: () => [], stat: () => undefined })).toEqual([]);
  });
});
