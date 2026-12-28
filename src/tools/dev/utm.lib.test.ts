import { describe, it, expect } from 'vitest';
import { buildUtm, buildAll, toCsv, cleanUrl, readUtm, tidy, CHANNELS } from './utm.lib';

const opts = { lower: true, space: '_' } as const;

describe('cleanUrl', () => {
  it('adds https:// and refuses what is not a web address', () => {
    expect(cleanUrl('toko.example.com/kopi')?.href).toBe('https://toko.example.com/kopi');
    expect(cleanUrl(' HTTP://a.example ')?.href).toBe('http://a.example/');
    for (const s of ['', 'kopi', 'mailto:a@example.com', 'javascript:alert(1)', 'https://', 'a b.example']) expect(cleanUrl(s), s).toBeNull();
    expect(cleanUrl('localhost:3000/x')?.href).toBe('https://localhost:3000/x');
  });
});

describe('tidy', () => {
  it('lowercases and replaces spaces', () => {
    expect(tidy('  Promo  Ramadan 2027 ', opts)).toBe('promo_ramadan_2027');
    expect(tidy('Promo Ramadan', { lower: false, space: '-' })).toBe('Promo-Ramadan');
    expect(tidy('a b', { lower: true, space: ' ' })).toBe('a b');
  });
});

describe('buildUtm', () => {
  it('keeps the query and the #part, and puts the tags in the usual order', () => {
    expect(buildUtm(new URL('https://a.example/p?id=7#beli'), { campaign: 'Promo Akhir', source: 'Instagram', medium: 'social', term: '', content: 'Tombol & atas' }, opts))
      .toBe('https://a.example/p?id=7&utm_source=instagram&utm_medium=social&utm_campaign=promo_akhir&utm_content=tombol_%26_atas#beli');
  });
  it('replaces old tags instead of doubling them, and leaves the rest of the query as written', () => {
    expect(buildUtm(new URL('https://a.example/?utm_source=old&utm_medium=x&q=a%20b&flag'), { source: 'new' }, opts)).toBe('https://a.example/?q=a%20b&flag&utm_source=new');
  });
  it('writes a kept space as %20', () => {
    expect(buildUtm(new URL('https://a.example/'), { campaign: 'a b' }, { lower: true, space: ' ' })).toBe('https://a.example/?utm_campaign=a%20b');
  });
});

describe('readUtm', () => {
  it('reads the tags of a link', () => {
    expect(readUtm('https://a.example/?utm_source=x&utm_campaign=a%20b&z=1')).toEqual({ source: 'x', campaign: 'a b' });
    expect(readUtm('https://a.example/')).toEqual({});
    expect(readUtm('zzz')).toEqual({});
  });
});

describe('buildAll', () => {
  const channels = [{ source: 'instagram', medium: 'social' }, { source: 'google', medium: 'cpc' }];
  it('makes every page × channel', () => {
    const r = buildAll('a.example/1\nhttps://b.example/2\n\nrusak', channels, { campaign: 'x' }, opts);
    expect(r.rows).toHaveLength(4);
    expect(r.rows[1]).toEqual({ page: 'https://a.example/1', source: 'google', medium: 'cpc', link: 'https://a.example/1?utm_source=google&utm_medium=cpc&utm_campaign=x' });
    expect(r.bad).toEqual(['rusak']);
    expect(r.cut).toBe(false);
  });
  it('skips channels without a source and stops at the limit', () => {
    expect(buildAll('a.example', [{ source: ' ', medium: 'x' }], {}, opts).rows).toEqual([]);
    const many = buildAll(Array.from({ length: 600 }, (_, i) => `a.example/${i}`).join('\n'), channels, {}, opts);
    expect(many.rows).toHaveLength(1000);
    expect(many.cut).toBe(true);
  });
});

describe('toCsv', () => {
  it('quotes when needed and defuses formulas', () => {
    expect(toCsv([{ page: 'https://a.example/', source: 'a,b', medium: '=1+1', link: 'https://a.example/?x="1"' }]))
      .toBe('page,source,medium,link\r\nhttps://a.example/,"a,b",\'=1+1,"https://a.example/?x=""1"""\r\n');
  });
  it('channel presets are clean and unique', () => {
    expect(new Set(CHANNELS.map(c => `${c.source}/${c.medium}`)).size).toBe(CHANNELS.length);
    for (const c of CHANNELS) expect(tidy(c.source, opts) + tidy(c.medium, opts)).toBe(c.source + c.medium);
  });
});
