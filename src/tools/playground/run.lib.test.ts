import { describe, it, expect } from 'vitest';
import { runCommandFor } from './run.lib';

describe('runCommandFor', () => {
  it('runs .py with python3', () => {
    expect(runCommandFor('a.py')).toEqual({ cmd: 'python3', args: ['a.py'] });
  });
  it('runs .sh with sh', () => {
    expect(runCommandFor('build.sh')).toEqual({ cmd: 'sh', args: ['build.sh'] });
  });
  it('is case-insensitive on the extension', () => {
    expect(runCommandFor('A.PY')?.cmd).toBe('python3');
  });
  it('returns null for other or missing extensions', () => {
    expect(runCommandFor('notes.txt')).toBeNull();
    expect(runCommandFor('py')).toBeNull();
    expect(runCommandFor('a.py.txt')).toBeNull();
  });
});
