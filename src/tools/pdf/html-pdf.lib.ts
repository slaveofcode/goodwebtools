// Turn pasted HTML into a document that is safe to show and print: it goes into a
// sandboxed iframe (no scripts) and carries its own content policy, so nothing is
// loaded from other servers unless the user allows it.

export const PAGE_SIZES = {
  A4: [210, 297], A5: [148, 210], A3: [297, 420], Letter: [215.9, 279.4], Legal: [215.9, 355.6], F4: [215, 330],
} as const;
export type PageSize = keyof typeof PAGE_SIZES;

export interface PrintOptions {
  css: string;
  /** 'html' = leave size and margins to the page's own @page rules */
  size: PageSize | 'html';
  landscape: boolean;
  /** mm */
  margin: number;
  backgrounds: boolean;
  /** allow pictures, styles and fonts from other servers */
  remote: boolean;
  title: string;
}
export interface PrintDocument {
  html: string;
  /** things the page wants from other servers */
  remote: number;
  /** things that were in files next to the page */
  missing: number;
  pageTitle: string;
}

// Relative names must not end up at our own address; ".invalid" can never exist.
const NOWHERE = 'https://missing.invalid/';

/** Page size in mm, after turning. */
export function pageMm(o: Pick<PrintOptions, 'size' | 'landscape'>): [number, number] {
  const [w, h] = PAGE_SIZES[o.size === 'html' ? 'A4' : o.size];
  return o.landscape && o.size !== 'html' ? [h, w] : [w, h];
}
const px = (mm: number) => Math.round((mm / 25.4) * 96);
export const contentWidthPx = (o: Pick<PrintOptions, 'size' | 'landscape' | 'margin'>) => px(pageMm(o)[0] - 2 * o.margin);
export const contentHeightPx = (o: Pick<PrintOptions, 'size' | 'landscape' | 'margin'>) => px(pageMm(o)[1] - 2 * o.margin);

function urlsInCss(css: string): string[] {
  const out: string[] = [];
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi)) {
    const u = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (u && !u.startsWith('#')) out.push(u);
  }
  return out;
}

export function buildPrintDocument(source: string, o: PrintOptions): PrintDocument {
  const doc = new DOMParser().parseFromString(source, 'text/html'); // parsing alone loads nothing
  const pageTitle = doc.querySelector('head > title')?.textContent?.trim() ?? '';

  let base = NOWHERE;
  const own = doc.querySelector('base[href]')?.getAttribute('href') ?? '';
  if (/^https?:\/\//i.test(own.trim())) base = own.trim();
  doc.querySelectorAll('script, base, meta[http-equiv], link:not([rel~="stylesheet" i]), iframe, frame, frameset, object, embed, portal').forEach(el => el.remove());
  if (!doc.body) doc.documentElement.append(doc.createElement('body')); // it was a frameset

  const wanted: string[] = [];
  doc.querySelectorAll('img, input, video, audio, source, track').forEach(el => {
    for (const name of ['src', 'poster']) { const v = el.getAttribute(name); if (v?.trim()) wanted.push(v); }
    const set = el.getAttribute('srcset');
    if (set && !el.getAttribute('src')?.trim() && !/^\s*data:/i.test(set)) wanted.push(set.trim().split(/[\s,]/)[0]);
  });
  doc.querySelectorAll('image, use, feImage').forEach(el => {
    const v = el.getAttribute('href') ?? el.getAttribute('xlink:href');
    if (v && !v.startsWith('#')) wanted.push(v);
  });
  doc.querySelectorAll('link[href]').forEach(el => wanted.push(el.getAttribute('href')!));
  doc.querySelectorAll('[background]').forEach(el => wanted.push(el.getAttribute('background')!));
  doc.querySelectorAll('style').forEach(el => wanted.push(...urlsInCss(el.textContent ?? '')));
  doc.querySelectorAll('[style]').forEach(el => wanted.push(...urlsInCss(el.getAttribute('style')!)));
  wanted.push(...urlsInCss(o.css));
  let remote = 0, missing = 0;
  for (const u of wanted) {
    try {
      const url = new URL(u.trim(), base);
      if (url.hostname === 'missing.invalid' || url.protocol === 'file:') missing++;
      else if (/^https?:$/.test(url.protocol)) remote++;
    } catch { missing++; }
  }

  // With a base address in place, "#part" would no longer mean this document.
  doc.querySelectorAll('a[href], area[href]').forEach(a => {
    const href = a.getAttribute('href')!.trim();
    if (href.startsWith('#')) a.setAttribute('href', `about:srcdoc${href}`);
    else if (base === NOWHERE && !/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href)) a.setAttribute('href', 'about:srcdoc#');
    a.setAttribute('tabindex', '-1');
    a.removeAttribute('target');
  });

  const web = o.remote ? ' https: http:' : '';
  const add = (tag: string, attrs: Record<string, string>) => {
    const el = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  doc.querySelectorAll('meta[charset], meta[name="referrer" i], title').forEach(el => { if (!el.closest('svg')) el.remove(); });
  const title = doc.createElement('title');
  title.textContent = o.title;
  doc.head.prepend(
    add('meta', { 'http-equiv': 'Content-Security-Policy', content: `default-src 'none'; style-src 'unsafe-inline' data:${web}; img-src data: blob:${web}; font-src data:${web}; media-src data:${web}` }),
    add('meta', { charset: 'utf-8' }),
    add('meta', { name: 'referrer', content: 'no-referrer' }),
    add('base', { href: base }),
    title,
  );

  const style = (css: string) => {
    const el = doc.createElement('style');
    el.textContent = css.replace(/<\/(style)/gi, '<\\/$1');
    doc.body.append(el);
  };
  if (o.css.trim()) style(o.css);
  const [w, h] = pageMm(o);
  style([
    o.size === 'html' ? '' : `@page { size: ${w}mm ${h}mm !important; margin: ${o.margin}mm !important; }`,
    o.backgrounds ? '*, ::before, ::after { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }' : '',
    '@media screen { a, area { pointer-events: none !important; } }', // the preview must not wander off to a link
  ].filter(Boolean).join('\n'));

  const type = doc.doctype ? new XMLSerializer().serializeToString(doc.doctype) : '';
  return { html: `${type}${doc.documentElement.outerHTML}`, remote, missing, pageTitle };
}

/** A title browsers can use as the suggested file name. */
export const safeFileTitle = (s: string) => s.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

/** Read a saved page in the character set it declares. */
export function decodeHtmlFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
  const charset = bytes[0] === 0xef && bytes[1] === 0xbb ? 'utf-8' : head.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
