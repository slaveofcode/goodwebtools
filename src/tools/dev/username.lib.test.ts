import { describe, it, expect } from 'vitest';
import { wordUsernames, nameUsernames, randomNames, fits, PLATFORMS } from './username.lib';
import { NAMES, ADJECTIVES, NOUNS } from './names.data';

/** A repeatable source of numbers for the tests. */
const seeded = (seed = 1) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };

describe('wordUsernames', () => {
  it('follows the options and never repeats itself', () => {
    const list = wordUsernames({ lang: 'en', count: 50, separator: '_', digits: 2, maxLength: 20 }, seeded());
    expect(list).toHaveLength(50);
    expect(new Set(list).size).toBe(50);
    for (const u of list) { expect(u).toMatch(/^[a-z]+_[a-z]+\d\d$/); expect(u.length).toBeLessThanOrEqual(20); }
  });
  it('puts your word in every name', () => {
    for (const u of wordUsernames({ lang: 'id', count: 10, separator: '', digits: 0, maxLength: 30, include: ' Kopi! ' }, seeded())) expect(u).toMatch(/^[a-z]*kopi[a-z]*$/);
  });
  it('returns what is possible when the length is tight, without hanging', () => {
    const list = wordUsernames({ lang: 'en', count: 100, separator: '', digits: 0, maxLength: 7 }, seeded());
    for (const u of list) expect(u.length).toBeLessThanOrEqual(7);
    expect(wordUsernames({ lang: 'en', count: 10, separator: '', digits: 4, maxLength: 3 }, seeded())).toEqual([]);
  });
});

describe('nameUsernames', () => {
  it('builds the usual shapes from a name', () => {
    const list = nameUsernames('Citra Lestari', 15, seeded());
    for (const u of ['citralestari', 'citra.lestari', 'citra_lestari', 'lestaricitra', 'clestari', 'citral']) expect(list).toContain(u);
    expect(new Set(list).size).toBe(list.length);
  });
  it('folds accents, copes with one name, and gives nothing for no letters', () => {
    expect(nameUsernames('José', 15, seeded())).toContain('itsjose');
    expect(nameUsernames('José', 15, seeded()).some(u => /[._]$|^[._]/.test(u))).toBe(false);
    expect(nameUsernames('!!!', 15, seeded())).toEqual([]);
  });
});

describe('fits', () => {
  it('checks each platform’s length and characters', () => {
    expect(fits('citra.lestari')).toEqual(['instagram', 'tiktok', 'youtube', 'discord']);
    expect(fits('citra_lestari')).toEqual(PLATFORMS.map(p => p.id));
    expect(fits('a'.repeat(16))).not.toContain('x');
    expect(fits('citra.')).toEqual([]);
    expect(fits('ci..tra')).toEqual([]);
  });
});

describe('randomNames', () => {
  it('uses the right lists', () => {
    for (const n of randomNames({ lang: 'id', gender: 'female', count: 40 }, seeded())) {
      const [first, ...rest] = n.split(' ');
      expect(NAMES.id.female).toContain(first);
      expect(NAMES.id.last).toContain(rest.join(' '));
    }
    expect(randomNames({ lang: 'en', gender: 'any', count: 300 }, seeded())).toHaveLength(300);
  });
  it('word lists are clean', () => {
    for (const l of [...Object.values(ADJECTIVES), ...Object.values(NOUNS)]) { expect(new Set(l).size).toBe(l.length); for (const x of l) expect(x).toMatch(/^[a-z]+$/); }
    for (const l of [NAMES.id.male, NAMES.id.female, NAMES.id.last, NAMES.en.male, NAMES.en.female, NAMES.en.last]) expect(new Set(l).size).toBe(l.length);
  });
});
