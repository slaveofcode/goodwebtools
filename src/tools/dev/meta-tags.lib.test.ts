import { describe, it, expect } from 'vitest';
import { buildMetaTags, checkMeta, buildRobots, buildSitemap, absoluteUrl, snippetUrl, clip, AI_BOTS, EMPTY_META, type MetaInput } from './meta-tags.lib';

const base: MetaInput = { ...EMPTY_META, title: 'Kopi & "Teh"', description: 'Enak <b>', url: 'https://toko.example.com/kopi?a=1&b=2', image: 'https://toko.example.com/kopi.jpg', siteName: 'Toko', locale: 'id_ID' };

describe('buildMetaTags', () => {
  it('escapes values and writes every filled field once', () => {
    const html = buildMetaTags(base);
    expect(html).toContain('<title>Kopi &amp; &quot;Teh&quot;</title>');
    expect(html).toContain('<meta name="description" content="Enak &lt;b&gt;">');
    expect(html).toContain('<link rel="canonical" href="https://toko.example.com/kopi?a=1&amp;b=2">');
    expect(html).toContain('<meta property="og:image" content="https://toko.example.com/kopi.jpg">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html.match(/og:title/g)).toHaveLength(1);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.title).toBe('Kopi & "Teh"');
    expect(doc.querySelector('meta[property="og:url"]')!.getAttribute('content')).toBe(base.url);
  });
  it('leaves empty fields out and only writes robots when it changes something', () => {
    const html = buildMetaTags({ ...EMPTY_META, title: 'A' });
    expect(html).not.toMatch(/og:image|canonical|description|robots/);
    expect(html).toContain('content="summary"');
    expect(buildMetaTags({ ...base, noindex: true })).toContain('<meta name="robots" content="noindex">');
    expect(buildMetaTags({ ...base, noindex: true, nofollow: true })).toContain('content="noindex, nofollow"');
  });
  it('adds an @ to the X account', () => {
    expect(buildMetaTags({ ...base, xSite: 'toko' })).toContain('<meta name="twitter:site" content="@toko">');
    expect(buildMetaTags({ ...base, xSite: '@toko' })).toContain('content="@toko"');
  });
});

describe('checkMeta', () => {
  it('names what is missing or wrong', () => {
    expect(checkMeta(EMPTY_META)).toEqual(['noTitle', 'noDescription', 'noUrl', 'noImage']);
    expect(checkMeta({ ...base, title: 'x'.repeat(61), description: 'y'.repeat(161), image: '/a.png', url: 'toko.com' })).toEqual(['longTitle', 'longDescription', 'badUrl', 'badImage']);
    expect(checkMeta({ ...base, description: 'z'.repeat(80), image: 'http://a.example/x.png' })).toEqual(['httpImage']);
  });
});

describe('helpers', () => {
  it('absoluteUrl accepts only full http(s) addresses', () => {
    expect(absoluteUrl(' https://a.example/x ')?.href).toBe('https://a.example/x');
    for (const s of ['a.example', '/x', 'javascript:alert(1)', 'https://', '']) expect(absoluteUrl(s), s).toBeNull();
  });
  it('shows an address the way Google does', () => {
    expect(snippetUrl('https://toko.example.com/produk/kopi/')).toBe('https://toko.example.com › produk › kopi');
    expect(snippetUrl('zzz')).toBe('https://example.com');
  });
  it('clips on a word', () => {
    expect(clip('satu dua tiga empat', 12)).toBe('satu dua…');
    expect(clip('pendek', 12)).toBe('pendek');
  });
});

describe('buildRobots', () => {
  it('allows everything, or nothing', () => {
    expect(buildRobots({ mode: 'all', disallow: [], blockAi: false, sitemap: '' }).text).toBe('User-agent: *\nDisallow:\n');
    expect(buildRobots({ mode: 'none', disallow: ['/x'], blockAi: false, sitemap: '' }).text).toBe('User-agent: *\nDisallow: /\n');
  });
  it('writes paths, AI crawlers and the sitemap', () => {
    const r = buildRobots({ mode: 'some', disallow: ['/admin/', 'cart', '', '/admin/'], blockAi: true, sitemap: 'https://a.example/sitemap.xml' });
    expect(r.text).toBe(`User-agent: *\nDisallow: /admin/\nDisallow: /cart\n\n${AI_BOTS.map(b => `User-agent: ${b}`).join('\n')}\nDisallow: /\n\nSitemap: https://a.example/sitemap.xml\n`);
    expect(r.badSitemap).toBe(false);
    expect(buildRobots({ mode: 'all', disallow: [], blockAi: false, sitemap: 'sitemap.xml' })).toEqual({ text: 'User-agent: *\nDisallow:\n', badSitemap: true });
  });
});

describe('buildSitemap', () => {
  it('makes valid XML, drops duplicates and escapes', () => {
    const r = buildSitemap('https://a.example/?x=1&y=2\nhttps://a.example/kopi susu\n\nhttps://a.example/?x=1&y=2', '2027-01-05');
    expect(r.count).toBe(2);
    expect(r.xml).toContain('<loc>https://a.example/?x=1&amp;y=2</loc>\n    <lastmod>2027-01-05</lastmod>');
    expect(r.xml).toContain('<loc>https://a.example/kopi%20susu</loc>');
    const doc = new DOMParser().parseFromString(r.xml, 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.getElementsByTagName('url')).toHaveLength(2);
  });
  it('reports lines that are not addresses, and mixed sites', () => {
    const r = buildSitemap('https://a.example/\nhalo\nhttps://b.example/');
    expect(r.bad).toEqual(['halo']);
    expect(r.hosts).toEqual(['a.example', 'b.example']);
    expect(r.xml).not.toContain('lastmod');
  });
  it('is empty without addresses and stops at the 50,000 limit', () => {
    expect(buildSitemap('').xml).toBe('');
    const r = buildSitemap(Array.from({ length: 50_001 }, (_, i) => `https://a.example/${i}`).join('\n'));
    expect(r.count).toBe(50_000);
    expect(r.over).toBe(1);
  });
});
