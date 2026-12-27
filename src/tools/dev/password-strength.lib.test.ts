import { describe, it, expect } from 'vitest';
import { analysePassword, crackSeconds, ATTACKS, duration, COMMON } from './password-strength.lib';

const Y = 2027;
const kinds = (pw: string, own: string[] = []) => analysePassword(pw, { year: Y, own }).parts.map(p => p.kind);
const score = (pw: string, own: string[] = []) => analysePassword(pw, { year: Y, own }).score;
const low = (pw: string) => analysePassword(pw, { year: Y }).low;

describe('patterns', () => {
  it('finds common passwords, also with capitals, swapped symbols and backwards', () => {
    expect(kinds('password')).toEqual(['common']);
    expect(low('password')).toBeLessThan(100);
    expect(kinds('P@ssw0rd')).toEqual(['common']);
    expect(kinds('drowssap')).toEqual(['common']);
    expect(kinds('bismillah')).toEqual(['common']);
    expect(low('P@ssw0rd')).toBeGreaterThan(low('password'));
  });
  it('finds sequences, repeats, keyboard rows, years and dates', () => {
    expect(kinds('defghijk')).toEqual(['sequence']);
    expect(kinds('87654')).toEqual(['sequence']);
    expect(kinds('aaaaaaaaaa')).toEqual(['repeat']);
    expect(kinds('xk7xk7xk7')).toEqual(['repeat']);
    expect(kinds('sdfghjk')).toEqual(['keyboard']);
    expect(kinds('17081945')).toEqual(['date']);
    expect(kinds('17-08-1945')).toEqual(['date']);
    expect(kinds('sayang1998')).toEqual(['common', 'year']);
    expect(kinds('99999999999')).toEqual(['repeat']);
  });
  it('uses words about you when you give them', () => {
    expect(kinds('zorbinka77', ['Zorbinka'])).toEqual(['own', 'random']);
    expect(kinds('zorbinka77')).toEqual(['random']);
    expect(low('zorbinka77')).toBeGreaterThan(1e9);
    expect(analysePassword('zorbinka77', { year: Y, own: ['zorbinka'] }).low).toBeLessThan(1e5);
    expect(kinds('abq', ['ab', ''])).toEqual(['random']); // too short to mean anything
  });
  it('parts always cover the whole password in order', () => {
    for (const pw of ['Hj8!password2020qwertyzz', 'sayang1998', '日本語パス', 'a', '👍👍👍👍']) {
      expect(analysePassword(pw, { year: Y }).parts.map(p => p.token).join('')).toBe(pw);
    }
  });
});

describe('score', () => {
  it('ranks known bad and good passwords sensibly', () => {
    for (const pw of ['123456', 'qwerty', 'indonesia', 'Password1!', 'aaaaaaaaaaaaaaaa', 'budi1990', '08121945']) expect(score(pw), pw).toBeLessThanOrEqual(1);
    expect(score('kT9#mQ2v')).toBeLessThanOrEqual(2);
    expect(score('kT9#mQ2vX!pL')).toBeGreaterThanOrEqual(3);
    expect(score('kT9#mQ2vX!pLz7&Rw')).toBe(4);
    expect(score('sumur gajah biola pensil kabut')).toBe(4);
  });
  it('more random characters are never weaker, and the range is ordered', () => {
    const base = 'q9Z!v4Lx@7Rn2#Wd';
    let prev = 0;
    for (let i = 1; i <= base.length; i++) {
      const r = analysePassword(base.slice(0, i), { year: Y });
      expect(r.low).toBeGreaterThanOrEqual(prev);
      expect(r.high).toBeGreaterThanOrEqual(r.low);
      prev = r.low;
    }
  });
  it('handles nothing and very long input quickly', () => {
    expect(analysePassword('', { year: Y })).toMatchObject({ low: 0, high: 0, score: 0, parts: [] });
    const t0 = performance.now();
    const r = analysePassword('aB3$xyzpassword'.repeat(60), { year: Y });
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(Number.isFinite(r.high)).toBe(true);
  });
  it('has no common password twice', () => {
    expect(new Set(COMMON).size).toBe(COMMON.length);
  });
});

describe('time', () => {
  it('divides guesses by the speed of the attack', () => {
    const online = ATTACKS.find(a => a.id === 'online')!;
    expect(crackSeconds(100, online)).toBeCloseTo(3600, 6); // 100 tries an hour
  });
  it('names a readable unit', () => {
    expect(duration(0.2)).toEqual({ unit: 'instant', n: 0 });
    expect(duration(59)).toEqual({ unit: 'second', n: 59 });
    expect(duration(7200)).toEqual({ unit: 'hour', n: 2 });
    expect(duration(86400 * 400)).toEqual({ unit: 'year', n: 1 });
    expect(duration(86400 * 365.25 * 5e6)).toEqual({ unit: 'forever', n: 0 });
    expect(duration(Infinity)).toEqual({ unit: 'forever', n: 0 });
  });
});
