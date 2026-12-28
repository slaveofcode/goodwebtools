/** Usernames and made-up people's names from the browser's secure random source. Pure apart from that source. */
import { cryptoUint32, randomInt, type Rng } from '@/tools/calculators/random.lib';
import { ADJECTIVES, NAMES, NOUNS } from './names.data';

export type NameLang = 'en' | 'id';
export type Gender = 'any' | 'male' | 'female';

export const pick = <T>(list: readonly T[], rng: Rng = cryptoUint32): T => list[randomInt(0, list.length - 1, rng)];

/** Letters and digits only, lower case, accents folded. */
const plain = (s: string) => s.normalize('NFKD').replace(/[^a-zA-Z0-9 ]/g, '').toLowerCase().trim();

const digitsOf = (n: number, rng: Rng) => Array.from({ length: n }, () => randomInt(0, 9, rng)).join('');

export interface WordOptions {
  lang: NameLang;
  count: number;
  separator: string;
  /** How many digits to add at the end. */
  digits: number;
  maxLength: number;
  /** A word that must be in every username. */
  include?: string;
}

/** Fewer than `count` come back when the length leaves too few combinations. */
export function wordUsernames(o: WordOptions, rng: Rng = cryptoUint32): string[] {
  const own = plain(o.include ?? '').replace(/ /g, '');
  const out = new Set<string>();
  for (let tries = 0; out.size < o.count && tries < o.count * 60; tries++) {
    const adj = pick(ADJECTIVES[o.lang], rng), noun = pick(NOUNS[o.lang], rng);
    // Indonesian puts the describing word last.
    const words = own ? (randomInt(0, 1, rng) ? [own, noun] : [pick([adj, noun], rng), own]) : o.lang === 'id' ? [noun, adj] : [adj, noun];
    const name = words.join(o.separator) + digitsOf(o.digits, rng);
    if (name.length <= o.maxLength) out.add(name);
  }
  return [...out];
}

export function nameUsernames(name: string, count: number, rng: Rng = cryptoUint32): string[] {
  const parts = plain(name).split(/ +/).filter(Boolean);
  if (!parts.length) return [];
  const first = parts[0], last = parts.length > 1 ? parts[parts.length - 1] : '';
  const shapes = last
    ? [first + last, `${first}.${last}`, `${first}_${last}`, last + first, first[0] + last, first + last[0], `${last}.${first}`, `${first}_${last[0]}`, `its${first}`, `hey${first}`, `the${first}${last}`, `${first}.official`]
    : [first, `its${first}`, `hey${first}`, `the${first}`, `im${first}`, `${first}.official`, `${first}_id`, `real${first}`];
  const out = new Set(shapes);
  for (let i = 0; out.size < count && i < count * 20; i++) out.add(pick(shapes, rng) + digitsOf(randomInt(2, 3, rng), rng));
  return [...out].slice(0, count);
}

export interface NameOptions { lang: NameLang; gender: Gender; count: number }

export function randomNames({ lang, gender, count }: NameOptions, rng: Rng = cryptoUint32): string[] {
  const set = NAMES[lang];
  return Array.from({ length: count }, () => {
    const g = gender === 'any' ? pick(['male', 'female'] as const, rng) : gender;
    return `${pick<string>(set[g], rng)} ${pick(set.last, rng)}`;
  });
}

/** Published username rules (length and characters); whether a name is still free can only be seen in the app. */
export const PLATFORMS: { id: string; name: string; test: RegExp }[] = [
  { id: 'instagram', name: 'Instagram', test: /^[a-z0-9._]{1,30}$/i },
  { id: 'tiktok', name: 'TikTok', test: /^[a-z0-9._]{2,24}$/i },
  { id: 'x', name: 'X', test: /^[a-z0-9_]{4,15}$/i },
  { id: 'youtube', name: 'YouTube', test: /^[a-z0-9._-]{3,30}$/i },
  { id: 'discord', name: 'Discord', test: /^[a-z0-9._]{2,32}$/ },
];

export function fits(username: string): string[] {
  if (/^\.|\.$|\.\./.test(username)) return [];
  return PLATFORMS.filter(p => p.test.test(username)).map(p => p.id);
}
