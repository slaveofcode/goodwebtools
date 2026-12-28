import { useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { CodeBlock } from '@/components/ui/CodeBlock';
import { CopyButton } from '@/components/ui/CopyButton';
import { DownloadTextButton } from '@/components/ui/DownloadTextButton';
import { TextArea } from '@/components/ui/TextArea';
import { Segmented } from '@/components/ui/Segmented';
import { useStored } from '@/hooks/useStored';
import {
  absoluteUrl, buildMetaTags, buildRobots, buildSitemap, checkMeta, clip, snippetUrl, AI_BOTS, DESCRIPTION_MAX, EMPTY_META, SITEMAP_MAX, TITLE_MAX,
  type MetaInput, type MetaIssue, type RobotsInput,
} from '@/tools/dev/meta-tags.lib';
import type { Lang } from '@/i18n/config';

const TR = {
  en: {
    tab: 'Make', tabs: { meta: 'Meta tags', robots: 'robots.txt', sitemap: 'sitemap.xml' },
    title: 'Page title', description: 'Description', url: 'Page address (URL)', image: 'Share image address', imageAlt: 'What the image shows', site: 'Site name', type: 'Type', types: { website: 'Website', article: 'Article', product: 'Product' },
    locale: 'Language', noLocale: 'Not set', x: 'X account', noindex: 'Keep this page out of search results (noindex)', nofollow: 'Do not follow its links (nofollow)', imageHint: '1200 × 630 pixels works everywhere. The preview loads the image from its own site.',
    preview: 'Preview', previewNote: 'A close guess. Each app decides on its own, and Google may write its own title and description.', noImg: 'No image', badImg: 'Image did not load', phTitle: 'Your page title', phDesc: 'Your description appears here.',
    code: 'Paste this inside <head>', clear: 'Clear', checks: 'To improve',
    issue: {
      noTitle: 'Add a title.', longTitle: `The title is longer than ${TITLE_MAX} characters and may be cut off in Google.`, noDescription: 'Add a description.', longDescription: `The description is longer than ${DESCRIPTION_MAX} characters and may be cut off.`,
      noUrl: 'Add the full page address, so copies of the page point to one version.', badUrl: 'The page address must be complete, starting with https://', noImage: 'Without an image, shared links look plain.', badImage: 'The image address must be complete, starting with https://', httpImage: 'Use an https:// image. Some apps skip images from http://',
    } as Record<MetaIssue, string>,
    robotsMode: 'Search engines may visit', modes: { all: 'Everything', some: 'All but some folders', none: 'Nothing' }, paths: 'Folders to skip, one per line', ai: 'Ask AI crawlers to stay away', aiList: `Covers: ${AI_BOTS.join(', ')}.`,
    map: 'Sitemap address (optional)', badMap: 'The sitemap address must be complete, starting with https://', robotsNote: 'Save it as robots.txt in the root of your site. It is a request, not a lock: well-behaved crawlers follow it, others do not, and a blocked page can still appear in Google if others link to it. To keep a page out of search, use noindex and do not block it here.',
    hideAll: 'This asks every search engine to skip your whole site.',
    urls: 'Page addresses, one per line', lastmod: 'Last changed (optional, used for all)', count: (n: string) => `${n} addresses`, badLines: (s: string) => `Not a full address, left out: ${s}`,
    hosts: (s: string) => `A sitemap should list one site only. Yours has: ${s}`, over: (n: string) => `One file can hold ${n} addresses. The rest was left out.`, sitemapNote: 'Save it as sitemap.xml in the root of your site, then submit it in Google Search Console. Google ignores the old priority and changefreq fields, so they are not included.',
  },
  id: {
    tab: 'Buat', tabs: { meta: 'Meta tag', robots: 'robots.txt', sitemap: 'sitemap.xml' },
    title: 'Judul halaman', description: 'Deskripsi', url: 'Alamat halaman (URL)', image: 'Alamat gambar untuk dibagikan', imageAlt: 'Isi gambar', site: 'Nama situs', type: 'Jenis', types: { website: 'Situs web', article: 'Artikel', product: 'Produk' },
    locale: 'Bahasa', noLocale: 'Tidak diatur', x: 'Akun X', noindex: 'Jangan tampilkan halaman ini di hasil pencarian (noindex)', nofollow: 'Jangan ikuti tautannya (nofollow)', imageHint: 'Ukuran 1200 × 630 piksel cocok di mana saja. Pratinjau memuat gambar dari situs asalnya.',
    preview: 'Pratinjau', previewNote: 'Perkiraan yang mendekati. Setiap aplikasi punya aturan sendiri, dan Google bisa menulis judul serta deskripsi sendiri.', noImg: 'Tidak ada gambar', badImg: 'Gambar gagal dimuat', phTitle: 'Judul halaman Anda', phDesc: 'Deskripsi Anda tampil di sini.',
    code: 'Tempel di dalam <head>', clear: 'Kosongkan', checks: 'Yang perlu diperbaiki',
    issue: {
      noTitle: 'Tambahkan judul.', longTitle: `Judul lebih dari ${TITLE_MAX} karakter dan bisa terpotong di Google.`, noDescription: 'Tambahkan deskripsi.', longDescription: `Deskripsi lebih dari ${DESCRIPTION_MAX} karakter dan bisa terpotong.`,
      noUrl: 'Tambahkan alamat lengkap halaman agar salinannya mengarah ke satu versi.', badUrl: 'Alamat halaman harus lengkap, diawali https://', noImage: 'Tanpa gambar, tautan yang dibagikan tampak polos.', badImage: 'Alamat gambar harus lengkap, diawali https://', httpImage: 'Pakai gambar https://. Sebagian aplikasi melewati gambar http://',
    } as Record<MetaIssue, string>,
    robotsMode: 'Mesin pencari boleh mengunjungi', modes: { all: 'Semuanya', some: 'Semua kecuali folder tertentu', none: 'Tidak ada' }, paths: 'Folder yang dilewati, satu per baris', ai: 'Minta crawler AI tidak masuk', aiList: `Mencakup: ${AI_BOTS.join(', ')}.`,
    map: 'Alamat sitemap (opsional)', badMap: 'Alamat sitemap harus lengkap, diawali https://', robotsNote: 'Simpan sebagai robots.txt di folder utama situs. Ini permintaan, bukan kunci: crawler yang tertib mematuhinya, yang lain tidak, dan halaman yang diblokir masih bisa muncul di Google jika ada situs lain yang menautkannya. Agar halaman tidak muncul di pencarian, pakai noindex dan jangan blokir di sini.',
    hideAll: 'Ini meminta semua mesin pencari melewati seluruh situs Anda.',
    urls: 'Alamat halaman, satu per baris', lastmod: 'Terakhir diubah (opsional, untuk semua)', count: (n: string) => `${n} alamat`, badLines: (s: string) => `Bukan alamat lengkap, dilewati: ${s}`,
    hosts: (s: string) => `Satu sitemap sebaiknya hanya untuk satu situs. Milik Anda berisi: ${s}`, over: (n: string) => `Satu berkas bisa memuat ${n} alamat. Sisanya dilewati.`, sitemapNote: 'Simpan sebagai sitemap.xml di folder utama situs, lalu kirimkan di Google Search Console. Google mengabaikan kolom lama priority dan changefreq, jadi keduanya tidak disertakan.',
  },
};

const LOCALES = ['id_ID', 'en_US', 'en_GB', 'ms_MY', 'ar_AR', 'zh_CN', 'ja_JP'];
type Tab = 'meta' | 'robots' | 'sitemap';
const isMeta = (v: unknown): v is MetaInput => !!v && typeof v === 'object' && Object.entries(EMPTY_META).every(([k, d]) => typeof (v as Record<string, unknown>)[k] === typeof d);

/** The share image, with a stand-in when there is none or it fails. Keyed by address by the caller. */
function Shot({ src, none, bad, className }: { src: string; none: string; bad: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={`${className} object-cover`} />;
  return <div className={`${className} flex flex-col items-center justify-center gap-1 bg-neutral-300 text-xs text-neutral-700`}><ImageOff className="h-5 w-5" />{src ? bad : none}</div>;
}

export default function MetaTagGenerator({ lang = 'en' }: { lang?: Lang }) {
  const t = TR[lang] ?? TR.en;
  const empty: MetaInput = { ...EMPTY_META, locale: lang === 'id' ? 'id_ID' : 'en_US' };
  const [tab, setTab] = useState<Tab>('meta');
  const [m, setM] = useStored<MetaInput>('gwt:meta-tags', empty, isMeta);
  const [mode, setMode] = useState<RobotsInput['mode']>('all');
  const [paths, setPaths] = useState('/admin/\n/cart/');
  const [blockAi, setBlockAi] = useState(false);
  const [map, setMap] = useState('');
  const [urls, setUrls] = useState('');
  const [lastmod, setLastmod] = useState('');

  const html = useMemo(() => buildMetaTags(m), [m]);
  const issues = checkMeta(m);
  const robots = buildRobots({ mode, disallow: paths.split('\n'), blockAi, sitemap: map });
  const sitemap = useMemo(() => buildSitemap(urls, lastmod), [urls, lastmod]);
  const nf = (n: number) => n.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US');

  const set = <K extends keyof MetaInput>(k: K, v: MetaInput[K]) => setM(s => ({ ...s, [k]: v }));
  const field = 'w-full min-w-0 border-2 border-border bg-muted p-2 text-sm';
  const h2 = 'text-sm font-black uppercase tracking-wide';
  const text = (k: 'title' | 'url' | 'image' | 'imageAlt' | 'siteName' | 'xSite', label: string, ph = '', limit = 0) => (
    <div className="space-y-1 text-sm">
      <div className="flex justify-between gap-2"><label htmlFor={`meta-${k}`} className="font-semibold">{label}</label>{limit > 0 && <span className="tabular-nums text-muted-foreground">{Array.from(m[k].trim()).length} / {limit}</span>}</div>
      <input id={`meta-${k}`} value={m[k]} onChange={e => set(k, e.target.value)} placeholder={ph} inputMode={k === 'url' || k === 'image' ? 'url' : undefined} className={field} />
    </div>
  );
  const page = absoluteUrl(m.url);
  const img = absoluteUrl(m.image)?.href ?? '';
  const host = page?.host.replace(/^www\./, '') ?? 'example.com';
  const title = m.title.trim() || t.phTitle, desc = m.description.trim() || t.phDesc;
  const result = (code: string, name: string, mime: string, language: 'xml' | 'plaintext') => (
    <div className="space-y-2"><CodeBlock code={code} language={language} /><div className="flex flex-wrap gap-2"><CopyButton value={code} /><DownloadTextButton text={code} filename={name} mime={mime} /></div></div>
  );

  return (
    <div className="space-y-5">
      <Segmented label={t.tab} value={tab} onChange={setTab} options={(['meta', 'robots', 'sitemap'] as Tab[]).map(v => ({ value: v, label: t.tabs[v] }))} />

      {tab === 'meta' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="min-w-0 space-y-3">
            {text('title', t.title, '', TITLE_MAX)}
            <div className="space-y-1 text-sm">
              <div className="flex justify-between gap-2"><label htmlFor="meta-description" className="font-semibold">{t.description}</label><span className="tabular-nums text-muted-foreground">{Array.from(m.description.trim()).length} / {DESCRIPTION_MAX}</span></div>
              <textarea id="meta-description" rows={3} value={m.description} onChange={e => set('description', e.target.value.replace(/\n/g, ' '))} className={field} />
            </div>
            {text('url', t.url, 'https://example.com/page')}
            {text('image', t.image, 'https://example.com/image.jpg')}
            <p className="text-xs text-muted-foreground">{t.imageHint}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {text('imageAlt', t.imageAlt)}
              {text('siteName', t.site)}
              {text('xSite', t.x, '@example')}
              <label className="space-y-1 text-sm"><span className="block font-semibold">{t.type}</span>
                <select value={m.type} onChange={e => set('type', e.target.value as MetaInput['type'])} className={field}>{(['website', 'article', 'product'] as const).map(v => <option key={v} value={v}>{t.types[v]}</option>)}</select>
              </label>
              <label className="space-y-1 text-sm"><span className="block font-semibold">{t.locale}</span>
                <select value={m.locale} onChange={e => set('locale', e.target.value)} className={field}><option value="">{t.noLocale}</option>{LOCALES.map(l => <option key={l}>{l}</option>)}</select>
              </label>
            </div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={m.noindex} onChange={e => set('noindex', e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />{t.noindex}</label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={m.nofollow} onChange={e => set('nofollow', e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-accent" />{t.nofollow}</label>
            <Button variant="ghost" onClick={() => setM(empty)}>{t.clear}</Button>
          </section>

          <section className="min-w-0 space-y-4">
            <h2 className={h2}>{t.preview}</h2>
            <div data-testid="google" className="border-2 border-border bg-white p-3 font-[Arial,sans-serif] text-black">
              <p className="text-xs font-bold text-neutral-500">Google</p>
              <p className="truncate text-xs text-neutral-700">{snippetUrl(m.url)}</p>
              <p className="text-xl leading-snug text-[#1a0dab]">{clip(title, TITLE_MAX)}</p>
              <p className="text-sm text-neutral-700">{clip(desc, DESCRIPTION_MAX)}</p>
            </div>
            <div data-testid="whatsapp" className="border-2 border-border bg-[#efeae2] p-3 text-black">
              <p className="mb-1 text-xs font-bold text-neutral-600">WhatsApp</p>
              <div className="ml-auto max-w-xs rounded-lg bg-[#d9fdd3] p-1">
                <Shot key={img} src={img} none={t.noImg} bad={t.badImg} className="aspect-[1.91/1] w-full rounded-t-md" />
                <div className="space-y-0.5 rounded-b-md bg-[#d1f4cc] p-2 text-sm"><p className="font-semibold leading-tight">{clip(title, 80)}</p><p className="text-xs text-neutral-600">{clip(desc, 90)}</p><p className="text-xs text-neutral-500">{host}</p></div>
                <p className="break-all px-1 py-1 text-sm text-[#027eb5]">{page?.href ?? 'https://example.com/page'}</p>
              </div>
            </div>
            <div data-testid="x" className="border-2 border-border bg-white p-3 text-black">
              <p className="mb-1 text-xs font-bold text-neutral-500">X</p>
              {img
                ? <div className="relative max-w-md overflow-hidden rounded-2xl border border-neutral-300"><Shot key={img} src={img} none={t.noImg} bad={t.badImg} className="aspect-[1.91/1] w-full" /><span className="absolute bottom-2 left-2 max-w-[90%] truncate rounded bg-black/75 px-1.5 text-xs text-white">{title}</span></div>
                : <div className="flex max-w-md overflow-hidden rounded-2xl border border-neutral-300"><Shot src="" none={t.noImg} bad={t.badImg} className="h-24 w-24 shrink-0" /><div className="min-w-0 p-2 text-sm"><p className="text-xs text-neutral-500">{host}</p><p className="truncate">{title}</p><p className="line-clamp-2 text-xs text-neutral-500">{desc}</p></div></div>}
            </div>
            <p className="text-xs text-muted-foreground">{t.previewNote}</p>
            {issues.length > 0 && <div data-testid="issues" className="border-2 border-border p-3 text-sm"><h2 className={h2}>{t.checks}</h2><ul className="mt-1 list-inside list-disc">{issues.map(i => <li key={i}>{t.issue[i]}</li>)}</ul></div>}
          </section>

          <section data-testid="html" className="min-w-0 space-y-2 lg:col-span-2"><h2 className={h2}>{t.code}</h2>{result(html, 'meta-tags.html', 'text/html;charset=utf-8', 'xml')}</section>
        </div>
      )}

      {tab === 'robots' && (
        <div className="space-y-4">
          <div className="space-y-1"><p className="text-sm font-semibold">{t.robotsMode}</p><Segmented label={t.robotsMode} value={mode} onChange={setMode} options={(['all', 'some', 'none'] as const).map(v => ({ value: v, label: t.modes[v] }))} /></div>
          {mode === 'none' && <Alert variant="error">{t.hideAll}</Alert>}
          {mode === 'some' && <TextArea label={t.paths} aria-label={t.paths} value={paths} onChange={e => setPaths(e.target.value)} className="!min-h-[6rem]" />}
          {mode !== 'none' && <div className="space-y-1 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={blockAi} onChange={e => setBlockAi(e.target.checked)} className="h-4 w-4 accent-accent" />{t.ai}</label>{blockAi && <p className="text-xs text-muted-foreground">{t.aiList}</p>}</div>}
          <label className="block space-y-1 text-sm"><span className="block font-semibold">{t.map}</span><input value={map} onChange={e => setMap(e.target.value)} placeholder="https://example.com/sitemap.xml" className={field} /></label>
          {robots.badSitemap && <Alert variant="error">{t.badMap}</Alert>}
          <div data-testid="robots">{result(robots.text, 'robots.txt', 'text/plain;charset=utf-8', 'plaintext')}</div>
          <p className="text-sm text-muted-foreground">{t.robotsNote}</p>
        </div>
      )}

      {tab === 'sitemap' && (
        <div className="space-y-4">
          <TextArea label={t.urls} aria-label={t.urls} value={urls} onChange={e => setUrls(e.target.value)} placeholder={'https://example.com/\nhttps://example.com/about'} />
          <label className="block max-w-xs space-y-1 text-sm"><span className="block font-semibold">{t.lastmod}</span><input type="date" value={lastmod} onChange={e => setLastmod(e.target.value)} className={field} /></label>
          {sitemap.bad.length > 0 && <Alert variant="error">{t.badLines(sitemap.bad.slice(0, 5).map(b => clip(b, 60)).join(', ') + (sitemap.bad.length > 5 ? ` (+${sitemap.bad.length - 5})` : ''))}</Alert>}
          {sitemap.hosts.length > 1 && <Alert variant="error">{t.hosts(sitemap.hosts.slice(0, 5).join(', '))}</Alert>}
          {sitemap.over > 0 && <Alert variant="error">{t.over(nf(SITEMAP_MAX))}</Alert>}
          {sitemap.xml && <div data-testid="sitemap" className="space-y-2"><p className="text-sm font-semibold">{t.count(nf(sitemap.count))}</p>{result(sitemap.xml, 'sitemap.xml', 'application/xml', sitemap.count > 2000 ? 'plaintext' : 'xml')}</div>}
          <p className="text-sm text-muted-foreground">{t.sitemapNote}</p>
        </div>
      )}
    </div>
  );
}
