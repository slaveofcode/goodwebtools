import { describe, it, expect } from 'vitest';
import { appendLog, MAX_LINES } from './log';

describe('appendLog', () => {
  it('joins chunks into lines and rewinds on a bare \\r', () => {
    const s = { lines: [] as string[], partial: '' };
    appendLog(s, 'a\nb');
    expect(appendLog(s, 'c\r\nprogress 1\rprogress 2')).toBe('a\nbc\nprogress 2');
  });
  it('keeps the last MAX_LINES lines', () => {
    const s = { lines: [] as string[], partial: '' };
    const out = appendLog(s, Array.from({ length: MAX_LINES + 5 }, (_, i) => `l${i}\n`).join(''));
    expect(out.split('\n')).toHaveLength(MAX_LINES);
    expect(out.startsWith('l5\n')).toBe(true);
  });
});
