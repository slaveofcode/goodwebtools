import { describe, it, expect } from 'vitest';
import { objectForFile } from './file-object';

describe('objectForFile', () => {
  it('by MIME type', () => {
    expect(objectForFile('a.bin', 'application/pdf')).toBe('pdf');
    expect(objectForFile('x', 'image/png')).toBe('image');
    expect(objectForFile('x', 'video/mp4')).toBe('video');
    expect(objectForFile('x', 'audio/mpeg')).toBe('audio');
  });

  it('by extension', () => {
    for (const n of ['a.docx', 'a.doc', 'a.odt']) expect(objectForFile(n, ''), n).toBe('word');
    for (const n of ['a.xlsx', 'a.xls', 'a.csv', 'a.ods']) expect(objectForFile(n, ''), n).toBe('spreadsheet');
    expect(objectForFile('a.csv', 'text/csv')).toBe('spreadsheet');
    for (const n of ['a.zip', 'a.7z', 'a.rar', 'a.tar', 'a.gz']) expect(objectForFile(n, ''), n).toBe('files');
    for (const n of ['a.heic', 'a.cr2']) expect(objectForFile(n, ''), n).toBe('image');
    for (const n of ['a.json', 'a.yaml', 'a.xml']) expect(objectForFile(n, ''), n).toBe('code');
    for (const n of ['a.txt', 'a.md']) expect(objectForFile(n, ''), n).toBe('text');
  });

  it('matches by extension case-insensitively when type is empty', () => {
    expect(objectForFile('SCAN.PDF', '')).toBe('pdf');
  });

  it('an MPEG-TS video is a video, not code', () => {
    expect(objectForFile('clip.ts', 'video/mp2t')).toBe('video');
    expect(objectForFile('clip.ts', '')).toBeNull();
  });

  it('unknown', () => {
    expect(objectForFile('thing.xyz', 'application/octet-stream')).toBeNull();
    expect(objectForFile('noext', '')).toBeNull();
  });
});
