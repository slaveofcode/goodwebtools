/** Meta and Open Graph tags, robots.txt and sitemap.xml. Pure. */

export interface MetaInput {
  title: string;
  description: string;
  url: string;
  image: string;
  imageAlt: string;
  siteName: string;
  type: 'website' | 'article' | 'product';
  /** Open Graph form, e.g. id_ID. */
  locale: string;
  xSite: string;
  noindex: boolean;
  nofollow: boolean;
}

export const EMPTY_META: MetaInput = { title: '', description: '', url: '', image: '', imageAlt: '', siteName: '', type: 'website', locale: '', xSite: '', noindex: false, nofollow: false };

/** What usually fits in a Google result; Google cuts by width, so this is a guide. */
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A full http(s) address, or null. */
export function absoluteUrl(s: string): URL | null {
  if (!/^https?:\/\/[^/\s]+/i.test(s.trim())) return null;
  try { return new URL(s.trim()); } catch { return null; }
}

export function buildMetaTags(m: MetaInput): string {
  const v = (s: string) => esc(s.trim());
  const name = (n: string, c: string) => (c.trim() ? [`<meta name="${n}" content="${v(c)}">`] : []);
  const prop = (n: string, c: string) => (c.trim() ? [`<meta property="${n}" content="${v(c)}">`] : []);
  const robots = [m.noindex && 'noindex', m.nofollow && 'nofollow'].filter(Boolean).join(', ');
  const handle = m.xSite.trim().replace(/^@*/, '');
  return [
    ...(m.title.trim() ? [`<title>${v(m.title)}</title>`] : []),
    ...name('description', m.description),
    ...(m.url.trim() ? [`<link rel="canonical" href="${v(m.url)}">`] : []),
    ...name('robots', robots),
    '',
    '<!-- Open Graph: WhatsApp, Facebook, LinkedIn, Telegram -->',
    ...prop('og:type', m.type), ...prop('og:title', m.title), ...prop('og:description', m.description), ...prop('og:url', m.url),
    ...prop('og:image', m.image), ...(m.image.trim() ? prop('og:image:alt', m.imageAlt) : []), ...prop('og:site_name', m.siteName), ...prop('og:locale', m.locale),
    '',
    '<!-- X (Twitter) -->',
    `<meta name="twitter:card" content="${m.image.trim() ? 'summary_large_image' : 'summary'}">`,
    ...(handle ? name('twitter:site', `@${handle}`) : []),
  ].join('\n');
}

export type MetaIssue = 'noTitle' | 'longTitle' | 'noDescription' | 'longDescription' | 'noUrl' | 'badUrl' | 'noImage' | 'badImage' | 'httpImage';

export function checkMeta(m: MetaInput): MetaIssue[] {
  const out: MetaIssue[] = [];
  const len = (s: string) => Array.from(s.trim()).length;
  if (!len(m.title)) out.push('noTitle'); else if (len(m.title) > TITLE_MAX) out.push('longTitle');
  if (!len(m.description)) out.push('noDescription'); else if (len(m.description) > DESCRIPTION_MAX) out.push('longDescription');
  if (!m.url.trim()) out.push('noUrl'); else if (!absoluteUrl(m.url)) out.push('badUrl');
  if (!m.image.trim()) out.push('noImage');
  else {
    const img = absoluteUrl(m.image);
    if (!img) out.push('badImage'); else if (img.protocol === 'http:') out.push('httpImage');
  }
  return out;
}

export function snippetUrl(url: string): string {
  const u = absoluteUrl(url);
  if (!u) return 'https://example.com';
  const path = u.pathname.split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  return [u.origin, ...path].join(' › ');
}

export function clip(s: string, max: number): string {
  const chars = Array.from(s.trim());
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max - 1).join('').replace(/\s+\S*$/, '')}…`;
}

/** Crawlers that collect pages for AI training or AI answers, by the names their owners publish. */
export const AI_BOTS = ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'Applebot-Extended', 'meta-externalagent', 'Bytespider', 'Amazonbot', 'PerplexityBot'];

export interface RobotsInput { mode: 'all' | 'some' | 'none'; disallow: string[]; blockAi: boolean; sitemap: string }

export function buildRobots(r: RobotsInput): { text: string; badSitemap: boolean } {
  const paths = [...new Set(r.disallow.map(p => p.trim()).filter(Boolean).map(p => (/^[/*]/.test(p) ? p : `/${p}`)))];
  const rules = r.mode === 'none' ? ['Disallow: /'] : r.mode === 'some' && paths.length ? paths.map(p => `Disallow: ${p}`) : ['Disallow:'];
  const blocks = [['User-agent: *', ...rules].join('\n')];
  if (r.blockAi && r.mode !== 'none') blocks.push([...AI_BOTS.map(b => `User-agent: ${b}`), 'Disallow: /'].join('\n'));
  const map = absoluteUrl(r.sitemap);
  if (map) blocks.push(`Sitemap: ${map.href}`);
  return { text: `${blocks.join('\n\n')}\n`, badSitemap: !!r.sitemap.trim() && !map };
}

/** Limit of the sitemap protocol for one file. */
export const SITEMAP_MAX = 50_000;

export function buildSitemap(lines: string, lastmod = ''): { xml: string; count: number; bad: string[]; hosts: string[]; over: number } {
  const bad: string[] = [];
  const urls = new Set<string>();
  const hosts = new Set<string>();
  for (const line of lines.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    const u = absoluteUrl(line);
    if (!u) { bad.push(line); continue; }
    urls.add(u.href); hosts.add(u.host);
  }
  const list = [...urls].slice(0, SITEMAP_MAX);
  const date = /^\d{4}-\d\d-\d\d$/.test(lastmod) ? `\n    <lastmod>${lastmod}</lastmod>` : '';
  const xml = list.length
    ? `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${list.map(u => `  <url>\n    <loc>${esc(u)}</loc>${date}\n  </url>`).join('\n')}\n</urlset>\n`
    : '';
  return { xml, count: list.length, bad, hosts: [...hosts], over: urls.size - list.length };
}
