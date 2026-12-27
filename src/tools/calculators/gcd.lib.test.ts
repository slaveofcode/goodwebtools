import { describe, it, expect } from 'vitest';
import { parseIntegers, isPrime, factorize, powersText, divisors, gcdAll, lcmAll, euclid, ladder, factorTree, analyse } from './gcd.lib';

const f = (n: bigint) => powersText(factorize(n));

describe('parseIntegers', () => {
  it('reads whole numbers however they are separated', () => {
    expect(parseIntegers('12, 18; 24\n30', 'en').values).toEqual([12n, 18n, 24n, 30n]);
    expect(parseIntegers('12,18', 'id').values).toEqual([12n, 18n]);
    expect(parseIntegers('12 dan 18', 'id').values).toEqual([12n, 18n]);
    expect(parseIntegers('1.000 2.500.000', 'id').values).toEqual([1000n, 2500000n]);
  });
  it('rejects anything that is not a positive whole number up to 20 digits', () => {
    expect(parseIntegers('12, 0, -4, 1.5, abc, 1,000, 123456789012345678901', 'en')).toEqual({ values: [12n, 1n], bad: ['0', '-4', '1.5', 'abc', '000', '123456789012345678901'] });
  });
});

describe('primes', () => {
  it.each([2n, 3n, 97n, 7919n, 2147483647n, 1000000007n, 67280421310721n, 18446744073709551557n])('%s is prime', n => expect(isPrime(n)).toBe(true));
  // Carmichael numbers and strong pseudoprimes fool weak tests
  it.each([0n, 1n, 4n, 561n, 41041n, 3215031751n, 3825123056546413051n, 10000000000000000000n])('%s is not prime', n => expect(isPrime(n)).toBe(false));
  it('factorises', () => {
    expect(f(360n)).toBe('2^3 × 3^2 × 5');
    expect(f(97n)).toBe('97');
    expect(f(1n)).toBe('1');
    expect(f(2n ** 64n - 1n)).toBe('3 × 5 × 17 × 257 × 641 × 65537 × 6700417');
    expect(f(1000000007n * 1000000009n)).toBe('1000000007 × 1000000009');
    expect(f(9999999967n * 9999999967n)).toBe('9999999967^2');
  });
  it('lists divisors', () => {
    expect(divisors(factorize(12n))).toEqual([1n, 2n, 3n, 4n, 6n, 12n]);
    expect(divisors(factorize(1n))).toEqual([1n]);
  });
});

describe('gcd and lcm', () => {
  it('handles several numbers exactly', () => {
    expect(gcdAll([12n, 18n, 24n])).toBe(6n);
    expect(lcmAll([12n, 18n, 24n])).toBe(72n);
    expect(gcdAll([7n])).toBe(7n);
    expect(lcmAll([99999999999999999999n, 99999999999999999998n])).toBe(9999999999999999999700000000000000000002n);
  });
  it('shows Euclid’s steps', () => expect(euclid(1071n, 462n)).toEqual(['1071 = 2 × 462 + 147', '462 = 3 × 147 + 21', '147 = 7 × 21 + 0']));
  it('builds the division table, marking the primes shared by all', () => {
    const t = ladder([12n, 18n]);
    expect(t).toEqual([
      { prime: 2n, shared: true, row: [6n, 9n] }, { prime: 2n, shared: false, row: [3n, 9n] },
      { prime: 3n, shared: true, row: [1n, 3n] }, { prime: 3n, shared: false, row: [1n, 1n] },
    ]);
    const product = (x: typeof t) => x.reduce((a, r) => a * r.prime, 1n);
    expect(product(t)).toBe(36n);
    expect(product(t.filter(r => r.shared))).toBe(6n);
  });
  it('stays fast when the LCM is enormous', () => {
    const big = [99999999999999999989n, 99999999999999999988n, 99999999999999999987n, 99999999999999999986n, 18446744073709551557n];
    expect(ladder(big).reduce((a, r) => a * r.prime, 1n)).toBe(lcmAll(big));
  });
  it('builds a factor tree', () => {
    expect(factorTree(12n)).toEqual({ value: 12n, left: 2n, right: { value: 6n, left: 2n, right: { value: 3n } } });
    expect(factorTree(1n)).toEqual({ value: 1n });
  });
  it('explains the powers method', () => {
    const a = analyse([12n, 18n]);
    expect(a.gcdText).toBe('2 × 3');
    expect(a.lcmText).toBe('2^2 × 3^2');
    expect(analyse([8n, 9n]).gcdText).toBe('1');
  });
});
