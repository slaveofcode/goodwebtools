/** Campaign links with utm_ tags, one by one or in bulk. Pure. */

export const UTM_KEYS = ['source', 'medium', 'campaign', 'id', 'term', 'content'] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type UtmTags = Partial<Record<UtmKey, string>>;
export interface TidyOptions { lower: boolean; space: '_' | '-' | ' ' }
export interface Channel { source: string; medium: string }

/** Common channels. The mediums fit the default channel groups of Google Analytics 4, except qr, which it has no group for. */
export const CHANNELS: (Channel & { name: string })[] = [
  { name: 'Instagram', source: 'instagram', medium: 'social' }, { name: 'Facebook', source: 'facebook', medium: 'social' }, { name: 'TikTok', source: 'tiktok', medium: 'social' },
  { name: 'X', source: 'x', medium: 'social' }, { name: 'YouTube', source: 'youtube', medium: 'video' }, { name: 'WhatsApp', source: 'whatsapp', medium: 'social' },
  { name: 'Newsletter', source: 'newsletter', medium: 'email' }, { name: 'Google Ads', source: 'google', medium: 'cpc' }, { name: 'Facebook Ads', source: 'facebook', medium: 'paid_social' }, { name: 'QR', source: 'poster', medium: 'qr' },
];

/** A web address, with https:// added when it is missing. */
export function cleanUrl(input: string): URL | null {
  const s = input.trim();
  if (!s || /\s/.test(s)) return null;
  const full = /^https?:\/\//i.test(s) ? s : /^[^/?#]*:(?!\d)/.test(s) ? '' : `https://${s}`;
  try {
    const u = new URL(full);
    return u.hostname.includes('.') || u.hostname === 'localhost' ? u : null;
  } catch { return null; }
}

export function tidy(value: string, { lower, space }: TidyOptions): string {
  const v = value.trim().replace(/\s+/g, space);
  return lower ? v.toLowerCase() : v;
}

/** Old utm_ tags are replaced; everything else in the address stays as it was written. */
export function buildUtm(url: URL, tags: UtmTags, options: TidyOptions): string {
  const kept = url.search.slice(1).split('&').filter(p => p && !/^utm_/i.test(p));
  const added = UTM_KEYS.flatMap(k => { const v = tidy(tags[k] ?? '', options); return v ? [`utm_${k}=${encodeURIComponent(v)}`] : []; });
  const query = [...kept, ...added].join('&');
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
}

export function readUtm(link: string): UtmTags {
  const u = cleanUrl(link);
  const out: UtmTags = {};
  if (u) for (const k of UTM_KEYS) { const v = u.searchParams.get(`utm_${k}`); if (v) out[k] = v; }
  return out;
}

export interface UtmRow { page: string; source: string; medium: string; link: string }
export const MAX_ROWS = 1000;

/** Every page with every channel. */
export function buildAll(pages: string, channels: Channel[], tags: UtmTags, options: TidyOptions): { rows: UtmRow[]; bad: string[]; cut: boolean } {
  const rows: UtmRow[] = [];
  const bad: string[] = [];
  const use = channels.filter(c => c.source.trim());
  let total = 0;
  for (const line of pages.split(/\r?\n/).map(l => l.trim()).filter(Boolean)) {
    const url = cleanUrl(line);
    if (!url) { bad.push(line); continue; }
    for (const c of use) {
      if (++total > MAX_ROWS) continue;
      rows.push({ page: url.href, source: tidy(c.source, options), medium: tidy(c.medium, options), link: buildUtm(url, { ...tags, ...c }, options) });
    }
  }
  return { rows, bad, cut: total > MAX_ROWS };
}

const cell = (s: string) => {
  const v = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; // a spreadsheet would run it as a formula
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};

export const toCsv = (rows: UtmRow[]): string =>
  ['page,source,medium,link', ...rows.map(r => [r.page, r.source, r.medium, r.link].map(cell).join(','))].join('\r\n') + '\r\n';
