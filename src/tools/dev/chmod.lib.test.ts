import { describe, it, expect } from 'vitest';
import { parseMode, toOctal, toSymbolic, toClauses, umaskResult, risks } from './chmod.lib';

const p = (s: string, from = 0o644) => { const m = parseMode(s, from); return m === null ? null : toOctal(m); };

describe('parseMode', () => {
  it('reads octal', () => {
    expect(['755', '0755', '4755', '0o644', ' 600 ', '7', '0', '64'].map(s => p(s))).toEqual(['755', '755', '4755', '644', '600', '007', '000', '064']);
    expect(['888', '77777', '', 'abc', '-1', '7.5'].map(s => p(s))).toEqual([null, null, null, null, null, null]);
  });
  it('reads ls -l text', () => {
    expect(p('rwxr-xr-x')).toBe('755');
    expect(p('-rw-r--r--')).toBe('644');
    expect(p('drwxrwxrwt')).toBe('1777');
    expect(p('-rwsr-xr-x')).toBe('4755');
    expect(p('-rwSr-Sr-T')).toBe('7644');
    expect(p('-rw-r--r--.')).toBe('644'); // SELinux dot
    expect(p('drwxr-xr-x@')).toBe('755'); // macOS
    expect(p('rwxrwxrwz')).toBeNull();
    expect(p('wrxrwxrwx')).toBeNull();
  });
  it('applies chmod clauses to the current mode', () => {
    expect(p('u=rwx,go=rx')).toBe('755');
    expect(p('+x', 0o644)).toBe('755');
    expect(p('+w', 0o444)).toBe('644'); // the usual umask 022 keeps w from group and others
    expect(p('a-w', 0o666)).toBe('444');
    expect(p('g+w,o-r', 0o644)).toBe('660');
    expect(p('u+s,g+s,+t', 0o755)).toBe('7755');
    expect(p('go=', 0o755)).toBe('700');
    expect(p('g=u', 0o740)).toBe('770');
    expect(p('u-x+w', 0o500)).toBe('600');
    expect(p('chmod 640 file.txt')).toBe('640');
    expect(p('u+q')).toBeNull();
    expect(p('x+u')).toBeNull();
  });
});

describe('writing', () => {
  it('all 4096 modes survive a round trip in every notation', () => {
    for (let m = 0; m < 4096; m++) {
      expect(parseMode(toOctal(m), 0)).toBe(m);
      expect(parseMode(toSymbolic(m), 0)).toBe(m);
      expect(parseMode(toClauses(m), 0o777)).toBe(m);
    }
  });
  it('looks like the real thing', () => {
    expect(toSymbolic(0o4755)).toBe('rwsr-xr-x');
    expect(toSymbolic(0o1666)).toBe('rw-rw-rwT');
    expect(toClauses(0o755)).toBe('u=rwx,go=rx');
    expect(toClauses(0o640)).toBe('u=rw,g=r,o=');
    expect(toClauses(0o777)).toBe('a=rwx');
    expect(toClauses(0o2775)).toBe('ug=rwx,o=rx,g+s');
  });
});

describe('umask and risks', () => {
  it('umask 022 makes files 644 and folders 755', () => {
    expect(umaskResult(0o022)).toEqual({ file: 0o644, dir: 0o755 });
    expect(umaskResult(0o077)).toEqual({ file: 0o600, dir: 0o700 });
  });
  it('warns where it should', () => {
    expect(risks(0o777, 'file')).toEqual(['world-write']);
    expect(risks(0o1777, 'dir')).toEqual([]);
    expect(risks(0o777, 'dir')).toEqual(['world-write']);
    expect(risks(0o4755, 'file')).toEqual(['setuid']);
    expect(risks(0o644, 'dir')).toEqual(['dir-no-x']);
    expect(risks(0o455, 'file')).toEqual(['owner-less']);
    expect(risks(0o600, 'file')).toEqual([]);
    expect(risks(0o000, 'dir')).toEqual([]);
  });
});
