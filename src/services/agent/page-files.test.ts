import { describe, it, expect, beforeEach } from 'vitest';
import { setPageFiles, getPageFiles, getAllPageFiles, clearPageFiles } from './page-files';

const f = (name: string) => new File(['x'], name, { lastModified: 1 });

describe('page files', () => {
  beforeEach(() => clearPageFiles());
  it('keeps the last drop and collects distinct files', () => {
    const a = f('a.pdf'), b = f('b.pdf');
    setPageFiles([a]);
    setPageFiles([b]);
    setPageFiles([a]);
    setPageFiles([]);
    expect(getPageFiles().map(x => x.name)).toEqual(['a.pdf']);
    expect(getAllPageFiles().map(x => x.name)).toEqual(['a.pdf', 'b.pdf']);
  });
});
