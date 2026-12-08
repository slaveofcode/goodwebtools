import { describe, it, expect } from 'vitest';
import { createFakeEngine } from './fake';

describe('createFakeEngine', () => {
  const e = createFakeEngine([{ match: '^convert a\\.png', stdout: 'hi', exitCode: 0, files: { 'o.jpg': new Uint8Array([9]) } }]);
  it('matches cmd + args and returns only requested existing outputs', async () => {
    const r = await e.run('convert', ['a.png', 'o.jpg'], { outputs: ['o.jpg', 'missing'] });
    expect(r.stdout).toBe('hi');
    expect(Object.keys(r.files)).toEqual(['o.jpg']);
  });
  it('returns exit 127 when no rule matches', async () => {
    const r = await e.run('nope', []);
    expect(r.exitCode).toBe(127);
    expect(r.stderr).toContain('nope');
  });
});
