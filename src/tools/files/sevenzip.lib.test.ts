import { describe, it, expect } from 'vitest';
import { sevenExtractArgs, sevenCreateArgs, needsPassword } from './sevenzip.lib';

describe('sevenExtractArgs', () => {
  it('always passes -p so 7zz never prompts', () => {
    expect(sevenExtractArgs('a.7z')).toEqual(['x', '-y', '-oout', 'a.7z', '-p']);
  });
  it('appends the password to -p', () => {
    expect(sevenExtractArgs('a.7z', 'secret')).toEqual(['x', '-y', '-oout', 'a.7z', '-psecret']);
  });
  it('treats an empty password as none', () => {
    expect(sevenExtractArgs('a.7z', '')).toEqual(['x', '-y', '-oout', 'a.7z', '-p']);
  });
});

describe('sevenCreateArgs', () => {
  it('builds a plain 7z', () => {
    expect(sevenCreateArgs('o.7z', ['a.md', 'b.txt'], { level: 5 })).toEqual(['a', '-t7z', '-mx=5', 'o.7z', 'a.md', 'b.txt']);
  });
  it('adds the password and header encryption', () => {
    expect(sevenCreateArgs('o.7z', ['a.md'], { level: 9, password: 'pw' })).toEqual(['a', '-t7z', '-mx=9', '-ppw', '-mhe=on', 'o.7z', 'a.md']);
  });
  it('ignores an empty password', () => {
    expect(sevenCreateArgs('o.7z', ['a.md'], { level: 1, password: '' })).toEqual(['a', '-t7z', '-mx=1', 'o.7z', 'a.md']);
  });
});

describe('needsPassword', () => {
  it('matches 7zz encrypted-archive errors', () => {
    expect(needsPassword('ERROR: Wrong password : a.txt')).toBe(true);
    expect(needsPassword('ERROR: a.7z : Can not open encrypted archive. Wrong password?')).toBe(true);
    expect(needsPassword('ERROR: Unsupported Method')).toBe(false);
  });
});
